import type { HomeRow } from "@/views/home/home-types";

// A Home made of tiles shows only its tiles, so a row that comes with a new addon, also one added
// on the iPhone, would go unseen. The rows that were there at the last edit are written down, and
// the picker lists what came after them first.

const KEY = "harbor.home.tiles.rows.v1.";
const MAX_KNOWN = 1000;
const ADDED = /^(source-|list-|collection-)/;

export function readKnownRows(pid: string): ReadonlySet<string> | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY + pid) ?? "null");
    return Array.isArray(saved)
      ? new Set(saved.filter((key): key is string => typeof key === "string"))
      : null;
  } catch {
    return null;
  }
}

export function noteKnownRows(pid: string, keys: Iterable<string>): void {
  const all = new Set([...(readKnownRows(pid) ?? []), ...keys]);
  try {
    localStorage.setItem(KEY + pid, JSON.stringify([...all].slice(-MAX_KNOWN)));
  } catch {
    // Full or blocked: the rows are offered as new once more.
  }
}

/** The rows of addons and the user's own that came since, and aren't on a tile yet. */
export function newRowKeys(
  rows: Iterable<Pick<HomeRow, "key" | "addonName">>,
  known: ReadonlySet<string> | null,
  used: readonly { source?: string }[],
): ReadonlySet<string> {
  const out = new Set<string>();
  if (!known) return out;
  const placed = new Set(used.map((tile) => tile.source));
  for (const row of rows)
    if ((row.addonName || ADDED.test(row.key)) && !known.has(row.key) && !placed.has(row.key))
      out.add(row.key);
  return out;
}

/** Rows in the order of the normal Home, which other devices can change; the others after them. */
export function inHomeOrder<T extends Pick<HomeRow, "key">>(
  rows: readonly T[],
  order: readonly string[],
): T[] {
  const at = new Map(order.map((key, index) => [key, index]));
  const place = (row: T): number => at.get(row.key) ?? order.length;
  return [...rows].sort((a, b) => place(a) - place(b));
}
