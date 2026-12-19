import type { MangaFavEntry } from "@/lib/manga-favorites";
import type { MangaProgressEntry } from "@/lib/manga-progress";
import type { MangaListing } from "@/lib/manga/directory";
import { removalName, toLocalChapter, toLocalId, toSharedChapter, toSharedId } from "./manga-ids";
import { cleanNumber, cleanText } from "./types";

export { toLocalId, toSharedId };

// Follows and reading places kept the same on an iPhone and this television. Both
// sides keep when a title was read, saved or taken off, and whatever happened last
// wins, so it doesn't matter how often or in which order they talk.

const READING_LIMIT = 400;
const FOLLOW_LIMIT = 1500;
/** How much is taken at once; phone_link.rs lets 512 KB in. */
const BODY_TAKEN = 450_000;
/** The same in a browser: Pier Server's src/remote.js stops this message at 128 KB. */
export const BODY_TAKEN_BY_SERVER = 120_000;
/** Both lists together: an answer, and what an iPhone may send, has to stay under 512 KB. */
const LISTS_MAX_BYTES = 400 * 1024;
const REMOVALS_KEPT_MS = 90 * 86_400_000;
const REMOVALS_KEPT = 2000;
// Half a second either way is the same moment, rounded.
const SAME_MOMENT_MS = 500;
/** Where a title is kept that no source here has been matched to yet. */
const UNSOURCED = "al::";

export type MangaList = "f" | "r";
export type Removals = Record<string, number>;

export type LinkManga = {
  /** The id both apps know the title by, when it comes from an extension. */
  id: string | null;
  al: number | null;
  mal: number | null;
  title: string;
  cover: string | null;
  at: number;
  reading: {
    /** The chapter's id here, for where its source is installed. */
    chapterId: string | null;
    chapter: string | null;
    label: string;
    /** 0-based. */
    page: number;
    pages: number;
    done: boolean;
  } | null;
};

export type MangaShelf = {
  reading: () => MangaProgressEntry[];
  saveReading: (entries: MangaProgressEntry[]) => void;
  dropReading: (ids: string[]) => void;
  follows: () => MangaFavEntry[];
  addFollows: (entries: MangaFavEntry[]) => void;
  dropFollows: (entries: MangaFavEntry[]) => void;
  removals: () => Removals;
  saveRemovals: (next: Removals) => void;
  listing: (id: string) => MangaListing | null;
  link: (id: string, listing: MangaListing) => void;
  /** Ids of the sources installed here. */
  sources: () => Set<string>;
  /** Every extension installed here, by the names the iPhone lists them under. */
  extensions?: () => string[];
};

function whole(value: unknown, min: number, max: number): number | null {
  const n = cleanNumber(value);
  return n !== null && n >= min && n <= max ? Math.trunc(n) : null;
}

function webCover(value: unknown): string | null {
  const text = cleanText(value, 600);
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function readLinkManga(raw: unknown): LinkManga | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const title = cleanText(r.title, 200);
  if (!title) return null;
  const shared = cleanText(r.id, 400);
  const local = shared && toLocalId(shared);
  const id = local ? toSharedId(local) : null;
  const al = whole(r.al, 1, 100_000_000);
  if (!id && !al) return null;
  const number = cleanText(r.chapter, 12);
  const chapter = number && Number(number) >= 0 && Number(number) < 100_000 ? number : null;
  const label = cleanText(r.label, 160) ?? (chapter ? `Chapter ${chapter}` : null);
  const sent = cleanText(r.chapterId, 800);
  const pages = whole(r.pages, 0, 5_000) ?? 0;
  const page = whole(r.page, 0, 5_000) ?? 0;
  return {
    id,
    al,
    mal: whole(r.mal, 1, 100_000_000),
    title,
    cover: webCover(r.cover),
    at: Math.max(0, cleanNumber(r.at) ?? 0),
    reading: label
      ? {
          chapterId: sent && toLocalChapter(sent),
          chapter,
          label,
          page: pages > 0 ? Math.min(page, pages - 1) : page,
          pages,
          done: r.done === true,
        }
      : null,
  };
}

