import { useSyncExternalStore } from "react";
import type { LeagueDef, SportsGame } from "@/lib/sports/espn";
import { getSportsConsentSnapshot } from "./consent";
import { leagueOf, type FavouriteTeam } from "./favourites";
import { dayStamp, fetchHubSlice, HUB_LEAGUES, hubLeague, parseDbEvents } from "./hub-data";
import type { SportsEventHit } from "./search-events";
import { normalizeSportsSearch } from "./search-text";
import type { TeamIdentity } from "./team-profile";

const LOOKUP_MS = 3000;
const CLOSE_MS = 36 * 60 * 60 * 1000;

/** The team whose page Sports has to open once it is in front and its notice is agreed to. */
let askedTeam: TeamIdentity | null = null;
const listeners = new Set<() => void>();

function setAskedTeam(next: TeamIdentity | null) {
  if (askedTeam === next) return;
  askedTeam = next;
  for (const listener of listeners) listener();
}

export function askForTeam(team: FavouriteTeam): void {
  const league = leagueOf(team.leagueKey);
  if (!league) return;
  setAskedTeam({ id: team.id, name: team.name, logo: team.logo, league: league.tag });
}

export const forgetAskedTeam = () => setAskedTeam(null);
export const getAskedTeam = () => askedTeam;

export function useAskedTeam(): TeamIdentity | null {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, getAskedTeam);
}

const same = (left: string, right: string) => {
  const a = normalizeSportsSearch(left);
  const b = normalizeSportsSearch(right);
  return !!a && !!b && (a === b || ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `));
};

/** The leagues a published league name can mean, the exact one first. */
export function leaguesNamed(id: string, name: string): LeagueDef[] {
  const byId = HUB_LEAGUES.find((league) => !!id && league.path === id);
  if (byId) return [byId];
  const wanted = normalizeSportsSearch(name);
  if (!wanted) return [];
  const names = (league: LeagueDef) => [league.labelEn, league.tag].map(normalizeSportsSearch);
  const exact = HUB_LEAGUES.filter((league) => names(league).includes(wanted));
  if (exact.length) return exact.slice(0, 1);
  return HUB_LEAGUES.filter((league) =>
    names(league).some((label) => label.length > 5 && wanted.endsWith(` ${label}`)),
  ).slice(0, 2);
}

/** The same game on a scoreboard: both sides, or the name of the event, close to the same time. */
export function sameGameOnBoard(found: SportsGame, board: SportsGame[]): SportsGame | undefined {
  const matches = board.filter((game) => {
    if (Math.abs(game.startMs - found.startMs) > CLOSE_MS) return false;
    if (!found.away.name) return same(game.context?.name ?? "", found.context?.name ?? "");
    return (
      (same(game.home.name, found.home.name) && same(game.away.name, found.away.name)) ||
      (same(game.home.name, found.away.name) && same(game.away.name, found.home.name))
    );
  });
  const id = matches[0]?.context?.id;
  const oneEvent = !found.away.name && !!id && matches.every((game) => game.context?.id === id);
  return matches.length === 1 || oneEvent ? matches[0] : undefined;
}

/** What the search already knows about the game. Enough for its page, without live details. */
export function gameFromHit(hit: SportsEventHit): SportsGame | undefined {
  if (!hit.row) return undefined;
  const name = hit.league || "Sports";
  const league = leaguesNamed(hit.row.idLeague ?? "", name).find(
    (item) =>
      item.path === hit.row?.idLeague ||
      normalizeSportsSearch(item.tag) === normalizeSportsSearch(name),
  );
  const def: LeagueDef = league ?? {
    key: name,
    tag: name,
    label: name,
    labelEn: name,
    path: "",
    group: "",
    logo: "",
  };
  return parseDbEvents([hit.row as Record<string, string | null>], def)[0];
}

export type FoundGame = { game: SportsGame; related?: SportsGame[] };

/**
 * The page for a game found by search. With a scoreboard for its league that is the full game page,
 * otherwise the page with what was published about it. Nothing is asked online before the Sports
 * notice is agreed to: the page itself shows that notice first.
 */
export async function findGame(
  hit: SportsEventHit,
  slice: (key: string, signal: AbortSignal) => Promise<SportsGame[]> = fetchHubSlice,
  agreed = getSportsConsentSnapshot().status === "accepted",
): Promise<FoundGame | undefined> {
  const found = gameFromHit(hit);
  if (!found) return undefined;
  const plain = { game: found, related: [found] };
  if (!agreed) return plain;
  const boards = leaguesNamed(hit.row?.idLeague ?? "", hit.league).filter((league) =>
    /^[a-z-]+\/[a-z0-9._-]+$/.test(league.path),
  );
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOOKUP_MS);
  try {
    for (const league of boards) {
      const board = await slice(`${league.key}@${usDay(found.startMs)}@day`, controller.signal);
      const game = sameGameOnBoard(found, board);
      if (!game) continue;
      if (!["combat", "motorsport", "golf"].includes(hubLeague(game.league)?.group ?? ""))
        return { game };
      return { game, related: board.filter((one) => one.context?.id === game.context?.id) };
    }
  } catch {
    /* No scoreboard in time: the published page is still the right game. */
  } finally {
    clearTimeout(timer);
  }
  return plain;
}

/** Scoreboards file a game under its day in the eastern United States. */
function usDay(ms: number): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(ms));
    return parts.replaceAll("-", "");
  } catch {
    return dayStamp(new Date(ms));
  }
}
