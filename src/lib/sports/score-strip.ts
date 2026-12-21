import type { SportsGame } from "./espn-types";
import { involvesTeam, type FavouriteTeam } from "./favourites";
import { isLiveNow } from "./front-page";
import { gameKey } from "./hub-cache";

const MAX_LEAGUES = 16;
const MAX_GAMES = 24;

/** The leagues to ask: those of followed teams first, then the picked ones. */
export function stripLeagues(teams: readonly FavouriteTeam[], picked: readonly string[]): string[] {
  return [...new Set([...teams.map((team) => team.leagueKey), ...picked])].slice(0, MAX_LEAGUES);
}

/** Followed teams playing, other live games, then what followed teams still have or had today. */
export function stripGames(
  games: SportsGame[],
  teams: readonly FavouriteTeam[],
  now: number,
): SportsGame[] {
  const today = new Date(now).toDateString();
  const rank = (game: SportsGame): number => {
    // Cards, races and tournaments have no two scores to show.
    if (!game.away.name || !game.home.name) return -1;
    const mine = teams.some((team) => involvesTeam(game, team));
    if (isLiveNow(game)) return mine ? 0 : 1;
    if (!mine || new Date(game.startMs).toDateString() !== today) return -1;
    return game.state === "post" ? 3 : 2;
  };
  return [...new Map(games.map((game) => [gameKey(game), game])).values()]
    .map((game) => ({ game, rank: rank(game) }))
    .filter((entry) => entry.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.game.startMs - b.game.startMs)
    .slice(0, MAX_GAMES)
    .map((entry) => entry.game);
}