function anilistId(shelf: MangaShelf, id: string): number | null {
  const linked = shelf.listing(id)?.id;
  if (linked && linked > 0) return linked;
  const bare = id.startsWith(UNSOURCED) ? Number(id.slice(UNSOURCED.length)) : 0;
  return bare > 0 ? bare : null;
}

/** The AniList name comes last: it is the same in every app. */
export function titleKeys(list: MangaList, shared: string | null, al: number | null): string[] {
  return [shared, al ? `a:${al}` : null].flatMap((name) => (name ? [`${list}|${name}`] : []));
}

/** The names a title's removal is remembered under. */
export function removalKeys(shelf: MangaShelf, list: MangaList, id: string): string[] {
  return titleKeys(list, toSharedId(id), anilistId(shelf, id));
}

export function trimRemovals(removals: Removals, now: number): Removals {
  return Object.fromEntries(
    Object.entries(removals)
      .filter(([, at]) => at > now - REMOVALS_KEPT_MS)
      .sort((a, b) => b[1] - a[1])
      .slice(0, REMOVALS_KEPT),
  );
}

/** Where the title lives here: in its own source, else wherever its page finds it. */
function place(shelf: MangaShelf, item: LinkManga): { id: string; sourceId?: string } | null {
  const local = item.id ? toLocalId(item.id) : null;
  const source = local?.slice(0, local.indexOf("::"));
  if (local && source && shelf.sources().has(source)) return { id: local, sourceId: source };
  return item.al ? { id: `${UNSOURCED}${item.al}` } : null;
}

export function listingOf(item: LinkManga, id: string): MangaListing {
  return {
    key: item.al ? `a:${item.al}` : `s:${id}`,
    id: item.al ?? 0,
    malId: item.mal ?? undefined,
    title: item.title,
    altTitles: [],
    cover: item.cover ?? undefined,
    genres: [],
  };
}

function adopt(
  shelf: MangaShelf,
  item: LinkManga,
  home: { id: string; sourceId?: string },
): MangaListing {
  const held = shelf.listing(home.id);
  const listing = listingOf(item, home.id);
  if (held?.key === listing.key) return held;
  // An "al::" id says by itself which title it is.
  if (item.al && home.sourceId) shelf.link(home.id, listing);
  return listing;
}

function entryOf(item: LinkManga, home: { id: string; sourceId?: string }, at: number) {
  const reading = item.reading!;
  const page = reading.done
    ? reading.pages
    : Math.min(reading.page + 1, Math.max(1, reading.pages || reading.page + 1));
  // Every source names its chapters itself, so in another one only the number counts. One that
  // was finished goes by its number too, if it has one: everything up to it is then read.
  const own =
    (!reading.done || !reading.chapter) && home.sourceId && reading.chapterId?.startsWith(`${home.sourceId}::`)
      ? reading.chapterId
      : "";
  return {
    id: home.id,
    title: item.title,
    cover: item.cover ?? undefined,
    sourceId: home.sourceId,
    chapterId: own,
    chapterNumber: reading.chapter,
    chapterLabel: reading.label,
    page,
    totalPages: reading.pages,
    updatedAt: at,
    completed: reading.done,
  } satisfies MangaProgressEntry;
}

export const goneSince = (removals: Removals, names: string[], at: number): boolean =>
  names.some((name) => name in removals && removals[name] >= Math.round(at));

/** Every name a list's titles are known by, with the title. */
function byName<T extends { id: string }>(
  shelf: MangaShelf,
  list: MangaList,
  entries: T[],
): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const entry of entries)
    for (const name of removalKeys(shelf, list, entry.id))
      out.set(name, [...(out.get(name) ?? []), entry]);
  return out;
}

