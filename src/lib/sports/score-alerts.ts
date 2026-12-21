import type { SportsGame, SportsSide } from "./espn-types";
import { gameKey } from "./hub-cache";

// News about a followed game while it is played: the start, a new score and the result.

/** Sports where a point is news. Elsewhere only the start and the result are told. */
const EVERY_SCORE = new Set(["soccer", "football", "hockey", "baseball", "esports", "rugby"]);
const LONGEST_MS = 8 * 3_600_000;
const EARLY_MS = 2 * 60_000;

export type ScoreNews = {
  kind: "start" | "score" | "end";
  game: SportsGame;
  /** The sides that scored. */
  changed: ("home" | "away")[];
};
type Known = { state: SportsGame["state"]; home: string; away: string };
export type KnownScores = Map<string, Known>;

/** Worth asking about now. Nothing is asked for while no followed game is on. */
export function mayBePlaying(game: SportsGame, known: KnownScores, now: number): boolean {
  if (game.dateOnly !== undefined || known.get(gameKey(game))?.state === "post") return false;
  return game.startMs - EARLY_MS <= now && now < game.startMs + LONGEST_MS;
}

const score = (side: SportsSide) => side.score.trim();

/** What is new since the last look. A game seen for the first time is only noted. */
export function scoreNews(
  known: KnownScores,
  games: SportsGame[],
  groupOf: (game: SportsGame) => string,
): ScoreNews[] {
  const news: ScoreNews[] = [];
  for (const game of games) {
    if (game.savedAt !== undefined) continue;
    const key = gameKey(game);
    const before = known.get(key);
    const next: Known = { state: game.state, home: score(game.home), away: score(game.away) };
    // A feed that forgets a score for a moment must not announce it again.
    if (before && game.state === "in") {
      next.home ||= before.home;
      next.away ||= before.away;
    }
    known.set(key, next);
    if (!before || before.state === "post") continue;
    if (game.state === "post") news.push({ kind: "end", game, changed: [] });
    else if (game.state === "in" && before.state === "pre")
      news.push({ kind: "start", game, changed: [] });
    else if (game.state === "in" && EVERY_SCORE.has(groupOf(game))) {
      const changed = (["away", "home"] as const).filter(
        (side) => next[side] !== before[side] && !(before[side] === "" && Number(next[side]) === 0),
      );
      if (changed.length) news.push({ kind: "score", game, changed });
    }
  }
  return news;
}
