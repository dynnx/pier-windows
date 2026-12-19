import { APPLE_EPOCH_S } from "./bplist";
import {
  chapterNumber,
  higher,
  ImportError,
  moment,
  names,
  webCover,
  words,
  type ImportedLibrary,
} from "./types";
import { grouped, idOf, json, row, type Row } from "./zip";

export const isPaperbackFile = (name: string): boolean =>
  /^__(LIBRARY_MANGA|MANGA_INFO|SOURCE_MANGA|CHAPTER|CHAPTER_PROGRESS_MARKER)_V4(-\d+)?$/.test(name);

export function readPaperback(files: Map<string, Uint8Array>): ImportedLibrary {
  // A long list goes on in files numbered -2, -3 and so on.
  const list = (name: string): Row[] =>
    [...files]
      .filter(([file]) => file.replace(/-\d+$/, "") === `__${name}_V4`)
      .flatMap(([, bytes]) => Object.values(row(json(bytes))).map(row));
  const infos = list("MANGA_INFO");
  if (infos.length === 0) throw new ImportError("unknown");

  const seconds = (value: unknown) =>
    typeof value === "number" ? moment(value + APPLE_EPOCH_S, "s") : 0;
  const shelves = new Map(list("LIBRARY_MANGA").map((one) => [idOf(one.id), one]));
  const copies = grouped(list("SOURCE_MANGA"), (one) => idOf(row(one.mangaInfo).id));
  const markers = new Map(
    list("CHAPTER_PROGRESS_MARKER").map((one) => [idOf(row(one.chapter).id), one]),
  );
  const chapters = grouped(list("CHAPTER"), (one) => idOf(row(one.sourceManga).id));

  const titles = infos.flatMap((info) => {
    const id = idOf(info.id);
    const all = Array.isArray(info.titles) ? info.titles : [];
    const title = words(all[0]);
    const mine = copies.get(id) ?? [];
    const shelf = shelves.get(id) ?? mine.map((one) => shelves.get(idOf(one.id))).find(Boolean);
    let chapter: number | null = null;
    let readAt = seconds(shelf?.lastRead);
    for (const copy of mine)
      for (const one of chapters.get(idOf(copy.id)) ?? []) {
        const marker = markers.get(idOf(one.id));
        if (!marker) continue;
        readAt = Math.max(readAt, seconds(marker.time));
        if (marker.completed) chapter = higher(chapter, chapterNumber(one.chapNum));
      }
    if (!title || (!shelf && !readAt && chapter === null)) return [];
    const tabs = Array.isArray(shelf?.libraryTabs) ? shelf.libraryTabs : [];
    return [
      {
        title,
        altTitles: names(title, all),
        cover: webCover(info.image),
        chapter,
        readAt,
        addedAt: seconds(shelf?.dateBookmarked),
        categories: names(
          "",
          tabs.map((tab) => row(tab).name),
        ),
        saved: shelf !== undefined,
      },
    ];
  });
  return { app: "Paperback", titles };
}