/** Takes off what was taken off elsewhere since it was read or followed here. */
export function dropGone(shelf: MangaShelf, removals: Removals): void {
  const reading = shelf
    .reading()
    .filter((entry) => goneSince(removals, removalKeys(shelf, "r", entry.id), entry.updatedAt));
  if (reading.length > 0) shelf.dropReading(reading.map((entry) => entry.id));
  const follows = shelf
    .follows()
    .filter((entry) => goneSince(removals, removalKeys(shelf, "f", entry.id), entry.addedAt));
  if (follows.length > 0) shelf.dropFollows(follows);
}

export function takeReading(
  shelf: MangaShelf,
  items: LinkManga[],
  removals: Removals,
  now: number,
): void {
  const held = byName(shelf, "r", shelf.reading());
  const taken = new Map<string, MangaProgressEntry>();
  for (const item of items) {
    if (!item.reading) continue;
    const at = Math.min(item.at, now);
    const names = titleKeys("r", item.id, item.al);
    if (goneSince(removals, names, at)) continue;
    const here = names.flatMap((name) => held.get(name) ?? []);
    if (here.some((entry) => entry.updatedAt + SAME_MOMENT_MS >= at)) continue;
    const home = place(shelf, item);
    if (!home) continue;
    adopt(shelf, item, home);
    const entry = entryOf(item, home, at);
    entry.cover ??= here[0]?.cover;
    taken.set(entry.id, entry);
    for (const name of names) held.set(name, [entry]);
  }
  if (taken.size > 0) shelf.saveReading([...taken.values()]);
}

export function takeFollows(
  shelf: MangaShelf,
  items: LinkManga[],
  removals: Removals,
  now: number,
): void {
  const held = new Set(byName(shelf, "f", shelf.follows()).keys());
  const taken = new Map<string, MangaFavEntry>();
  for (const item of items) {
    const at = Math.min(item.at, now);
    const names = titleKeys("f", item.id, item.al);
    if (goneSince(removals, names, at) || names.some((name) => held.has(name))) continue;
    const home = place(shelf, item);
    if (!home) continue;
    adopt(shelf, item, home);
    taken.set(home.id, {
      ...home,
      title: item.title,
      cover: item.cover ?? undefined,
      // Kept as it was, or a title added long ago would look newer than its removal.
      addedAt: at || now,
    });
    for (const name of names) held.add(name);
  }
  if (taken.size > 0) shelf.addFollows([...taken.values()]);
}

export type ToldManga = {
  title: string;
  at: number;
  id?: string;
  al?: number;
  mal?: number;
  cover?: string;
  chapterId?: string;
  chapter?: string;
  label?: string;
  page?: number;
  pages?: number;
  done?: boolean;
};

function describe(
  shelf: MangaShelf,
  id: string,
  title: string,
  cover: string | undefined,
  at: number,
): ToldManga | null {
  const shared = toSharedId(id);
  const al = anilistId(shelf, id);
  if (!shared && !al) return null;
  const mal = shelf.listing(id)?.malId;
  // Covers of a server of the viewer's own can carry its password.
  const open = shared !== null || id.startsWith(UNSOURCED);
  return {
    title,
    at: Math.round(at),
    ...(shared ? { id: shared } : null),
    ...(al ? { al } : null),
    ...(mal ? { mal } : null),
    ...(open && cover?.startsWith("https://") ? { cover } : null),
  };
}

/** One title read in two sources is one series: its newest place is the one to tell. */
export function tellReading(shelf: MangaShelf): ToldManga[] {
  const told = new Set<string>();
  return [...shelf.reading()]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .flatMap((entry) => {
      const item = describe(shelf, entry.id, entry.title, entry.cover, entry.updatedAt);
      const name = item && (item.al ? `a:${item.al}` : item.id!);
      if (!item || !name || told.has(name)) return [];
      told.add(name);
      const chapterId = toSharedChapter(entry.id, entry.chapterId);
      return [
        {
          ...item,
          ...(chapterId ? { chapterId } : null),
          ...(entry.chapterNumber != null ? { chapter: entry.chapterNumber } : null),
          label: entry.chapterLabel,
          page: Math.max(0, entry.page - 1),
          pages: entry.totalPages,
          done: entry.completed === true,
        },
      ];
    });
}

