import type { HomeRow } from "@/views/home/home-types";
import type { HomeRowCustomization } from "./home-customization";

// The rows Studio's Home opens with, for anyone who has not put them in an order of their own.

export const BECAUSE_ROW = "because-you-watched";
export const LOVED_ROW = "because-you-loved";
export const LEARN_ROW = "watch-and-learn";
export const SEASON_ANIME_ROW = "anime-season";
export const HIDDEN_GEMS_ROW = "tmdb-hidden-gems";

/** Right under Continue Watching. */
const OPENING = ["home-manga", "new-episodes", "coming-up", "home-sports", "christmas-picks"];

/** The catalog rows, in order. Where two do the same job, the second is the one without TMDB. */
const CATALOG = [
  "tmdb-top10-mix",
  "cm-top-movies",
  BECAUSE_ROW,
  LOVED_ROW,
  LEARN_ROW,
  SEASON_ANIME_ROW,
  "tmdb-popular-movies",
  "cm-popular",
  "tmdb-popular-tv",
  "cm-trending-tv",
  HIDDEN_GEMS_ROW,
];

const TOP_10 = new Set(["tmdb-top10-mix", "cm-top-movies"]);
/** Somebody put these on Home by hand, so they stay above the catalogs. */
const ADDED_BY_HAND = /^(library-groups|source-|list-|collection-|pinned)/;

const PER_PAGE = 20;
const FEWEST = 4;

type Layout = Pick<HomeRowCustomization, "order" | "hidden">;

/** True until somebody has an order saved from before these rows, which then stays as it was. */
export function usesHomeDefaults(custom: Layout): boolean {
  return custom.order.length === 0 || custom.order.includes(BECAUSE_ROW);
}

function place(key: string): number {
  const opening = OPENING.indexOf(key);
  if (opening >= 0) return opening;
  if (ADDED_BY_HAND.test(key)) return 100;
  const catalog = CATALOG.indexOf(key);
  return catalog >= 0 ? 200 + catalog : 300;
}

/** The default order. Every other row keeps its place among the rest, below. */
export function orderHomeDefaults(rows: HomeRow[]): HomeRow[] {
  return rows
    .map((row) => (row.key === "cm-top-movies" ? { ...row, rank: true } : row))
    .sort((a, b) => place(a.key) - place(b.key));
}

/** Where Home's own sections go: after the opening rows, and after the default catalogs. */
export function splitHomeDefaults(rows: HomeRow[]): [HomeRow[], HomeRow[], HomeRow[]] {
  const run = (from: number, limit: number) => {
    const end = rows.findIndex((row, i) => i >= from && place(row.key) >= limit);
    return end < 0 ? rows.length : end;
  };
  const top = run(0, 200);
  const middle = run(top, 300);
  return [rows.slice(0, top), rows.slice(top, middle), rows.slice(middle)];
}

/** The Top 10 of the default rows, for the badge on posters. */
export function homeTop10(rows: HomeRow[]): HomeRow["metas"] {
  const row = rows.find((r) => TOP_10.has(r.key) && r.metas.length >= 10);
  return row ? row.metas.slice(0, 10) : [];
}

const titleKey = (meta: HomeRow["metas"][number]) =>
  `${meta.type}:${meta.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "") || meta.id}`;

/** Leaves out of each catalog row what a row above it, or the hero, already shows. */
export function dropHomeRepeats(
  rows: HomeRow[],
  custom: Layout,
  hero: HomeRow["metas"] = [],
): HomeRow[] {
  const seen = new Set(hero.flatMap((meta) => [meta.id, titleKey(meta)]));
  // Hiding the Top 10 above the rows hides the one that took its place.
  const noTop10 = custom.hidden.includes("top10");
  const out: HomeRow[] = [];
  for (const row of rows) {
    if (noTop10 && (TOP_10.has(row.key) || row.key === "tmdb-trending-movies")) continue;
    if (row.metas.length === 0 || ADDED_BY_HAND.test(row.key)) {
      out.push(row);
      continue;
    }
    const keeps = TOP_10.has(row.key) || (!!row.noDedup && !CATALOG.includes(row.key));
    const head = row.metas.slice(0, PER_PAGE);
    const fresh = keeps
      ? head
      : head.filter((meta) => !seen.has(meta.id) && !seen.has(titleKey(meta)));
    if (!keeps && fresh.length < FEWEST) continue;
    const shown = TOP_10.has(row.key) ? fresh.slice(0, 10) : fresh;
    for (const meta of shown) seen.add(meta.id).add(titleKey(meta));
    out.push(keeps ? row : { ...row, metas: [...fresh, ...row.metas.slice(PER_PAGE)] });
  }
  return out;
}
