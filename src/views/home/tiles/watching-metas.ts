import type { Meta } from "@/lib/cinemeta";
import { libraryMetaType, type LibraryItem } from "@/lib/stremio";

const WATCHING = 3;
const MOST = 6;

/** What is being watched, then the picks, each title once. */
export function withWatching(items: readonly LibraryItem[], picks: Meta[]): Meta[] {
  const watching = items
    .filter((item) => !item.caughtUp && !item.waitingForAir && (item.background || item.poster))
    .slice(0, WATCHING)
    .map<Meta>((item) => ({
      id: item._id,
      type: libraryMetaType(item.type),
      name: item.name,
      poster: item.poster,
      background: item.background,
    }));
  const seen = new Set(watching.map((meta) => meta.id));
  return [...watching, ...picks.filter((meta) => !seen.has(meta.id))].slice(0, MOST);
}
