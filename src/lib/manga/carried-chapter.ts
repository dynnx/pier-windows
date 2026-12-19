import type { MangaProgressEntry } from "@/lib/manga-progress";
import { chapterIdForms, chapterNumberKey, chapterSourceIdFromId } from "./chapter-identity";
import type { MangaChapter } from "./model";
import { readableChapters } from "./source-match";

/** A chapter another device asked for. Its title page opens it once a source has shown it. */
export type CarriedChapter = {
  mangaId: string;
  place: MangaProgressEntry;
  /** Every source has answered and none of them has it. */
  onMissing?: () => void;
};

/** After that the person has gone on to something else. */
const WAITS_MS = 45_000;

let pending: (CarriedChapter & { until: number }) | null = null;
const listeners = new Set<(mangaId: string) => void>();

export function carryChapter(chapter: CarriedChapter, now = Date.now()): void {
  pending = { ...chapter, until: now + WAITS_MS };
  listeners.forEach((fn) => fn(chapter.mangaId));
}

export function carriedChapter(mangaId: string, now = Date.now()): CarriedChapter | null {
  if (pending && pending.until < now) pending = null;
  return pending?.mangaId === mangaId ? pending : null;
}

export function dropCarriedChapter(): void {
  pending = null;
}

/** Hears the title of every chapter that is sent, so a page that is open already can open it. */
export function subscribeCarriedChapter(fn: (mangaId: string) => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export type CarriedStart = {
  chapters: MangaChapter[];
  index: number;
  /** The very copy it was read in, so the page is the same page. */
  same: boolean;
  /** It was finished there: this is the one after it. */
  next: boolean;
};

/**
 * Where to open the chapter: in the copy it was read in, else by its number in the source the
 * title page is on, else in any other source that has it.
 */
export function carriedStart(
  place: Pick<MangaProgressEntry, "id" | "chapterId" | "chapterNumber" | "completed">,
  shown: MangaChapter[],
  all: MangaChapter[],
): CarriedStart | null {
  const ids = place.chapterId ? chapterIdForms(place.id, place.chapterId) : [];
  const own = all.find((c) => ids.includes(c.id));
  const number = chapterNumberKey(place.chapterNumber);
  const numbered = (chapters: MangaChapter[]) =>
    number == null ? -1 : chapters.findIndex((c) => chapterNumberKey(c.chapter) === number);
  const starting = (chapters: MangaChapter[], index: number, same: boolean): CarriedStart => {
    const next = place.completed === true && index + 1 < chapters.length;
    return { chapters, index: next ? index + 1 : index, same, next };
  };
  const copyOf = (chapter: MangaChapter) => {
    const source = chapterSourceIdFromId(chapter.id);
    return all.filter(
      (c) => c.language === chapter.language && chapterSourceIdFromId(c.id) === source,
    );
  };
  if (own) {
    const here = shown.findIndex((c) => c.id === own.id);
    if (here >= 0) return starting(shown, here, true);
    // Of two groups' copies of a chapter the list keeps one; the one asked for stays in.
    const list = readableChapters(copyOf(own), own.language);
    const at = list.findIndex(
      (c) =>
        c.id === own.id ||
        (own.chapter != null && chapterNumberKey(c.chapter) === chapterNumberKey(own.chapter)),
    );
    if (at >= 0)
      return starting(
        list.map((c, i) => (i === at ? own : c)),
        at,
        true,
      );
  }
  const at = numbered(shown);
  if (at >= 0) return starting(shown, at, false);
  const languages = new Set(shown.map((c) => c.language));
  const elsewhere = all.filter(
    (c) =>
      number != null &&
      chapterNumberKey(c.chapter) === number &&
      (languages.size === 0 || languages.has(c.language)),
  )[0];
  if (!elsewhere) return null;
  const list = readableChapters(copyOf(elsewhere), elsewhere.language);
  const there = numbered(list);
  return there >= 0 ? starting(list, there, false) : null;
}