export function tellFollows(shelf: MangaShelf): ToldManga[] {
  return shelf
    .follows()
    .flatMap(
      (entry) =>
        describe(
          shelf,
          entry.id,
          entry.title,
          entry.cover ?? shelf.listing(entry.id)?.cover,
          entry.addedAt,
        ) ?? [],
    );
}

/** As many as fit. What is left out stays where it is, since only a removal takes off. */
function fitting(items: ToldManga[], limit: number, room: { bytes: number }): ToldManga[] {
  const encoder = new TextEncoder();
  const out: ToldManga[] = [];
  for (const item of items.slice(0, limit)) {
    room.bytes -= encoder.encode(JSON.stringify(item)).length + 1;
    if (room.bytes < 0) break;
    out.push(item);
  }
  return out;
}

/** Takes in what the iPhone has and answers with the result. */
export function syncManga(
  body: Record<string, unknown>,
  shelf: MangaShelf,
  now = Date.now(),
  takes = BODY_TAKEN,
): Record<string, unknown> {
  let removals: Removals = {};
  for (const [key, at] of Object.entries(shelf.removals()))
    removals[removalName(key)] = Math.max(removals[removalName(key)] ?? 0, at);
  const sent = body.removed && typeof body.removed === "object" ? body.removed : {};
  for (const [name, raw] of Object.entries(sent).slice(0, REMOVALS_KEPT + 100)) {
    const at = cleanNumber(raw);
    if (at === null || name.length > 300 || !/^[fr]\|/.test(name)) continue;
    const key = removalName(name);
    removals[key] = Math.max(removals[key] ?? 0, Math.min(at, now));
  }
  removals = trimRemovals(removals, now);
  dropGone(shelf, removals);
  const list = (raw: unknown, limit: number) =>
    (Array.isArray(raw) ? raw.slice(0, limit) : []).flatMap((one) => readLinkManga(one) ?? []);
  takeReading(shelf, list(body.reading, READING_LIMIT), removals, now);
  takeFollows(shelf, list(body.follows, FOLLOW_LIMIT), removals, now);
  shelf.saveRemovals(removals);

  const room = { bytes: LISTS_MAX_BYTES };
  return {
    reading: fitting(tellReading(shelf), READING_LIMIT, room),
    follows: fitting(tellFollows(shelf), FOLLOW_LIMIT, room),
    removed: removals,
    extensions:
      shelf.extensions?.() ??
      [...shelf.sources()].flatMap((id) => (id.startsWith("sx-") ? [id.slice(3)] : [])),
    // An iPhone that isn't told sends 60 KB at most.
    takes,
  };
}

/** Puts the chapter the iPhone asked for first in line, and says which page to open. */
export function placeManga(
  body: Record<string, unknown>,
  shelf: MangaShelf,
  now = Date.now(),
): MangaListing | null {
  const item = readLinkManga(body);
  const home = item && place(shelf, item);
  if (!item || !home) return null;
  const listing = adopt(shelf, item, home);
  if (item.reading) shelf.saveReading([entryOf(item, home, now)]);
  return listing;
}

/** So many gone at once is a store that could not be read, not someone tidying up. */
const TOO_MANY_AT_ONCE = 25;

/**
 * What changed on this television between two looks at a list: a title taken off is
 * remembered, so the iPhone's copy doesn't bring it back, and one put back is not.
 */
export function noteChanges(
  before: string[][],
  after: string[][],
  removals: Removals,
  now: number,
): Removals | null {
  const held = new Set(after.flat());
  const had = new Set(before.flat());
  const next = { ...removals };
  let changed = false;
  const missing = before.filter(
    (names) => names.length > 0 && !names.some((name) => held.has(name)),
  );
  for (const names of missing.length > TOO_MANY_AT_ONCE ? [] : missing) {
    for (const name of names) next[name] = now;
    changed = true;
  }
  for (const name of held) {
    if (had.has(name) || !(name in next)) continue;
    delete next[name];
    changed = true;
  }
  return changed ? trimRemovals(next, now) : null;
}
