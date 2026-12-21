import { useEffect } from "react";
import { t } from "@/lib/i18n";
import { hasDesktopNotifyPermission, sendDesktopNotification } from "@/lib/calendar";
import { useSettings } from "@/lib/settings";
import type { SportsGame } from "@/lib/sports/espn-types";
import { involvesTeam, readFavourites } from "@/lib/sports/favourites";
import { followsEsportsMatch, readFollowedEsportsTeams } from "@/lib/sports/esports-followed-teams";
import type { EsportsGameId } from "@/lib/sports/esports-feeds";
import { scoresAreHidden } from "@/lib/sports/hide-scores";
import { sendSportsAlert, type SportsAlert } from "@/lib/sports/alert-sink";
import { mayBePlaying, scoreNews, type KnownScores, type ScoreNews } from "@/lib/sports/score-alerts";
import { reminderId, readSportsReminders } from "@/lib/sports/reminders";
import { dueTeamGames, readSentReminders, writeSentReminders } from "@/lib/sports/team-reminders";
import {
  fetchLiveChannels,
  liveAlertStep,
  readLiveAlerts,
  recordSeenLive,
} from "@/lib/sports/live-alerts";
import { gameKey } from "@/lib/sports/hub-cache";
import {
  closeGameLink,
  closeGamesToTell,
  closeGameText,
  readCloseGames,
  writeCloseGames,
} from "@/lib/sports/close-game";
import { liveDateRange } from "@/lib/sports/live-schedule";

const SCHEDULE_MS = 15 * 60_000;
const DUE_MS = 30_000;
const LIVE_MS = 2 * 60_000;
const SCORE_MS = 60_000;
const CLOSE_MS = 60_000;

/** One window does the work when several are open. */
async function alone(name: string, run: () => Promise<void>): Promise<void> {
  if (navigator.locks)
    await navigator.locks.request(name, { ifAvailable: true }, (lock) =>
      lock ? run() : undefined,
    );
  else await run();
}

/** The leagues followed teams play in. A club also plays in the cups and Europe, so its games are looked for in the picked soccer leagues. */
async function followedLeagues(leagues: string[]): Promise<string[]> {
  const { HUB_LEAGUES } = await import("@/lib/sports/hub-data");
  const groupOf = (key: string) => HUB_LEAGUES.find((def) => def.key === key)?.group;
  const { teams } = readFavourites();
  const soccer = teams.some((team) => groupOf(team.leagueKey) === "soccer");
  return [
    ...new Set([
      ...teams.map((team) => team.leagueKey),
      ...(soccer ? leagues.filter((key) => groupOf(key) === "soccer") : []),
    ]),
  ];
}

/** The coming games of every followed team, esports included. */
async function followedGames(leagues: string[], signal: AbortSignal): Promise<SportsGame[]> {
  const [{ fetchHubSlice, dayStamp }, esports, { esportsSportsGame }, keys] = await Promise.all([
    import("@/lib/sports/hub-data"),
    import("@/lib/sports/esports-feeds"),
    import("@/lib/sports/esports-sports-game"),
    followedLeagues(leagues),
  ]);
  const { teams } = readFavourites();
  const day = dayStamp(new Date());
  const followed = readFollowedEsportsTeams();
  const answers = await Promise.allSettled([
    ...keys.map((key) =>
      fetchHubSlice(`${key}@${day}@upcoming`, signal).then((games) =>
        games.filter((game) => teams.some((team) => involvesTeam(game, team))),
      ),
    ),
    ...[...new Set(followed.map((team) => team.game))].map((game) =>
      esports
        .fetchEsportsFeed(game, { signal })
        .then((feed) =>
          feed.matches
            .filter((match) => followsEsportsMatch(followed, match))
            .map(esportsSportsGame),
        ),
    ),
  ]);
  return answers.flatMap((answer) => (answer.status === "fulfilled" ? answer.value : []));
}

let schedule: { leagues: string; at: number; games: Promise<SportsGame[]> } | null = null;

/** One answer for both loops, kept for a quarter of an hour. */
function followedSchedule(leagues: string): Promise<SportsGame[]> {
  const followed = JSON.stringify([
    leagues,
    readFavourites().teams.map((team) => team.id),
    readFollowedEsportsTeams().map((team) => team.id),
  ]);
  if (schedule?.leagues !== followed || Date.now() - schedule.at >= SCHEDULE_MS) {
    const games = followedGames(
      leagues.split(",").filter(Boolean),
      AbortSignal.timeout(60_000),
    ).catch((): SportsGame[] => {
      schedule = null;
      return [];
    });
    schedule = { leagues: followed, at: Date.now(), games };
  }
  return schedule.games;
}

