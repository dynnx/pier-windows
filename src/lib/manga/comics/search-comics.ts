import { rememberSummaries } from "../api";
import { comicProviders, ensureMangaSources, type MangaSource } from "../sources";
import type { MangaProvider, MangaSummary } from "../types";

const SOURCE_MS = 20_000;

export type ComicAnswer = {
  source: MangaSource;
  items: MangaSummary[];
  state: "asking" | "done" | "failed";
};

/** A found title with the name of the source that has it. */
export type ComicHit = MangaSummary & { sourceName: string };

const PER_SOURCE = 12;

/** What a search over everything shows: the first titles of each source. */
export const comicHits = (answers: ComicAnswer[]): ComicHit[] =>
  answers.flatMap(({ source, items }) =>
    items.slice(0, PER_SOURCE).map((one) => ({ ...one, sourceName: source.name })),
  );

function inTime<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Comic source timed out")), ms);
    void work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** One source's titles, with ids that lead back to it. */
export async function askComics(
  source: MangaSource,
  provider: MangaProvider,
  ask: (provider: MangaProvider) => Promise<MangaSummary[]>,
): Promise<MangaSummary[]> {
  const found = await inTime(ask(provider), Math.max(SOURCE_MS, provider.requestTimeoutMs ?? 0));
  const items = found.map((one) => ({ ...one, id: `${source.id}::${one.id}` }));
  rememberSummaries("all", items);
  return items;
}

/** Asks every comics source at once and tells what is known after each answer. */
export async function searchComics(
  query: string,
  onAnswers: (answers: ComicAnswer[]) => void,
  signal?: AbortSignal,
): Promise<void> {
  await ensureMangaSources();
  const asked = comicProviders();
  let answers = asked.map(
    ({ source }): ComicAnswer => ({ source, items: [], state: "asking" }),
  );
  const tell = () => {
    if (!signal?.aborted) onAnswers(answers);
  };
  tell();
  await Promise.all(
    asked.map(async ({ source, provider }, at) => {
      let answer: ComicAnswer;
      try {
        const items = await askComics(
          source,
          provider,
          (one) => one.searchAll?.(query) ?? one.search(query, 0),
        );
        answer = { source, items, state: "done" };
      } catch {
        answer = { source, items: [], state: "failed" };
      }
      answers = answers.map((one, i) => (i === at ? answer : one));
      tell();
    }),
  );
}
