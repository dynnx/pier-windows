import { Suspense, useEffect, useMemo, useState, type ReactNode, type Ref } from "react";
import { ChevronDown } from "lucide-react";
import { useT, useUiLanguage } from "@/lib/i18n";
import { relativeCardStart } from "@/lib/sports/card-context";
import { CALENDAR_SOURCE, leagueSportIcon } from "@/lib/sports/calendar-sports";
import { getLeagueLabel, type SportsGame, type SportsSide } from "@/lib/sports/espn";
import { formatSportsEventDate } from "@/lib/sports/event-date";
import {
  lastResult,
  leagueOf,
  matchSides,
  nextFixture,
  outcomeFor,
  recentForm,
  type FavouriteTeam,
} from "@/lib/sports/favourites";
import { shortScore, dayTimeline, isLiveNow, shortList } from "@/lib/sports/front-page";
import { gameKey } from "@/lib/sports/hub-cache";
import { hubLeague } from "@/lib/sports/hub-data";
import type { TeamIdentity } from "@/lib/sports/team-profile";
import { fetchTeamSummaryLine, type TeamSummaryLine } from "@/lib/sports/team-summary-line";
import { FormSquares } from "./form-squares";
import { EventLogo } from "./hub-cards";
import { SportsHeroScenery } from "./sports-hero-scenery";
import { TeamProfileDialog, TeamProfileLink, teamIdentity } from "./team-profile-link";
import { kickoffLabel, useTeamGames } from "./team-row";
import { useSportsArtwork } from "./use-artwork";
import { useEventVenuePhoto } from "./use-event-venue-photo";
import "./front-page.css";

type Open = (game: SportsGame) => void;

/** Sports where the event has the name, not the two sides. */
const EVENT_GROUPS = new Set(["combat", "boxing", "esports", "golf", "motorsport"]);

function isEvent(game: SportsGame): boolean {
  return (
    !!game.context?.name &&
    (!game.away.name || EVENT_GROUPS.has(hubLeague(game.league)?.group ?? ""))
  );
}

function leagueName(game: SportsGame): string {
  const league = hubLeague(game.league);
  return league ? getLeagueLabel(league) : game.league;
}

/** A draw, or a covered score, dims nobody. */
function lost(game: SportsGame, other: SportsSide): boolean {
  return game.state === "post" && other.winner;
}