export function useTeamReminders(allowed: boolean): void {
  const { settings } = useSettings();
  const on = allowed && settings.sportsTeamReminders;
  const leagues = settings.sportsLeagues.join(",");
  useEffect(() => {
    if (!on) return;
    const controller = new AbortController();
    let busy = false;
    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        const games = await followedSchedule(leagues);
        await alone("harbor-sports-team-reminders", async () => {
          const sent = readSentReminders();
          const due = dueTeamGames(games, sent, readSportsReminders(), reminderId, Date.now());
          if (!due.length || controller.signal.aborted) return;
          for (const game of due) {
            const shown = await sendSportsAlert({
              title: `${game.away.name} · ${game.home.name}`,
              body: [startsIn(game.startMs), game.league].join(" · "),
            });
            if (shown) sent[gameKey(game)] = game.startMs;
          }
          writeSentReminders(sent);
        });
      } catch {
        /* The next tick tries again. */
      } finally {
        busy = false;
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), DUE_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [on, leagues]);
}

/**
 * Tells once when a followed team's game is close near its end. The boards of followed leagues are
 * read every 15 minutes, and every minute only while a followed team is playing.
 */
export function useCloseGameAlerts(allowed: boolean): void {
  const { settings } = useSettings();
  const on = allowed && settings.sportsCloseGameAlerts;
  const leagues = settings.sportsLeagues.join(",");
  useEffect(() => {
    if (!on) return;
    const controller = new AbortController();
    /** When each followed game starts that is not over, by league. */
    let open = new Map<string, number[]>();
    let loadedAt = 0;
    let busy = false;
    const tick = async () => {
      if (busy || !readFavourites().teams.length) return;
      const now = Date.now();
      const all = now - loadedAt >= SCHEDULE_MS;
      const playing = [...open].filter(([, starts]) => starts.some((start) => start <= now));
      if (!all && !playing.length) return;
      busy = true;
      try {
        await alone("harbor-sports-close-games", async () => {
          const { fetchHubSlice, dayStamp } = await import("@/lib/sports/hub-data");
          const keys = all
            ? await followedLeagues(leagues.split(",").filter(Boolean))
            : playing.map(([key]) => key);
          const range = liveDateRange(dayStamp(new Date()));
          const { teams } = readFavourites();
          const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(45_000)]);
          const boards = await Promise.allSettled(
            keys.map((key) => fetchHubSlice(`${key}@${range}@live`, signal)),
          );
          if (controller.signal.aborted) return;
          const next = all ? new Map<string, number[]>() : new Map(open);
          const games = boards.flatMap((board, i) => {
            if (board.status === "rejected") {
              const before = open.get(keys[i]);
              if (before) next.set(keys[i], before);
              return [];
            }
            const followed = board.value.filter((game) =>
              teams.some((team) => involvesTeam(game, team)),
            );
            next.set(
              keys[i],
              followed.filter((game) => game.state !== "post").map((game) => game.startMs),
            );
            return followed;
          });
          open = next;
          if (all) loadedAt = now;
          const told = readCloseGames();
          const due = closeGamesToTell(games, teams, told);
          if (!due.length || !(await hasDesktopNotifyPermission())) return;
          for (const game of due) {
            const { title, body } = closeGameText(game, scoresAreHidden(), t);
            if (await sendDesktopNotification(title, body, closeGameLink(game)))
              told[gameKey(game)] = { game, at: Date.now() };
          }
          writeCloseGames(told);
        });
      } catch {
        /* The next tick tries again. */
      } finally {
        busy = false;
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), CLOSE_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [on, leagues]);
}

export function startsIn(startMs: number, now = Date.now()): string {
  const minutes = Math.ceil((startMs - now) / 60_000);
  return minutes > 0 ? t("Starts in {n} minutes", { n: minutes }) : t("Starting now");
}

/** Announces each followed Twitch channel once when it comes on air. */
export function useLiveAlerts(allowed: boolean): void {
  useEffect(() => {
    if (!allowed) return;
    const controller = new AbortController();
    let busy = false;
    const tick = async () => {
      if (busy || !readLiveAlerts().followed.length) return;
      busy = true;
      try {
        await alone("harbor-sports-live-alerts", async () => {
          const live = await fetchLiveChannels(
            readLiveAlerts().followed.map((item) => item.login),
            AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]),
          );
          if (controller.signal.aborted || !live.size) return;
          const { announce, seen } = liveAlertStep(readLiveAlerts(), live);
          for (const channel of announce)
            await sendSportsAlert({
              title: t("{name} is live", { name: channel.name }),
              body: `twitch.tv/${channel.login}`,
            });
          recordSeenLive(seen);
        });
      } finally {
        busy = false;
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), LIVE_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [allowed]);
}

