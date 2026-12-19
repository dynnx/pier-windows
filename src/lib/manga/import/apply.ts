import type { MangaFavEntry } from "@/lib/manga-favorites";
import type { MangaProgressEntry } from "@/lib/manga-progress";
import { mangaTitleKey } from "@/lib/manga/title";
import { titleKeys, removalKeys, type MangaShelf } from "@/lib/tv-link/manga";
import type { Matched } from "./match";
import { higher, type ImportedManga } from "./types";

export type ImportOutcome = {
  /** Newly in the library. */
  added: number;
  /** In the library before. */
  already: number;
  /** Titles whose reading place came along. */
  places: number;
};

/**
 * Puts matched titles into the library. What is there already stays, and a place only ever
 * moves forward. AniList, MyAnimeList and servers are told nothing.
 */
export function applyLibrary(
  shelf: MangaShelf,
  matched: Matched[],
  now = Date.now(),
): ImportOutcome {
  const removals = shelf.removals();
  const follows = shelf.follows();
  const followed = new Set(follows.flatMap((entry) => removalKeys(shelf, "f", entry.id)));
  const titles = new Set(
    follows.filter((entry) => !removalKeys(shelf, "f", entry.id).some((k) => k.startsWith("f|a:")))
      .map((entry) => mangaTitleKey(entry.title))
      .filter(Boolean),
  );
  const held = new Map<string, MangaProgressEntry[]>();
  for (const entry of shelf.reading())
    for (const name of removalKeys(shelf, "r", entry.id))
      held.set(name, [...(held.get(name) ?? []), entry]);

  const add: MangaFavEntry[] = [];
  const places: MangaProgressEntry[] = [];
  let already = 0;
  for (const { from, to } of joined(matched)) {
    const id = `al::${to.id}`;
    const cover = to.cover ?? from.cover;
    if (from.saved) {
      const [name] = titleKeys("f", null, to.id);
      const known = [to.title, from.title].some((title) => titles.has(mangaTitleKey(title)));
      if (followed.has(name) || known) already += 1;
      else
        add.push({
          id,
          title: to.title,
          cover,
          // Taken off once and now brought back: that is the newer wish.
          addedAt: name in removals ? now : from.addedAt || now,
        });
    }
    if (from.chapter === null) continue;
    const [name] = titleKeys("r", null, to.id);
    const here = held.get(name) ?? [];
    const reached = here.some((entry) => Number(entry.chapterNumber ?? -1) >= from.chapter!);
    if (reached || here.some((entry) => entry.titleStatus === "completed")) continue;
    places.push({
      id: here[0]?.id ?? id,
      title: to.title,
      cover: here[0]?.cover ?? cover,
      sourceId: here[0]?.sourceId,
      chapterId: "",
      chapterNumber: String(from.chapter),
      chapterLabel: `Chapter ${from.chapter}`,
      page: 0,
      totalPages: 0,
      updatedAt: here.length > 0 || name in removals ? now : from.readAt || from.addedAt || now,
      completed: true,
    });
  }
  if (add.length > 0) shelf.addFollows(add);
  if (places.length > 0) shelf.saveReading(places);
  return { added: add.length, already, places: places.length };
}

/** The same title saved from two sources is one title here. */
function joined(matched: Matched[]): Matched[] {
  const out = new Map<number, Matched>();
  for (const one of matched) {
    const other = out.get(one.to.id);
    out.set(one.to.id, other ? { to: one.to, from: join(other.from, one.from) } : one);
  }
  return [...out.values()];
}

function join(a: ImportedManga, b: ImportedManga): ImportedManga {
  return {
    ...a,
    chapter: higher(a.chapter, b.chapter),
    readAt: Math.max(a.readAt, b.readAt),
    addedAt: a.addedAt && b.addedAt ? Math.min(a.addedAt, b.addedAt) : a.addedAt || b.addedAt,
    saved: a.saved || b.saved,
  };
}
