/** Pure rules of the jump bar: what it may offer, how rows are ranked, and how late answers join. */

export type JumpKind =
  | "page"
  | "action"
  | "setting"
  | "recent"
  | "channel"
  | "team"
  | "movie"
  | "show"
  | "anime"
  | "manga"
  | "book"
  | "event";

export type JumpRow = {
  /** Unique across kinds, and the same each time the same thing is found. */
  id: string;
  kind: JumpKind;
  label: string;
  /** Quiet text after the kind, such as a year or a league. */
  detail?: string;
  image?: string | null;
  /** Other words it may be found by. They count less than the label. */
  words?: readonly string[];
  /** Set by a source that did its own matching, for a hit the label alone would miss. */
  found?: boolean;
};

/** Rows of one kind that may be on screen at once, so no source can crowd out the others. */
const LIMIT: Record<JumpKind, number> = {
  page: 4,
  action: 2,
  setting: 4,
  recent: 4,
  channel: 4,
  team: 3,
  movie: 5,
  show: 5,
  anime: 3,
  manga: 3,
  book: 3,
  event: 2,
};

/** Small steps between kinds. They only settle matches that are about equally good. */
const LEAN: Record<JumpKind, number> = {
  page: 8,
  action: 6,
  recent: 7,
  team: 4,
  movie: 5,
  show: 5,
  channel: 3,
  anime: 2,
  manga: 1,
  book: 0,
  event: 0,
  setting: -4,
};

const STRONG = 60;

export function jumpText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function matchText(query: string, text: string): number {
  if (!text) return 0;
  if (text === query) return 100;
  if (text.startsWith(`${query} `)) return 85;
  if (text.startsWith(query)) return 80;
  const words = text.split(" ");
  const asked = query.split(" ");
  if (asked.every((part) => words.some((word) => word.startsWith(part)))) return STRONG;
  // One or two letters in the middle of a word match nearly everything.
  return query.length > 2 && text.includes(query) ? 35 : 0;
}

/** 0 when the row does not match. Higher is better. */
export function scoreJump(query: string, row: JumpRow): number {
  const asked = jumpText(query);
  if (!asked) return 0;
  const byLabel = matchText(asked, jumpText(row.label));
  const byWords = Math.max(0, ...(row.words ?? []).map((w) => matchText(asked, jumpText(w)))) * 0.7;
  const best = Math.max(byLabel, byWords, row.found ? 15 : 0);
  return best === 0 ? 0 : best + LEAN[row.kind];
}

/** A clear hit. Anything weaker from the internet waits until the other sources had their turn. */
export function isStrongJump(query: string, row: JumpRow): boolean {
  return scoreJump(query, row) - LEAN[row.kind] >= STRONG;
}

/** Best first, with each kind held to its limit. Equal rows keep the order they came in. */
export function rankJump(query: string, rows: readonly JumpRow[]): JumpRow[] {
  const used = new Map<JumpKind, number>();
  const seen = new Set<string>();
  return rows
    .map((row, at) => ({ row, at, score: scoreJump(query, row) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.at - b.at)
    .flatMap(({ row }) => {
      const count = used.get(row.kind) ?? 0;
      if (count >= LIMIT[row.kind] || seen.has(row.id)) return [];
      used.set(row.kind, count + 1);
      seen.add(row.id);
      return [row];
    });
}

/**
 * Adds late answers to what is on screen. The first `pinned` rows stay exactly where they are, so
 * the row someone is on never moves; the rest is put in its best order again.
 */
export function mergeJump(
  query: string,
  shown: readonly JumpRow[],
  rows: readonly JumpRow[],
  pinned: number,
): JumpRow[] {
  const fresh = new Map(rows.map((row) => [row.id, row]));
  const kept = shown.slice(0, Math.max(0, pinned)).map((row) => fresh.get(row.id) ?? row);
  const keptIds = new Set(kept.map((row) => row.id));
  const used = new Map<JumpKind, number>();
  for (const row of kept) used.set(row.kind, (used.get(row.kind) ?? 0) + 1);
  const rest = rankJump(query, rows).filter((row) => {
    if (keptIds.has(row.id)) return false;
    const count = used.get(row.kind) ?? 0;
    if (count >= LIMIT[row.kind]) return false;
    used.set(row.kind, count + 1);
    return true;
  });
  return [...kept, ...rest];
}

export function sameJumpRows(a: readonly JumpRow[], b: readonly JumpRow[]): boolean {
  return a.length === b.length && a.every((row, at) => row.id === b[at].id);
}

export type JumpAccess = {
  kid: boolean;
  locked: boolean;
  /** Ids of the pages in this profile's menu that open without a PIN. */
  pages: ReadonlySet<string>;
  hiddenTabs: Readonly<Record<string, boolean>>;
  hideContent: Readonly<Record<string, boolean | undefined>>;
};

/** What kinds this profile may be shown at all. A kid profile gets nothing. */
export function jumpKinds(access: JumpAccess): Set<JumpKind> {
  const kinds = new Set<JumpKind>();
  if (access.kid) return kinds;
  const open = (tab: string) => !(access.locked && access.hiddenTabs[tab]);
  const movies = open("movies");
  const shows = open("shows");
  kinds.add("page").add("action");
  if (movies) kinds.add("movie");
  if (shows) kinds.add("show");
  if (movies || shows) kinds.add("recent");
  if (open("anime") && !access.hiddenTabs.anime && !access.hideContent.anime) kinds.add("anime");
  // These live only on their own page, so a page that is hidden or locked takes them along.
  if (access.pages.has("settings")) kinds.add("setting");
  if (access.pages.has("live") && !access.hiddenTabs.liveTv) kinds.add("channel");
  if (access.pages.has("sports")) kinds.add("team").add("event");
  if (access.pages.has("manga")) kinds.add("manga");
  if (access.pages.has("ebook")) kinds.add("book");
  return kinds;
}

/** Arrow keys: round the ends, and onto the first row when nothing is picked. */
export function stepJump(count: number, at: number, step: 1 | -1): number {
  if (count === 0) return -1;
  if (at < 0) return step === 1 ? 0 : count - 1;
  return (at + step + count) % count;
}
