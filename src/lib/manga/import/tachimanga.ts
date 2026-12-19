import { openSqlite } from "./sqlite";
import {
  chapterNumber,
  higher,
  ImportError,
  moment,
  names,
  webCover,
  wholeId,
  words,
  type ImportedLibrary,
} from "./types";
import { grouped, idOf, isZip, unzip } from "./zip";

/** A zip in a zip, with Suwayomi's database in it. Its times are in seconds. */
export function readTachimanga(contents: Uint8Array): ImportedLibrary {
  if (!isZip(contents)) throw new ImportError("damaged");
  const file = unzip(contents, (name) => name === "tachimanga.db").get("tachimanga.db");
  if (!file) throw new ImportError("unknown");
  const table = openSqlite(file);

  const shelfNames = new Map(table("Category").map((one) => [idOf(one.id), one.name]));
  const shelves = grouped(table("CategoryManga"), (one) => idOf(one.manga));
  const chapters = grouped(table("Chapter"), (one) => idOf(one.manga));
  const tracks = grouped(table("TrackRecord"), (one) => idOf(one.manga_id ?? one.manga));
  const titles = table("Manga").flatMap((one) => {
    const id = idOf(one.id);
    const title = words(one.title);
    let chapter: number | null = null;
    let readAt = 0;
    for (const entry of chapters.get(id) ?? []) {
      readAt = Math.max(readAt, moment(entry.last_read_at, "s"));
      if (isOn(entry.read)) chapter = higher(chapter, chapterNumber(entry.chapter_number));
    }
    const saved = isOn(one.in_library);
    if (!title || (!saved && chapter === null && !readAt)) return [];
    const site = (number: number) =>
      wholeId(tracks.get(id)?.find((item) => Number(item.sync_id) === number)?.remote_id);
    return [
      {
        title,
        altTitles: [],
        cover: webCover(one.thumbnail_url),
        al: site(2),
        mal: site(1),
        chapter,
        readAt,
        addedAt: moment(one.in_library_at, "s"),
        categories: names(
          "",
          (shelves.get(id) ?? []).map((shelf) => shelfNames.get(idOf(shelf.category))),
        ),
        saved,
      },
    ];
  });
  return { app: "Tachimanga", titles };
}

const isOn = (value: unknown): boolean => value === 1 || String(value).toLowerCase() === "true";
