import { Message } from "./protobuf";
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
  type ImportedManga,
} from "./types";

// The numbers Mihon gives the sites it tracks on; its forks and Suwayomi use the same.
const MAL = 1;
const ANILIST = 2;

/** Mihon's backup, which Komikku, TachiyomiSY, Yokai and Suwayomi write too. */
export function readMihon(bytes: Uint8Array): ImportedLibrary {
  const backup = new Message(bytes);
  // A manga points at its category by the category's place in the order, not by its id.
  const categories = new Map(
    backup.messages(2).map((one) => [one.number(2) ?? 0, words(one.text(1))]),
  );
  const titles = backup.messages(1).flatMap((one) => readTitle(one, categories) ?? []);
  if (titles.length === 0 && categories.size === 0) throw new ImportError("unknown");
  return { app: "Mihon", titles };
}

function readTitle(one: Message, categories: Map<number, string>): ImportedManga | null {
  const title = words(one.text(3));
  if (!title) return null;

  let chapter: number | null = null;
  for (const row of one.messages(16)) {
    // Newer backups say the number as text, older ones as a float. Below 0 is "not known".
    if (row.number(4)) chapter = higher(chapter, chapterNumber(row.text(15) || row.number(9) || 0));
  }
  let al: number | undefined;
  let mal: number | undefined;
  for (const row of one.messages(18)) {
    const site = row.number(1);
    if (site !== MAL && site !== ANILIST) continue;
    const id = wholeId(row.number(3) || row.number(100));
    if (site === ANILIST) al = id ?? al;
    else mal = id ?? mal;
    const read = chapterNumber(row.number(6) ?? 0);
    if (id && read) chapter = higher(chapter, read);
  }
  return {
    title,
    altTitles: names(title, one.texts(114)),
    cover: webCover(one.text(9)),
    al,
    mal,
    chapter,
    readAt: Math.max(0, ...one.messages(104).map((row) => moment(row.number(2)))),
    addedAt: moment(one.number(13)),
    categories: [...new Set(one.numbers(17).flatMap((order) => categories.get(order) || []))],
    saved: one.number(100) !== 0,
  };
}
