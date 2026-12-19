import { anilistRequest, AnilistApiError } from "@/lib/anilist/client";
import { safeFetch } from "@/lib/safe-fetch";
import { toListing } from "../directory";
import { mangaTitleKey } from "../title";
import type { Match, MatchLookups } from "./match";

const FIELDS = `id idMal isAdult synonyms format popularity
  title { romaji english native userPreferred } coverImage { extraLarge large }`;
type Media = Parameters<typeof toListing>[0] & { popularity?: number | null };
type Page = { Page: { media?: Media[] | null } | null };

const toMatch = (media: Media): Match => {
  const { id, malId, title, altTitles, cover } = toListing(media);
  return {
    id,
    malId,
    title,
    altTitles,
    cover,
    popularity: media.popularity ?? 0,
    adult: media.isAdult === true,
    novel: media.format === "NOVEL",
  };
};

export function liveLookups(signal?: AbortSignal): MatchLookups {
  const ask = async (query: string, variables: Record<string, unknown>): Promise<Match[]> => {
    const data = await patiently(
      () => anilistRequest<Page>(query, variables, undefined, false, signal),
      signal,
    );
    return (data.Page?.media ?? []).map(toMatch);
  };
  let next = 0;
  return {
    byId: (kind, ids) =>
      ask(
        `query ($ids: [Int]) { Page(perPage: 50) {
          media(type: MANGA, ${kind === "al" ? "id_in" : "idMal_in"}: $ids) { ${FIELDS} } } }`,
        { ids },
      ),
    search: (name) =>
      ask(
        `query ($name: String) { Page(perPage: 15) {
          media(type: MANGA, search: $name, sort: SEARCH_MATCH) { ${FIELDS} } } }`,
        { name },
      ),
    idsByName: async (name) => {
      // MangaDex allows five requests a second, from everything this device does.
      await pause(next - Date.now(), signal);
      next = Date.now() + 300;
      return askMangaDex(name, signal).catch((error) => {
        if (signal?.aborted) throw error;
        // AniList's own search is asked instead.
        return [];
      });
    },
  };
}

type DexTitle = Record<string, string>;
type DexPage = {
  data?: {
    attributes?: {
      title?: DexTitle;
      altTitles?: DexTitle[];
      links?: { al?: string } | null;
    };
  }[];
};

async function askMangaDex(name: string, signal?: AbortSignal): Promise<number[]> {
  const query = new URLSearchParams({ title: name, limit: "10", "order[relevance]": "desc" });
  for (const rating of ["safe", "suggestive", "erotica", "pornographic"])
    query.append("contentRating[]", rating);
  const deadline = AbortSignal.timeout(15_000);
  const response = await safeFetch(`https://api.mangadex.org/manga?${query}`, {
    signal: signal ? AbortSignal.any([deadline, signal]) : deadline,
  });
  if (!response.ok) return [];
  return exactIds(name, (await response.json()) as DexPage);
}

export function exactIds(name: string, page: DexPage): number[] {
  const wanted = mangaTitleKey(name);
  if (!wanted) return [];
  return (page.data ?? []).flatMap(({ attributes }) => {
    const id = Number(attributes?.links?.al);
    const all = [attributes?.title, ...(attributes?.altTitles ?? [])];
    return id > 0 &&
      all.some((one) => Object.values(one ?? {}).some((text) => mangaTitleKey(text) === wanted))
      ? [id]
      : [];
  });
}

/** AniList says how long to wait when it has had enough; an import can wait. */
async function patiently<T>(run: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  for (let turn = 0; ; turn++) {
    try {
      return await run();
    } catch (error) {
      if (!(error instanceof AnilistApiError) || error.status !== 429 || turn === 5) throw error;
      await pause((error.retryAfterMs ?? 60_000) + 500, signal);
    }
  }
}

function pause(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal?.addEventListener("abort", stop, { once: true });
  });
}