/** The current time, moving while the page is in front. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

function clock(ms: number, locale: string): string {
  return new Date(ms).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
}

export function LeadGame({
  game,
  now,
  loading,
  onOpen,
  onCustomize,
}: {
  game?: SportsGame;
  now: number;
  loading: boolean;
  onOpen: Open;
  onCustomize: () => void;
}) {
  const t = useT();
  const locale = useUiLanguage();
  const venuePhoto = useEventVenuePhoto(game);
  const art = useSportsArtwork(venuePhoto ? undefined : game);
  const [broken, setBroken] = useState<string[]>([]);
  if (!game)
    return loading ? (
      <section className="sfp-lead is-loading" role="status" aria-label={t("Loading schedules…")}>
        <i />
        <i />
        <i />
      </section>
    ) : (
      <section className="sfp-lead is-empty">
        <h2>{t("No games to show")}</h2>
        <button type="button" className="sh-button primary" onClick={onCustomize}>
          {t("Choose your sports")}
        </button>
      </section>
    );
  const league = hubLeague(game.league);
  const event = isEvent(game);
  const live = isLiveNow(game);
  const photo = [venuePhoto?.photo, game.artwork, game.poster].find(
    (url): url is string => !!url && !broken.includes(url),
  );
  const where = [game.context?.venue, ...new Set(game.broadcasts ?? [])]
    .filter(Boolean)
    .slice(0, 3);
  const soon = game.startMs - now;
  const scored = game.state !== "pre";
  const line = (side: SportsSide, logo: string | undefined) => (
    <div className="sfp-lead-side">
      <EventLogo
        side={{ ...side, logo: logo || side.logo }}
        large
        fallback={league?.logo}
        sport={league?.group}
      />
      <TeamProfileLink team={teamIdentity(game, side)} className="sfp-lead-name">
        <strong>{side.name}</strong>
        {side.record && <small>{side.record}</small>}
      </TeamProfileLink>
      {scored && <b>{shortScore(side.score)}</b>}
    </div>
  );
  return (
    <section className="sfp-lead" aria-label={t("Featured event")}>
      <div className="sfp-lead-photo" aria-hidden="true">
        {photo ? (
          <img
            key={photo}
            src={photo}
            alt=""
            draggable={false}
            decoding="async"
            onError={() => setBroken((prior) => [...prior, photo])}
          />
        ) : (
          <SportsHeroScenery league={game.league} sport={league?.group} />
        )}
      </div>
      <p className="sfp-lead-status">
        {live && <span className="sfp-live">{t("Live")}</span>}
        <span>{leagueName(game)}</span>
        <span>
          {live
            ? game.detail
            : soon > 0 && soon < 12 * 3_600_000 && game.dateOnly === undefined
              ? `${clock(game.startMs, locale)} · ${relativeCardStart(game.startMs, locale, now)}`
              : formatSportsEventDate(game.startMs, locale, false, game.dateOnly)}
        </span>
      </p>
      {event ? (
        <div className="sfp-lead-event">
          <h2>{game.context!.name}</h2>
          {game.source !== CALENDAR_SOURCE && game.home.name && (
            <p>{[game.home.name, game.away.name].filter(Boolean).join(" · ")}</p>
          )}
        </div>
      ) : (
        <h2 className="sfp-lead-sides">
          {game.away.name && line(game.away, art.away)}
          {line(game.home, art.home)}
        </h2>
      )}
      <div className="sfp-lead-foot">
        <button type="button" className="sh-button primary" onClick={() => onOpen(game)}>
          {t("Open game")}
        </button>
        {where.length > 0 && <span>{where.join(" · ")}</span>}
      </div>
    </section>
  );
}

/** One game on one line. `when` is the text in the time column. */
export function GameLine({
  game,
  when,
  onOpen,
  label,
  children,
}: {
  game: SportsGame;
  when: ReactNode;
  onOpen: Open;
  label?: string;
  /** Replaces the league and channel at the end. */
  children?: ReactNode;
}) {
  const t = useT();
  const league = hubLeague(game.league);
  const scored = game.state !== "pre";
  const channel = game.state === "post" ? undefined : game.broadcasts?.[0];
  const side = (value: SportsSide, other: SportsSide) => (
    <span className="sfp-side" data-behind={lost(game, other) || undefined}>
      <EventLogo side={value} fallback={league?.logo} sport={league?.group} />
      <strong>
        {value.rank && <small>{value.rank}</small>}
        {value.name}
      </strong>
    </span>
  );
  return (
    <li>
      <button type="button" className="sfp-game" aria-label={label} onClick={() => onOpen(game)}>
        <span className="sfp-when">{when}</span>
        {isEvent(game) ? (
          <span className="sfp-side sfp-event">
            <EventLogo
              side={{ ...game.home, logo: league?.logo ?? "" }}
              fallback={league?.logo}
              sport={leagueSportIcon(league)}
            />
            <strong>{game.context!.name}</strong>
          </span>
        ) : (
          <>
            {side(game.away, game.home)}
            <span className="sfp-score" data-live={isLiveNow(game) || undefined}>
              {scored ? (
                <>
                  <b>{shortScore(game.away.score)}</b>
                  <i aria-hidden="true">–</i>
                  <b>{shortScore(game.home.score)}</b>
                </>
              ) : (
                <span>{t("at")}</span>
              )}
            </span>
            {side(game.home, game.away)}
          </>
        )}
        <span className="sfp-meta">
          {children ?? [leagueName(game), channel].filter(Boolean).join(" · ")}
        </span>
      </button>
    </li>
  );
}

/** A quiet list of games under one heading, short until asked. */
export function GameList({
  title,
  games,
  onOpen,
  limit = 5,
  labelFor,
  metaFor,
}: {
  title: string;
  games: SportsGame[];
  onOpen: Open;
  limit?: number;
  labelFor?: (game: SportsGame) => string;
  metaFor?: (game: SportsGame) => ReactNode;
}) {
  const t = useT();
  const locale = useUiLanguage();
  const [all, setAll] = useState(false);
  if (!games.length) return null;
  const unique = [...new Map(games.map((game) => [gameKey(game), game])).values()].slice(0, 36);
  const shown = all || unique.length <= limit + 1 ? unique : unique.slice(0, limit);
  return (
    <section className="sfp-section">
      <SectionHead title={title} />
      <ul className="sfp-list">
        {shown.map((game) => (
          <GameLine
            key={gameKey(game)}
            game={game}
            onOpen={onOpen}
            label={labelFor?.(game)}
            when={
              isLiveNow(game) ? (
                <LiveText game={game} />
              ) : (
                formatSportsEventDate(game.startMs, locale, true, game.dateOnly)
              )
            }
          >
            {metaFor?.(game)}
          </GameLine>
        ))}
      </ul>
      {shown.length < unique.length && (
        <button type="button" className="sfp-more" onClick={() => setAll(true)}>
          {t("Show all {n}", { n: unique.length })}
        </button>
      )}
    </section>
  );
}

function SectionHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="sfp-head">
      <h2>{title}</h2>
      {children}
    </header>
  );
}

