/** One title out of another app's backup, told the same way whichever app made it. */
export type ImportedManga = {
  title: string;
  altTitles: string[];
  cover?: string;
  /** AniList's and MyAnimeList's ids, when the other app was tracking the title there. */
  al?: number;
  mal?: number;
  /** The highest chapter read, or null when none was or the app doesn't say. */
  chapter: number | null;
  /** In milliseconds, 0 when unknown. */
  readAt: number;
  addedAt: number;
  categories: string[];
  /** False for a title that was only read, never saved. */
  saved: boolean;
};

export type ImportedLibrary = { app: string; titles: ImportedManga[] };

export type ImportProblem = "unknown" | "damaged" | "locked" | "too-big";

export class ImportError extends Error {
  readonly problem: ImportProblem;
  constructor(problem: ImportProblem) {
    super(problem);
    this.name = "ImportError";
    this.problem = problem;
  }
}

/** What a backup may unpack to, so that a broken or hostile one can't fill the memory. */
export const MAX_UNPACKED = 400 * 1024 * 1024;

const EARLIEST = Date.UTC(1990, 0, 1);

/** A moment in milliseconds, from a number in the unit given; 0 when it can't be one. */
export function moment(value: unknown, unit: "ms" | "s" = "ms", now = Date.now()): number {
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n)) return 0;
  const ms = Math.round(unit === "s" ? n * 1000 : n);
  return ms < EARLIEST ? 0 : Math.min(ms, now);
}

export function wholeId(value: unknown): number | undefined {
  const n = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= 100_000_000
    ? n
    : undefined;
}

export function chapterNumber(value: unknown): number | null {
  const n = typeof value === "string" && value.trim() ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n >= 100_000) return null;
  // Numbers kept as floats come back as 10.100000381469727.
  return Math.round(n * 1000) / 1000;
}

export function higher(a: number | null, b: number | null): number | null {
  return a === null ? b : b === null ? a : Math.max(a, b);
}

/** Text that can be shown; nothing for what isn't text. */
export function words(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 300) : "";
}

export function names(title: string, others: unknown[]): string[] {
  return [...new Set(others.map(words))].filter((name) => name && name !== title).slice(0, 30);
}

export function webCover(value: unknown): string | undefined {
  const text = words(value);
  return /^https:\/\/[^/@\s]+(\/|$)/.test(text) ? text : undefined;
}
