import type { AnilistListGroup, MediaListStatus } from "@/lib/anilist/types";
import { MANGA_LIST_STATUSES } from "./anilist-status";
import { toListing, type MangaListing } from "./directory";

export type MangaShelfEntry = { listing: MangaListing; read: number; of: number | null };
/** `label` is a key to translate, `name` the reader's own words. */
export type MangaShelf = {
  id: string;
  label?: string;
  name?: string;
  entries: MangaShelfEntry[];
};

/** The reader's AniList manga lists, in the order of the status picker, own lists last. */
export function mangaShelves(groups: AnilistListGroup[]): MangaShelf[] {
  const entriesOf = (group: AnilistListGroup): MangaShelfEntry[] =>
    group.entries.map((entry) => ({
      listing: toListing(entry.media),
      read: entry.progress ?? 0,
      of: entry.media.chapters ?? null,
    }));
  const of = (status: MediaListStatus) =>
    groups.filter((group) => group.status === status).flatMap(entriesOf);
  return [
    ...MANGA_LIST_STATUSES.map(({ id, label }) => ({
      id: id as string,
      label,
      // Someone reading it again is reading it.
      entries: id === "CURRENT" ? [...of("CURRENT"), ...of("REPEATING")] : of(id),
    })),
    ...groups
      .filter((group) => group.status === null && group.name)
      .map((group) => ({ id: `own:${group.name}`, name: group.name ?? "", entries: entriesOf(group) })),
  ].filter((shelf) => shelf.entries.length > 0);
}