/** The games someone asked about by name, as far as a reminder describes them. */
function remindedGames(): { id: string; tag: string; startMs: number }[] {
  return readSportsReminders()
    .filter((reminder) => !reminder.awaitingStartTime)
    .map(({ id, league, startMs }) => ({ id, tag: league, startMs }));
}

function newsAlert(news: ScoreNews, hidden: boolean): SportsAlert {
  const { game, kind, changed } = news;
  const shown = !hidden && kind !== "start";
  const side = (key: "away" | "home") => ({
    name: game[key].name,
    logo: game[key].logo,
    score: shown ? game[key].score : "",
    changed: changed.includes(key),
  });
  const sides = [side("away"), side("home")];
  return {
    title: sides.map((one) => [one.name, one.score].filter(Boolean).join(" ")).join(" · "),
    body: [
      kind === "start" ? t("Started") : kind === "end" ? t("Final") : game.detail,
      game.league,
    ]
      .filter(Boolean)
      .join(" · "),
    sides,
  };
}

/**
 * The start, each score and the result of every followed game. Nothing is fetched while none of them
 * is being played, and then only the leagues they are in.
 */
export function useScoreAlerts(allowed: boolean): void {
  const { settings } = useSettings();
  const on = allowed && settings.sportsScoreAlerts;
  const leagues = settings.sportsLeagues.join(",");
  useEffect(() => {
    if (!on) return;
    const controller = new AbortController();
    const known: KnownScores = new Map();
    const tracked = new Map<string, SportsGame>();
    let busy = false;
    const tick = async () => {
      if (busy || document.visibilityState === "hidden") return;
      busy = true;
      try {
        for (const game of await followedSchedule(leagues)) {
          const key = gameKey(game);
          // Seen before it began, so its start is news too.
          if (!known.has(key)) known.set(key, { state: game.state, home: "", away: "" });
          tracked.set(key, game);
        }
        const now = Date.now();
        const playing = [...tracked.values()].filter((game) => mayBePlaying(game, known, now));
        const asked = remindedGames().filter((one) => {
          const game = [...tracked.values()].find((each) => reminderId(each) === one.id);
          return game
            ? !playing.includes(game) && mayBePlaying(game, known, now)
            : one.startMs <= now && now < one.startMs + 8 * 3_600_000;
        });
        if (!playing.length && !asked.length) return;
        const [{ fetchHubSlice, dayStamp, hubLeague }, esports, { esportsSportsGame }] =
          await Promise.all([
            import("@/lib/sports/hub-data"),
            import("@/lib/sports/esports-feeds"),
            import("@/lib/sports/esports-sports-game"),
          ]);
        const slices = new Set<string>();
        const feeds = new Set<EsportsGameId>();
        for (const { tag, startMs } of [
          ...playing.map((game) => ({ tag: game.league, startMs: game.startMs })),
          ...asked,
        ]) {
          const feed = ESPORTS_TAGS[tag];
          const league = hubLeague(tag);
          if (feed) feeds.add(feed);
          else if (league) slices.add(`${league.key}@${dayStamp(new Date(startMs))}@live`);
        }
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]);
        const answers = await Promise.allSettled([
          ...[...slices].map((key) => fetchHubSlice(key, signal)),
          ...[...feeds].map((game) =>
            esports
              .fetchEsportsFeed(game, { signal })
              .then((feed) => feed.matches.map(esportsSportsGame)),
          ),
        ]);
        if (controller.signal.aborted) return;
        const wanted = new Set(playing.map(gameKey));
        const named = new Set(asked.map((one) => one.id));
        const games = answers
          .flatMap((answer) => (answer.status === "fulfilled" ? answer.value : []))
          .filter((game) => wanted.has(gameKey(game)) || named.has(reminderId(game)));
        for (const game of games) tracked.set(gameKey(game), game);
        for (const news of scoreNews(known, games, (game) => hubLeague(game.league)?.group ?? "esports"))
          await sendSportsAlert(newsAlert(news, scoresAreHidden()));
      } catch {
        /* The next tick tries again. */
      } finally {
        busy = false;
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), SCORE_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [on, leagues]);
}

const ESPORTS_TAGS: Record<string, EsportsGameId> = {
  DOTA2: "dota2",
  LOL: "lol",
  VALORANT: "valorant",
  CS2: "cs2",
  RLCS: "rocketleague",
  R6: "r6",
  OWCS: "overwatch",
  CDL: "cod",
};
