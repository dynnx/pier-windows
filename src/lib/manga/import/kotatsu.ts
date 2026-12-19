import {
  chapterNumber,
  higher,
  moment,
  names,
  webCover,
  wholeId,
  words,
  type ImportedLibrary,
  type ImportedManga,
} from "./types";
import { idOf, json, row, rows, type Row } from "./zip";

export const KOTATSU_FILES = ["favourites", "history", "categories", "scrobbling"];
const ANILIST = 2;
const MAL = 3;

export function readKotatsu(files: Map<string, Uint8Array>): ImportedLibrary {
  const list = (name: string) => rows(json(files.get(name)));
  const shelves = new Map(
    list("categories").map((one) => [idOf(one.category_id), words(one.title)]),
  );
  const titles = new Map<string, ImportedManga>();
  const meet = (one: Row): ImportedManga | null => {
    const manga = row(one.manga);
    const id = idOf(one.manga_id) || idOf(manga.id);
    const held = titles.get(id);
    if (held) return held;
    const title = words(manga.title);
    if (!id || !title) return null;
    const made: ImportedManga = {
      title,
      altTitles: names(title, [manga.alt_title]),
      cover: webCover(manga.large_cover_url) ?? webCover(manga.cover_url),
      chapter: null,
      readAt: 0,
      addedAt: 0,
      categories: [],
      saved: false,
    };
    titles.set(id, made);
    return made;
  };
  // A title is in the list once for every category it is in.
  for (const one of list("favourites")) {
    const manga = meet(one);
    if (!manga) continue;
    manga.saved = true;
    const at = moment(one.created_at);
    manga.addedAt = manga.addedAt && at ? Math.min(manga.addedAt, at) : manga.addedAt || at;
    const shelf = shelves.get(idOf(one.category_id));
    if (shelf && !manga.categories.includes(shelf)) manga.categories.push(shelf);
  }
  for (const one of list("history")) {
    const manga = meet(one);
    if (!manga) continue;
    manga.readAt = Math.max(manga.readAt, moment(one.updated_at));
    // Kotatsu keeps how far along the list of chapters someone was, not the chapter's number.
    const part = Number(one.percent);
    const count = Number(one.chapters);
    if (part > 0 && part <= 1 && count > 0)
      manga.chapter = chapterNumber(Math.floor(part * count + 1e-4)) || null;
  }
  for (const one of list("scrobbling")) {
    const manga = titles.get(idOf(one.manga_id));
    if (!manga) continue;
    const id = wholeId(one.target_id);
    if (Number(one.scrobbler) === ANILIST) manga.al = id ?? manga.al;
    if (Number(one.scrobbler) === MAL) manga.mal = id ?? manga.mal;
    manga.chapter = higher(manga.chapter, chapterNumber(one.chapter) || null);
  }
  return { app: "Kotatsu", titles: [...titles.values()] };
}
