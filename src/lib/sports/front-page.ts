import type { SportsGame } from "./espn-types";
import { involvesTeam, type FavouriteTeam } from "./favourites";
import { eventCards, gameKey } from "./hub-cache";
import { featuredEvents } from "./hub-discovery";

const DAY_MS = 86_400_000;

const followed = (game: SportsGame, teams: readonly FavouriteTeam[]) =>
  teams.some((team) => involvesTeam(game, team));

/** Saved scores are old, so a game read from them does not count as live. */
export function isLiveNow(game: SportsGame): boolean {
  return game.state === "in" && game.savedAt === undefined;
}

/** The one game on top: a followed team's live game, any live game, a followed team's next, the next big one. */
export function pickLead(
  live: SportsGame[],
  upcoming: SportsGame[],
  teams: readonly FavouriteTeam[],
  now: number,
): SportsGame | undefined {
  const playing = live.filter(isLiveNow);
  const coming = upcoming.filter((game) => game.state === "pre" && game.startMs > now);
  return (
    playing.find((game) => followed(game, teams)) ??
    featuredEvents(playing, [])[0] ??
    coming
      .filter((game) => game.startMs - now < DAY_MS && followed(game, teams))
      .sort((a, b) => a.startMs - b.startMs)[0] ??
    featuredEvents([], coming)[0]
  );
}

export type DayTimeline = {
  /** Finished, oldest first. */
  earlier: SportsGame[];
  /** On right now, or past its start without a score yet. */
  now: SportsGame[];
  later: SportsGame[];
  /** Today, but without a published time. */
  anytime: SportsGame[];
};

function isToday(game: SportsGame, now: number): boolean {
  if (game.dateOnly !== undefined) {
    const day = new Date(now);
    const pad = (value: number) => String(value).padStart(2, "0");
    return (
      game.dateOnly === `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`
    );
  }
  return new Date(game.startMs).toDateString() === new Date(now).toDateString();
}

/** Today in the order it happens. A live game stays, even when it began before midnight. */
export function dayTimeline(
  games: SportsGame[],
  teams: readonly FavouriteTeam[],
  now: number,
): DayTimeline {
  const result: DayTimeline = { earlier: [], now: [], later: [], anytime: [] };
  const unique = [...new Map(games.map((game) => [gameKey(game), game])).values()];
  for (const game of eventCards(unique)) {
    if (isLiveNow(game)) result.now.push(game);
    else if (!isToday(game, now)) continue;
    else if (game.state === "post") result.earlier.push(game);
    else if (game.dateOnly !== undefined) result.anytime.push(game);
    else if (game.startMs <= now) result.now.push(game);
    else result.later.push(game);
  }
  const mine = new Set(unique.filter((game) => followed(game, teams)));
  const order = (a: SportsGame, b: SportsGame) =>
    a.startMs - b.startMs || Number(mine.has(b)) - Number(mine.has(a));
  for (const list of Object.values(result)) list.sort(order);
  return result;
}

/** The first rows of a long list, plus any followed team's game further down. */
export function shortList(
  games: SportsGame[],
  teams: readonly FavouriteTeam[],
  limit: number,
): SportsGame[] {
  if (games.length <= limit + 2) return games;
  return games.filter((game, i) => i < limit || followed(game, teams));
}

/** A score that fits one line: cricket adds overs and a target in brackets, which rows leave out. */
export function shortScore(score: string): string {
  return score.replace(/\s*\([^)]*\)\s*$/, "").trim();
}
