// The menu every Pier starts with, so an order made here also keeps the pages a television
// does not have where they were.
const START = [
  "home",
  "discover",
  "catalogs",
  "plugins",
  "movies",
  "shows",
  "music",
  "games",
  "kids",
  "anime",
  "manga",
  "ebook",
  "subling",
  "video-sites",
  "live",
  "sports",
  "vod",
  "calendar",
  "library",
  "collections",
  "downloads",
  "addons",
  "settings",
];

/**
 * The saved order after a page moved one place among the pages drawn together. `drawn` is every
 * page of the menu, group after group.
 */
export function moveBpMenuPage(
  saved: readonly string[],
  drawn: readonly (readonly string[])[],
  id: string,
  delta: -1 | 1,
): string[] {
  const groups = drawn.map((group) => [...group]);
  const group = groups.find((each) => each.includes(id));
  const from = group?.indexOf(id) ?? -1;
  const to = from + delta;
  if (!group || to < 0 || to >= group.length) return [...saved];
  [group[from], group[to]] = [group[to], group[from]];
  const pages = groups.flat();
  const all = [...new Set([...saved, ...START, ...pages])];
  const here = new Set(pages);
  let next = 0;
  return all.map((each) => (here.has(each) ? pages[next++] : each));
}
