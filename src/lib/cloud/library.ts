import {
  dropGone,
  goneSince,
  readLinkManga,
  takeFollows,
  takeReading,
  tellFollows,
  tellReading,
  titleKeys,
  trimRemovals,
  type LinkManga,
  type MangaList,
  type MangaShelf,
} from "@/lib/tv-link/manga";
import { removalName } from "@/lib/tv-link/manga-ids";
import { readItems, type Json, type SyncItems } from "@/lib/tv-link/sync";
import { momentsOf, type CloudFile } from "./document";

/** A library brought from another app can be far longer than any list of choices. */
export const LIBRARY_MAX = 6000;

const LISTS = ["f", "r"] as const;
/** The shared key families: what is followed ("f|") and read ("r|"), as in CloudLibrary.swift. */
const FAMILY: Record<MangaList, string> = { f: "f|", r: "r|" };

/**
 * Adds up the followed manga and reading places kept on GitHub with the ones here, and
 * returns what the files are missing. Items go by the names removals are remembered under.
 */
export function mergeLibrary(
  shelf: MangaShelf,
  files: Record<MangaList, CloudFile>,
  now: number,
): Record<MangaList, SyncItems> {
  let removals = { ...shelf.removals() };
  const live: Record<MangaList, Array<{ key: string; manga: LinkManga }>> = { f: [], r: [] };
  for (const list of LISTS)
    for (const [key, item] of Object.entries(readItems(files[list].items, now, LIBRARY_MAX))) {
      if (!key.startsWith(FAMILY[list])) continue;
      if (item.v === null) {
        const name = removalName(key);
        removals[name] = Math.max(removals[name] ?? 0, item.at);
        continue;
      }
      const manga = readLinkManga({ ...(item.v as object), at: item.at });
      if (manga && titleKeys(list, manga.id, manga.al).includes(removalName(key)))
        live[list].push({ key, manga });
    }
  removals = trimRemovals(removals, now);

  dropGone(shelf, removals);
  takeReading(shelf, live.r.map((row) => row.manga), removals, now);
  takeFollows(shelf, live.f.map((row) => row.manga), removals, now);
  shelf.saveRemovals(removals);

  const news: Record<MangaList, SyncItems> = { f: {}, r: {} };
  for (const list of LISTS) {
    for (const { key, manga } of live[list]) {
      const names = titleKeys(list, manga.id, manga.al);
      if (!goneSince(removals, names, manga.at)) continue;
      news[list][key] = { at: Math.max(...names.map((name) => removals[name] ?? 0)), v: null };
    }
    const known = momentsOf(files[list]);
    for (const { at, ...rest } of list === "f" ? tellFollows(shelf) : tellReading(shelf)) {
      const key = titleKeys(list, rest.id ?? null, rest.al ?? null).at(-1);
      const when = Math.min(at, now);
      if (key && !(key in known && known[key] >= when))
        news[list][key] = { at: when, v: rest as Json };
    }
  }
  return news;
}
