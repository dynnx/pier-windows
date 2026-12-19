import { setItemWithRecovery } from "@/lib/storage-recovery";
import type { MangaProgressEntry } from "@/lib/manga-progress";
import type { MangaListing } from "./directory";
import { mangaTitleKey } from "./title";

// Which catalogue entry a source's copy of a title belongs to. One title read in
// two sources is one series: its newest reading place wins, wherever it was.
const KEY = "harbor.manga.listings.v1";
const CAP = 400;

type Links = Record<string, MangaListing>;

// Asked for once per title of a library, so the text is only taken apart when it changed.
let known: { text: string | null; links: Links } = { text: null, links: {} };

function read(): Links {
  const text = localStorage.getItem(KEY);
  if (text === known.text) return known.links;
  let links: Links = {};
  try {
    const raw: unknown = JSON.parse(text || "{}");
    if (raw && typeof raw === "object" && !Array.isArray(raw)) links = raw as Links;
  } catch {
    /* starts over */
  }
  known = { text, links };
  return links;
}

/** "al::123" says which title it is by itself; a whole library of those needs no links. */
const cataloguedKey = (id: string): string | null => /^al::(\d+)$/.exec(id)?.[1] ?? null;

export function linkListing(mangaId: string, listing: MangaListing): void {
  const links = read();
  if (links[mangaId]?.key === listing.key) return;
  // Synopses are long and come back with the listing; the card needs none.
  const { synopsis: _synopsis, ...card } = listing;
  const entries = Object.entries(links).filter(([id]) => id !== mangaId);
  entries.push([mangaId, { ...card, altTitles: card.altTitles.slice(0, 6) }]);
  try {
    setItemWithRecovery(KEY, JSON.stringify(Object.fromEntries(entries.slice(-CAP))));
  } catch {
    /* a card that can't be linked still opens by its title */
  }
}

export function linkedListing(mangaId: string): MangaListing | null {
  return read()[mangaId] ?? null;
}

/** The same for a title kept in a list, which may say by its id alone which one it is. */
export function linkOf(entry: {
  id: string;
  title: string;
  altTitle?: string;
  cover?: string;
}): MangaListing | null {
  const own = cataloguedKey(entry.id);
  return (
    read()[entry.id] ??
    (own
      ? {
          key: `a:${own}`,
          id: Number(own),
          title: entry.title,
          altTitles: entry.altTitle ? [entry.altTitle] : [],
          cover: entry.cover,
          genres: [],
        }
      : null)
  );
}

export function linkedListings(): Readonly<Record<string, MangaListing>> {
  return read();
}

/** The ids sources know a series by, newest first. */
export function linkedIds(listingKey: string): string[] {
  return Object.entries(read())
    .filter(([, listing]) => listing.key === listingKey)
    .map(([id]) => id)
    .reverse();
}

/** The reader's places in one series, newest first, from every source it was read in. */
export function placesFor(
  listing: MangaListing,
  progress: MangaProgressEntry[],
): MangaProgressEntry[] {
  const links = read();
  const keys = new Set([listing.title, ...listing.altTitles].map(mangaTitleKey).filter(Boolean));
  return progress
    .filter((entry) => {
      const link = links[entry.id];
      if (link) return link.key === listing.key;
      const own = cataloguedKey(entry.id);
      if (own) return listing.key === `a:${own}`;
      return listing.key === `s:${entry.id}` || keys.has(mangaTitleKey(entry.title));
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/** One card per series for the Continue reading row, newest first. */
export function continueReading(
  progress: MangaProgressEntry[],
): Array<{ entry: MangaProgressEntry; listing: MangaListing }> {
  const seen = new Set<string>();
  return [...progress]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .flatMap((entry) => {
      const link = linkOf(entry);
      const listing = link ?? {
        key: `s:${entry.id}`,
        id: 0,
        title: entry.title,
        altTitles: [],
        cover: entry.cover,
        genres: [],
      };
      const key = link ? listing.key : mangaTitleKey(entry.title) || listing.key;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ entry, listing: { ...listing, cover: listing.cover ?? entry.cover } }];
    });
}
