import type { CalendarItem } from "./calendar-core";
import type { GameCalendarRelease } from "./games/release-calendar";

// One list of everything being followed: episodes, movies, games and manga chapters.

export type ComingUpKind = "episode" | "movie" | "anime" | "game" | "chapter";

export function kindOf(item: CalendarItem): ComingUpKind {
  if (item.kind) return item.kind;
  if (item.isAnime) return "anime";
  return item.type === "movie" ? "movie" : "episode";
}

const plain = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** The same episode reads differently in each list; its show, number and day do not. */
function sameKey(item: CalendarItem): string {
  if (item.kind) return item.id;
  const number = item.name.match(/\bS(\d+)E(\d+)/i) ?? item.id.match(/:(\d+):(\d+)$/);
  const title = item.name.replace(/ S\d{2,}E\d{2,}.*$/i, "").replace(/ \(premiere\)$/, "");
  const part = number ? `${Number(number[1])}x${Number(number[2])}` : "";
  return [item.type, plain(title), part, item.releaseDate].join("|");
}

/** Joins the lists, earliest first. The first list to name something wins. */
export function mergeComingUp(lists: CalendarItem[][]): CalendarItem[] {
  const seen = new Set<string>();
  return lists
    .flat()
    .filter((item) => {
      const key = sameKey(item);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort(
      (a, b) =>
        a.releaseDate.localeCompare(b.releaseDate) ||
        (a.releaseAtMs ?? Infinity) - (b.releaseAtMs ?? Infinity) ||
        a.name.localeCompare(b.name),
    );
}

const BLANK = {
  type: "movie" as const,
  background: null,
  isAnime: false,
  overview: "",
  voteAverage: 0,
};

/** A game out on three consoles the same day is one line. */
export function gameItems(days: Map<string, GameCalendarRelease[]>): CalendarItem[] {
  return [...days].flatMap(([releaseDate, entries]) => {
    const games = new Map<string, { entry: GameCalendarRelease; platforms: Set<string> }>();
    for (const entry of entries) {
      const held = games.get(entry.game.id) ?? { entry, platforms: new Set<string>() };
      if (entry.release?.platform) held.platforms.add(entry.release.platform);
      games.set(entry.game.id, held);
    }
    return [...games.values()].map(({ entry, platforms }) => ({
      ...BLANK,
      id: `game:${entry.game.id}:${releaseDate}`,
      kind: "game" as const,
      refId: entry.game.id,
      name: entry.game.name,
      detail: [...platforms].join(", "),
      poster: entry.game.portrait ?? entry.game.capsule ?? null,
      releaseDate,
    }));
  });
}

export type WaitingChapters = {
  id: string;
  title: string;
  cover?: string;
  foundAt: number;
  numbers: number[];
};

const localDay = (at: number) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Nobody announces chapters ahead of time, so they sit on the day Pier found them. */
export function chapterItems(
  waiting: WaitingChapters[],
  label: (numbers: number[]) => string,
): CalendarItem[] {
  return waiting
    .filter((update) => update.numbers.length > 0)
    .map((update) => ({
      ...BLANK,
      id: `chapter:${update.id}`,
      kind: "chapter" as const,
      refId: update.id,
      name: update.title,
      detail: label(update.numbers),
      poster: update.cover ?? null,
      releaseDate: localDay(update.foundAt),
    }));
}
