import type { Meta } from "@/lib/cinemeta";

const titleKey = (meta: Meta) =>
  `${meta.type}:${meta.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "") || meta.id}`;

/**
 * One "Because you loved these" row from the lists found for each loved title: taken in turn so
 * every loved title is heard from, with no title twice (by id or by name), and none of the loved
 * titles themselves or anything already in the library.
 */
export function mergeLoved(lists: Meta[][], leaveOut: Iterable<string>, limit = 30): Meta[] {
  const ids = new Set(leaveOut);
  const names = new Set<string>();
  const out: Meta[] = [];
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let i = 0; i < longest && out.length < limit; i += 1) {
    for (const list of lists) {
      const meta = list[i];
      if (!meta || ids.has(meta.id) || (meta.imdb_id && ids.has(meta.imdb_id))) continue;
      const key = titleKey(meta);
      if (names.has(key)) continue;
      ids.add(meta.id);
      names.add(key);
      out.push(meta);
      if (out.length >= limit) break;
    }
  }
  return out;
}