function LiveText({ game }: { game: SportsGame }) {
  const t = useT();
  return (
    <span className="sfp-live">
      <span className="sr-only">{t("Live")} </span>
      {game.detail || t("Live")}
    </span>
  );
}

const LIVE_LIMIT = 8;
const LATER_LIMIT = 10;

/** Today from first game to last, with the current time drawn where it belongs. */
export function TodayTimeline({
  games,
  teams,
  now,
  showLive,
  showDay,
  loading,
  onOpen,
  onSchedule,
  actionRef,
}: {
  games: SportsGame[];
  teams: FavouriteTeam[];
  now: number;
  /** The "Live now" switch: without it, games being played are left out. */
  showLive: boolean;
  /** The schedule switch: without it, only games being played are listed. */
  showDay: boolean;
  loading: boolean;
  onOpen: Open;
  onSchedule: () => void;
  actionRef?: Ref<HTMLSpanElement>;
}) {
  const t = useT();
  const locale = useUiLanguage();
  const day = useMemo(() => dayTimeline(games, teams, now), [games, teams, now]);
  const [showEarlier, setShowEarlier] = useState(false);
  const [allNow, setAllNow] = useState(false);
  const [allLater, setAllLater] = useState(false);
  if (!showDay && !showLive) return null;
  const running = showDay
    ? day.now.filter((game) => showLive || !isLiveNow(game))
    : day.now.filter(isLiveNow);
  if (!showDay && !running.length) return null;
  const runningShown = allNow ? running : shortList(running, teams, LIVE_LIMIT);
  const later = showDay ? [...day.later, ...day.anytime] : [];
  const laterShown = allLater ? later : shortList(later, teams, LATER_LIMIT);
  const earlier = showDay ? day.earlier : [];
  const empty = !running.length && !later.length && !earlier.length;
  const startOf = (game: SportsGame) =>
    game.dateOnly === undefined ? clock(game.startMs, locale) : t("Time TBA");
  return (
    <section className="sfp-section sfp-today">
      <SectionHead title={t(showDay ? "Today" : "Live now")}>
        <span ref={actionRef} className="sfp-action" />
        <button type="button" className="sfp-link" onClick={onSchedule}>
          {t("Full schedule")}
        </button>
      </SectionHead>
      {earlier.length > 0 && (
        <>
          <button
            type="button"
            className="sfp-earlier"
            aria-expanded={showEarlier}
            onClick={() => setShowEarlier(!showEarlier)}
          >
            <ChevronDown size={15} aria-hidden="true" />
            {t("Finished today")}
            <span>{earlier.length}</span>
          </button>
          {showEarlier && (
            <ul className="sfp-list">
              {earlier.map((game) => (
                <GameLine
                  key={gameKey(game)}
                  game={game}
                  onOpen={onOpen}
                  when={game.detail || t("Final")}
                />
              ))}
            </ul>
          )}
        </>
      )}
      {runningShown.length > 0 && (
        <ul className="sfp-list">
          {runningShown.map((game) => (
            <GameLine
              key={gameKey(game)}
              game={game}
              onOpen={onOpen}
              when={isLiveNow(game) ? <LiveText game={game} /> : startOf(game)}
            />
          ))}
        </ul>
      )}
      {runningShown.length < running.length && (
        <button type="button" className="sfp-more" onClick={() => setAllNow(true)}>
          {t("Show all {n}", { n: running.length })}
        </button>
      )}
      {showDay && !empty && (
        <div className="sfp-now">
          <span>
            {t("Now")} <time dateTime={new Date(now).toISOString()}>{clock(now, locale)}</time>
          </span>
        </div>
      )}
      {laterShown.length > 0 && (
        <ul className="sfp-list">
          {laterShown.map((game, i) => {
            const start = startOf(game);
            const repeated = i > 0 && startOf(laterShown[i - 1]) === start;
            return (
              <GameLine
                key={gameKey(game)}
                game={game}
                onOpen={onOpen}
                when={<span className={repeated ? "sr-only" : undefined}>{start}</span>}
              />
            );
          })}
        </ul>
      )}
      {laterShown.length < later.length && (
        <button type="button" className="sfp-more" onClick={() => setAllLater(true)}>
          {t("Show all {n}", { n: later.length })}
        </button>
      )}
      {showDay && !later.length && (
        <p className="sfp-quiet">
          {t(
            loading && empty
              ? "Loading schedules…"
              : empty
                ? "No games today"
                : "No more games today",
          )}
        </p>
      )}
    </section>
  );
}

const TEAM_LIMIT = 6;
const MAX_TEAMS = 16;

