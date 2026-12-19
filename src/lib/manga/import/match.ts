import { mangaTitleKey } from "../title";
import type { ImportedManga } from "./types";

/** AniList's entry for a title, as far as an import needs it. */
export type Match = {
  id: number;
  malId?: number;
  title: string;
  altTitles: string[];
  cover?: string;
  popularity: number;
  adult: boolean;
  novel: boolean;
};

export type MatchLookups = {
  /** Up to 50 ids in one request. */
  byId: (kind: "al" | "mal", ids: number[]) => Promise<Match[]>;
  /** AniList ids of what carries exactly this name elsewhere. Quick, so asked first. */
  idsByName: (name: string) => Promise<number[]>;
  /** AniList's own search. Slow: it allows about 30 names a minute. */
  search: (name: string) => Promise<Match[]>;
};

export type Matched = { from: ImportedManga; to: Match };
export type MatchResult = {
  matched: Matched[];
  /** Nobody knows these by that name. */
  missing: ImportedManga[];
  /** Found, but Pier doesn't show adult titles or novels among its manga. */
  hidden: ImportedManga[];
};

export const BATCH = 50;

export async function matchTitles(
  titles: ImportedManga[],
  lookups: MatchLookups,
  onProgress: (done: number, total: number) => void = () => {},
  signal?: AbortSignal,
): Promise<MatchResult> {
  const found = new Map<ImportedManga, Match>();
  const known = new Map<number, Match>();
  const tell = () => onProgress(found.size + lost.length, titles.length);
  const lost: ImportedManga[] = [];

  const lookUp = async (kind: "al" | "mal", ids: number[]): Promise<Match[]> => {
    const out: Match[] = [];
    const asked = [...new Set(ids)].filter((id) => kind === "mal" || !known.has(id));
    for (let at = 0; at < asked.length; at += BATCH) {
      signal?.throwIfAborted();
      out.push(...(await lookups.byId(kind, asked.slice(at, at + BATCH))));
    }
    for (const one of out) known.set(one.id, one);
    return out;
  };

  // What the other app was tracking says for certain which title it is.
  await lookUp(
    "al",
    titles.flatMap((one) => one.al ?? []),
  );
  for (const one of titles) {
    const match = one.al && known.get(one.al);
    if (match) found.set(one, match);
  }
  const byMal = new Map<number, Match>();
  const withMal = titles.filter((one) => !found.has(one) && one.mal);
  for (const match of await lookUp(
    "mal",
    withMal.map((one) => one.mal!),
  ))
    if (match.malId) byMal.set(match.malId, match);
  for (const one of withMal) {
    const match = byMal.get(one.mal!);
    if (match) found.set(one, match);
  }
  tell();

  const unsure: ImportedManga[] = [];
  let waiting: { one: ImportedManga; ids: number[] }[] = [];
  const settle = async () => {
    await lookUp(
      "al",
      waiting.flatMap(({ ids }) => ids),
    );
    for (const { one, ids } of waiting) {
      const match = best(ids.flatMap((id) => known.get(id) ?? []));
      if (match) found.set(one, match);
      else unsure.push(one);
    }
    waiting = [];
    tell();
  };
  for (const one of titles) {
    if (found.has(one)) continue;
    signal?.throwIfAborted();
    waiting.push({ one, ids: await lookups.idsByName(one.title) });
    if (waiting.length === 20) await settle();
  }
  await settle();

  for (const one of unsure) {
    signal?.throwIfAborted();
    const wanted = new Set([one.title, ...one.altTitles].map(mangaTitleKey).filter(Boolean));
    const match = best(
      (await lookups.search(one.title)).filter((entry) =>
        [entry.title, ...entry.altTitles].some((name) => wanted.has(mangaTitleKey(name))),
      ),
    );
    if (match) found.set(one, match);
    else lost.push(one);
    tell();
  }

  const result: MatchResult = { matched: [], missing: lost, hidden: [] };
  for (const one of titles) {
    const to = found.get(one);
    if (!to) continue;
    if (to.adult || to.novel) result.hidden.push(one);
    else result.matched.push({ from: one, to });
  }
  return result;
}

/** Names are shared now and then; the one most people mean is the better guess. */
function best(matches: Match[]): Match | undefined {
  const comics = matches.filter((one) => !one.novel);
  return (comics.length ? comics : matches).reduce<Match | undefined>(
    (top, one) => (!top || one.popularity > top.popularity ? one : top),
    undefined,
  );
}
