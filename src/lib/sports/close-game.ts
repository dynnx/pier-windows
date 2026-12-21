import type { SportsGame } from "./espn-types";
import { involvesTeam, type FavouriteTeam } from "./favourites";
import { gameKey } from "./hub-cache";
import { hubLeague } from "./hub-data";

// "Tell me when it is close": one notification per game, late in a followed team's tight game.

const KEY = "harbor.sports.close-games.v1";
const KEEP_MS = 2 * 86_400_000;

/** How near the score has to be, and how little time may be left, in a timed sport. */
const TIMED: Record<string, { periods: number; minutes: number; margin: number }> = {
  football: { periods: 4, minutes: 5, margin: 8 },
  basketball: { periods: 4, minutes: 3, margin: 5 },
  hockey: { periods: 3, minutes: 5, margin: 1 },
};
/** Sports whose clock counts up, by match minute. */
const COUNTING_UP: Record<string, { from: number; margin: number }> = {
  soccer: { from: 80, margin: 1 },
  rugby: { from: 70, margin: 7 },
};
const BASEBALL = { inning: 8, margin: 1 };
/** Men's college basketball plays two halves; every other league here plays quarters. */
const TWO_HALVES = new Set(["NCAA", "NCAAB"]);

function margin(game: Pick<SportsGame, "home" | "away">): number | null {
  if (!game.home.score.trim() || !game.away.score.trim()) return null;
  const gap = Math.abs(Number(game.home.score) - Number(game.away.score));
  return Number.isFinite(gap) ? gap : null;
}

/** "7:28 - 4th" as the period and the minutes left; "End of 4th" has none left. */
function clockOf(detail: string): { period: number; left: number; ended: boolean } | null {
  const period = /\b(\d)(?:st|nd|rd|th)\b/i.exec(detail);
  if (!period) return null;
  const clock = /\b(\d{1,2}):(\d{2})\b/.exec(detail);
  // Basketball drops the minutes in the last one: "42.1 - 4th".
  const seconds = /^\s*(\d{1,2})\.\d/.exec(detail);
  const ended = /\bend\b/i.test(detail);
  if (!clock && !seconds && !ended) return null;
  const left = clock ? +clock[1] + +clock[2] / 60 : seconds ? +seconds[1] / 60 : 0;
  return { period: +period[1], left, ended };
}

/**
 * Whether a running game is tied or nearly so with little left to play. `group` is the sport. Reads
 * the real score, so it never gets a covered game.
 */
export function isCloseGame(
  game: Pick<SportsGame, "state" | "detail" | "home" | "away" | "league" | "savedAt">,
  group = hubLeague(game.league)?.group ?? "",
): boolean {
  if (game.state !== "in" || game.savedAt !== undefined) return false;
  const gap = margin(game);
  if (gap === null) return false;
  const detail = game.detail;

  const timed = TIMED[group];
  if (timed) {
    if (gap > timed.margin) return false;
    if (/\b\d?OT\b|overtime|shootout|\bSO\b/i.test(detail)) return true;
    const clock = clockOf(detail);
    if (!clock) return false;
    const last = TWO_HALVES.has(game.league) ? 2 : timed.periods;
    if (clock.period < last) return false;
    return clock.ended ? gap === 0 : clock.left <= timed.minutes;
  }

  const counting = COUNTING_UP[group];
  if (counting) {
    if (gap > counting.margin) return false;
    if (/\bET\b|extra time|pens|penalties/i.test(detail)) return true;
    const minute = /^\s*(\d{1,3})(?:'|\b)/.exec(detail);
    return !!minute && +minute[1] >= counting.from;
  }

  if (group === "baseball" || group === "softball") {
    if (gap > BASEBALL.margin) return false;
    const inning = /\b(?:top|bot|bottom|mid|middle|end)\b\D*(\d{1,2})/i.exec(detail);
    const from = group === "softball" ? BASEBALL.inning - 2 : BASEBALL.inning;
    return !!inning && +inning[1] >= from;
  }
  return false;
}

export type CloseGameRecord = {
  /** Keeps the game, so the notification can open it. */
  game: SportsGame;
  at: number;
};

export function readCloseGames(now = Date.now()): Record<string, CloseGameRecord> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value as Record<string, Partial<CloseGameRecord> | null>).filter(
        (entry): entry is [string, CloseGameRecord] =>
          !!entry[1]?.game?.home &&
          !!entry[1].game.away &&
          typeof entry[1].at === "number" &&
          entry[1].at > now - KEEP_MS,
      ),
    );
  } catch {
    return {};
  }
}

export function writeCloseGames(records: Record<string, CloseGameRecord>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(records));
  } catch {
    /* Without storage the alert still shows; it may show again after a restart. */
  }
}

/** Close games of followed teams that have not been announced yet. */
export function closeGamesToTell(
  games: SportsGame[],
  teams: readonly FavouriteTeam[],
  told: Record<string, unknown>,
): SportsGame[] {
  const seen = new Set<string>();
  return games.filter((game) => {
    const key = gameKey(game);
    if (seen.has(key) || key in told) return false;
    seen.add(key);
    return isCloseGame(game) && teams.some((team) => involvesTeam(game, team));
  });
}

/** What the notification says. While scores are hidden it names the teams and nothing else. */
export function closeGameText(
  game: SportsGame,
  hidden: boolean,
  say: (text: string, values?: Record<string, string>) => string,
): { title: string; body: string } {
  const teams = `${game.away.name} · ${game.home.name}`;
  if (hidden) return { title: say("Close game"), body: teams };
  const tied = game.away.score === game.home.score;
  return {
    title: say(tied ? "Tied late" : "Close game"),
    body: `${game.away.name} ${game.away.score} · ${game.home.name} ${game.home.score} · ${game.detail}`,
  };
}

const LINK = "harbor://detail/sports/";

export function closeGameLink(game: SportsGame): string {
  return LINK + encodeURIComponent(gameKey(game));
}
