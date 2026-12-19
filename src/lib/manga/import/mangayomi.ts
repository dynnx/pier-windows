import {
  chapterNumber,
  higher,
  moment,
  names,
  webCover,
  wholeId,
  words,
  type ImportedLibrary,
} from "./types";
import { grouped, idOf, row, rows, type Row } from "./zip";

export const isMangayomi = (value: unknown): value is Row =>
  Array.isArray(row(value).manga) && "chapters" in row(value) && !("library" in row(value));

/** "Vol. 2 Chapter 10.5: The end" is 10.5; a name that says no chapter uses its last number. */
export function numberInName(name: string): number | null {
  const told = /(?:chapter|chap|ch|episode|ep|#)[\s.:_-]*(\d+(?:\.\d+)?)/i.exec(name);
  if (told) return chapterNumber(told[1]);
  const plain = name.replace(/\b(?:vol(?:ume)?|season|s)[\s.]*\d+(?:\.\d+)?/gi, " ");
  return chapterNumber(/\d+(?:\.\d+)?/.exec(plain)?.[0]);
}

export function readMangayomi(backup: Row): ImportedLibrary {
  const shelves = new Map(rows(backup.categories).map((one) => [idOf(one.id), one.name]));
  const chapters = grouped(rows(backup.chapters), (one) => idOf(one.mangaId));
  const history = grouped(rows(backup.history), (one) => idOf(one.mangaId));
  const tracks = grouped(rows(backup.tracks), (one) => idOf(one.mangaId));
  const titles = rows(backup.manga).flatMap((one) => {
    const id = idOf(one.id);
    const title = words(one.name);
    // Anime and novels are in the same list.
    if (!title || Number(one.itemType ?? 0) !== 0 || one.isManga === false) return [];
    let chapter: number | null = null;
    for (const entry of chapters.get(id) ?? [])
      if (entry.isRead) chapter = higher(chapter, numberInName(words(entry.name)));
    const readAt = (history.get(id) ?? []).reduce(
      (at, entry) => Math.max(at, moment(entry.date)),
      moment(one.lastRead),
    );
    const site = (number: number) =>
      wholeId(tracks.get(id)?.find((item) => Number(item.syncId) === number)?.mediaId);
    if (!one.favorite && chapter === null && !readAt) return [];
    const inside = Array.isArray(one.categories)
      ? one.categories
      : (idOf(one.categories).match(/\d+/g) ?? []);
    return [
      {
        title,
        altTitles: [],
        cover: webCover(one.imageUrl),
        al: site(2),
        mal: site(1),
        chapter,
        readAt,
        addedAt: moment(one.dateAdded),
        categories: names(
          "",
          inside.map((shelf) => shelves.get(idOf(shelf))),
        ),
        saved: one.favorite === true,
      },
    ];
  });
  return { app: "Mangayomi", titles };
}