/** One plain line for each followed team: standing, last result, next game and form. */
export function TeamLines({
  teams,
  board,
  onOpen,
  onCustomize,
}: {
  teams: FavouriteTeam[];
  board: SportsGame[];
  onOpen: Open;
  onCustomize: () => void;
}) {
  const t = useT();
  const [all, setAll] = useState(false);
  // Held here, not in the line: unfollowing from the profile takes the line away.
  const [profile, setProfile] = useState<TeamIdentity | null>(null);
  const capped = teams.slice(0, MAX_TEAMS);
  const shown = all || capped.length <= TEAM_LIMIT + 1 ? capped : capped.slice(0, TEAM_LIMIT);
  return (
    <>
      <section className="sfp-section">
        <SectionHead title={t("Your teams")}>
          {teams.length > 0 && (
            <button type="button" className="sfp-link" onClick={onCustomize}>
              {t("Edit")}
            </button>
          )}
        </SectionHead>
        {teams.length === 0 ? (
          <p className="sfp-quiet">
            {t("Follow a team to see its games here.")}
            <button type="button" className="sh-button" onClick={onCustomize}>
              {t("Choose teams")}
            </button>
          </p>
        ) : (
          <ul className="sfp-list">
            {shown.map((team) => (
              <TeamLine
                key={`${team.leagueKey}:${team.id}`}
                team={team}
                board={board}
                onOpen={onOpen}
                onProfile={setProfile}
              />
            ))}
          </ul>
        )}
        {shown.length < capped.length && (
          <button type="button" className="sfp-more" onClick={() => setAll(true)}>
            {t("Show all {n}", { n: capped.length })}
          </button>
        )}
      </section>
      {profile && (
        <Suspense fallback={null}>
          <TeamProfileDialog team={profile} onClose={() => setProfile(null)} />
        </Suspense>
      )}
    </>
  );
}

function TeamLine({
  team,
  board,
  onOpen,
  onProfile,
}: {
  team: FavouriteTeam;
  board: SportsGame[];
  onOpen: Open;
  onProfile: (team: TeamIdentity) => void;
}) {
  const t = useT();
  const league = leagueOf(team.leagueKey);
  const { games, loading } = useTeamGames(team, board);
  const [line, setLine] = useState<TeamSummaryLine | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetchTeamSummaryLine(team.leagueKey, team.id, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setLine(next);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [team.leagueKey, team.id]);
  const next = nextFixture(games);
  const last = lastResult(games);
  const standing = [line?.record, line?.standing].filter(Boolean).join(" · ");
  return (
    <li className="sfp-team">
      <TeamProfileLink
        className="sfp-team-name"
        onOpen={onProfile}
        team={{
          id: team.id,
          name: team.name,
          logo: team.logo,
          league: league?.tag ?? team.leagueKey,
        }}
      >
        <EventLogo
          side={{ ...team, score: "", winner: false }}
          fallback={league?.logo}
          sport={team.group}
        />
        <span>
          <strong>{team.name}</strong>
          <small>{standing || (league ? getLeagueLabel(league) : "")}</small>
        </span>
      </TeamProfileLink>
      <FormSquares outcomes={recentForm(games, team)} />
      {loading && !games.length ? (
        <span className="sfp-team-wait" role="status" aria-label={t("Loading…")} />
      ) : !next && !last ? (
        <small className="sfp-team-none">{t("No fixtures scheduled")}</small>
      ) : (
        <>
          {last ? (
            <TeamLineGame game={last} team={team} onOpen={onOpen} />
          ) : (
            <span className="sfp-team-game" />
          )}
          {next ? (
            <TeamLineGame game={next} team={team} onOpen={onOpen} />
          ) : (
            <span className="sfp-team-game" />
          )}
        </>
      )}
    </li>
  );
}

function TeamLineGame({
  game,
  team,
  onOpen,
}: {
  game: SportsGame;
  team: FavouriteTeam;
  onOpen: Open;
}) {
  const t = useT();
  const locale = useUiLanguage();
  const { own, opponent, atHome } = matchSides(game, team);
  const outcome = outcomeFor(game, team);
  const live = isLiveNow(game);
  return (
    <button type="button" className="sfp-team-game" onClick={() => onOpen(game)}>
      <small>
        {live ? (
          <LiveText game={game} />
        ) : game.state === "pre" ? (
          kickoffLabel(game.startMs, locale)
        ) : outcome ? (
          t(outcome === "win" ? "Won" : outcome === "loss" ? "Lost" : "Drew")
        ) : (
          t("Last")
        )}
      </small>
      <span>
        {game.state !== "pre" && (
          <b data-outcome={outcome ?? undefined}>
            {shortScore(own.score) || "0"}–{shortScore(opponent.score) || "0"}
          </b>
        )}
        {atHome ? t("vs") : t("at")} {opponent.name || opponent.abbr}
      </span>
    </button>
  );
}
