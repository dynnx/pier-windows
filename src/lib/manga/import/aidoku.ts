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

const of = (one: Row, id = one.mangaId) => `${idOf(one.sourceId)}\n${idOf(id)}`;

export function readAidoku(backup: Row): ImportedLibrary {
  const saved = new Map(rows(backup.library).map((one) => [of(one), one]));
  const chapters = new Map(
    rows(backup.chapters).map((one) => [`${of(one)}\n${idOf(one.id)}`, one.chapter]),
  );
  const history = grouped(rows(backup.history), of);
  const tracked = grouped(rows(backup.trackItems), of);
  const titles = rows(backup.manga).flatMap((one) => {
    const key = of(one, one.id);
    const title = words(one.title);
    const shelf = saved.get(key);
    const read = history.get(key) ?? [];
    if (!title || (!shelf && read.length === 0)) return [];
    let chapter: number | null = null;
    for (const entry of read)
      if (entry.completed)
        chapter = higher(chapter, chapterNumber(chapters.get(`${key}\n${idOf(entry.chapterId)}`)));
    const site = (id: string) =>
      wholeId(idOf(tracked.get(key)?.find((item) => item.trackerId === id)?.id));
    return [
      {
        title,
        altTitles: [],
        cover: webCover(one.cover),
        al: site("anilist"),
        mal: site("myanimelist"),
        chapter,
        readAt: read.reduce((at, entry) => Math.max(at, moment(entry.dateRead, "s")), 0),
        addedAt: moment(shelf?.dateAdded, "s"),
        categories: names("", Array.isArray(shelf?.categories) ? shelf.categories : []),
        saved: shelf !== undefined,
      },
    ];
  });
  return { app: "Aidoku", titles };
}

export const isAidoku = (value: unknown): value is Row =>
  Array.isArray(row(value).library) && Array.isArray(row(value).manga);
