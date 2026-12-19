import type { MangaListing } from "../directory";
import { linkOf } from "../reading-links";
import { isComicTitle, ownerOf } from "../sources";

type Kept = {
  id: string;
  title: string;
  altTitle?: string;
  altTitles?: string[];
  cover?: string;
  description?: string;
  year?: number;
  status?: string;
  sourceId?: string;
};

/** A comic by the source that has it. AniList doesn't know it, so nothing looks it up there. */
export function comicListing(one: Kept): MangaListing {
  const owner = ownerOf(one.id, one.sourceId);
  return {
    key: `s:${one.id.includes("::") || !owner ? one.id : `${owner}::${one.id}`}`,
    id: 0,
    title: one.title,
    altTitles: one.altTitles ?? (one.altTitle ? [one.altTitle] : []),
    cover: one.cover,
    synopsis: one.description,
    year: one.year,
    status: one.status,
    genres: [],
  };
}

/** A title on the Comics side: one its source has as both keeps what is known of it. */
export const shelfListing = (one: Kept): MangaListing =>
  (isComicTitle(one.id, one.sourceId) ? null : linkOf(one)) ?? comicListing(one);

/** The id a comic's own source gave it, or null when the listing isn't a comic. */
export function comicIdOf({ key, id }: Pick<MangaListing, "key" | "id">): string | null {
  const own = id === 0 && key.startsWith("s:") ? key.slice(2) : "";
  return own && isComicTitle(own) ? own : null;
}
