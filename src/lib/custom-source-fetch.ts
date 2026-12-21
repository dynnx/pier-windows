import { addonBaseUrl } from "@/lib/addon-url";
import {
  contentCatalogs,
  createAddonCatalogFetcher,
  gatherCatalogAddons,
  type Addon,
  type CatalogDef,
} from "@/lib/addons";
import type { Meta } from "@/lib/cinemeta";
import {
  tmdbSourceParams,
  type CatalogSource,
  type NativeSource,
  type SourceFolder,
  type SourceRow,
} from "@/lib/custom-sources";
import { tmdbCollection, tmdbDiscover } from "@/lib/providers/tmdb";
import { traktRequest } from "@/lib/trakt/client";
import { hydrateTraktItems } from "@/lib/trakt/hydrate";
import { fetchTraktList } from "@/lib/trakt/lists";

export type SourceFetcher = (page: number, loaded?: number) => Promise<Meta[]>;

export function nativeFetcher(
  source: NativeSource,
  tmdbKey: string | undefined,
): SourceFetcher | null {
  if (source.provider === "tmdb") {
    return async (page: number): Promise<Meta[]> => {
      if (!tmdbKey) return [];
      if (source.tmdbSourceType === "COLLECTION" && source.tmdbId) {
        if (page > 1) return [];
        const collection = await tmdbCollection(tmdbKey, Number(source.tmdbId));
        return collection?.parts || [];
      }
      if (source.tmdbSourceType === "DISCOVER" || source.tmdbSourceType === "COMPANY") {
        return tmdbDiscover(
          tmdbKey,
          source.mediaType.toLowerCase() as "movie" | "tv",
          tmdbSourceParams(source, page),
        );
      }
      return [];
    };
  }
  if (source.provider === "trakt" && source.traktListId) {
    return async (page: number): Promise<Meta[]> => {
      if (!tmdbKey) return [];
      const items = await fetchTraktList(source.traktListId!, page, 20);
      return hydrateTraktItems(items, tmdbKey);
    };
  }
  return null;
}

function catalogFetcher(source: CatalogSource, addons: readonly Addon[]): SourceFetcher | null {
  const addon = addons.find((a) => a.manifest?.id === source.addonId);
  if (!addon) return null;
  return createAddonCatalogFetcher({
    base: addonBaseUrl(addon.transportUrl),
    type: source.type,
    id: source.catalogId,
  });
}

/** One page of each list in turn, one title of each after the other, and no title twice. */
export function mixPages(pages: readonly (readonly Meta[])[]): Meta[] {
  const seen = new Set<string>();
  const out: Meta[] = [];
  const longest = Math.max(0, ...pages.map((page) => page.length));
  for (let i = 0; i < longest; i += 1) {
    for (const page of pages) {
      const meta = page[i];
      if (!meta || seen.has(meta.id)) continue;
      seen.add(meta.id);
      out.push(meta);
    }
  }
  return out;
}

/** Everything in a folder as one list. A source that does not answer is left out of the page. */
export function folderFetcher(
  folder: SourceFolder,
  { authKey, tmdbKey }: { authKey: string | null; tmdbKey: string | undefined },
): (page: number) => Promise<Meta[]> {
  let sources: Promise<SourceFetcher[]> | null = null;
  const resolve = async (): Promise<SourceFetcher[]> => {
    const catalogs = folder.catalogSources ?? [];
    const addons = catalogs.length > 0 ? await gatherCatalogAddons(authKey) : [];
    return [
      ...catalogs.map((source) => catalogFetcher(source, addons)),
      ...(folder.sources ?? []).map((source) => nativeFetcher(source, tmdbKey)),
    ].filter((fetcher): fetcher is SourceFetcher => fetcher !== null);
  };
  return async (page) => {
    sources ??= resolve().catch(() => {
      sources = null;
      return [];
    });
    const pages = await Promise.all(
      (await sources).map((fetcher) => fetcher(page).catch(() => [] as Meta[])),
    );
    return mixPages(pages);
  };
}

const oneFolder = (id: string, title: string, folder: Partial<SourceFolder>): SourceRow => ({
  id,
  title,
  folders: [
    { id, title, coverImageUrl: null, focusGifUrl: null, tileShape: "POSTER", ...folder },
  ],
});

/** A catalog of an add-on as a row of its own, in the form the other apps read too. */
export function catalogSourceRow(addon: Addon, catalog: CatalogDef): SourceRow {
  const addonId = addon.manifest.id;
  const source = { addonId, type: catalog.type, catalogId: catalog.id };
  return oneFolder(`catalog-${addonId}-${catalog.type}-${catalog.id}`, catalog.name, {
    catalogSources: [source],
  });
}

export type TmdbPick = {
  mediaType: "MOVIE" | "TV";
  sortBy: "popularity.desc" | "vote_average.desc";
  genre: number | null;
};

export function tmdbSourceRow(title: string, pick: TmdbPick): SourceRow {
  const filters: Record<string, string> = {};
  if (pick.genre !== null) filters.withGenres = String(pick.genre);
  // Without a floor the best rated titles are ones with two votes.
  if (pick.sortBy === "vote_average.desc") filters.voteCountGte = "300";
  const kind = pick.sortBy === "popularity.desc" ? "popular" : "rated";
  const id = `tmdb-${pick.mediaType.toLowerCase()}-${kind}-${pick.genre ?? "all"}`;
  return oneFolder(id, title, {
    sources: [
      {
        title,
        provider: "tmdb",
        mediaType: pick.mediaType,
        tmdbSourceType: "DISCOVER",
        sortBy: pick.sortBy,
        filters,
      },
    ],
  });
}

export function traktSourceRow(list: TraktListInfo): SourceRow {
  return oneFolder(`trakt-list-${list.id}`, list.name, {
    sources: [
      { title: list.name, provider: "trakt", mediaType: "MOVIE", traktListId: list.id },
    ],
  });
}

/** The add-ons that have lists to show, each with those lists. */
export async function addonsWithCatalogs(
  authKey: string | null,
): Promise<{ addon: Addon; catalogs: CatalogDef[] }[]> {
  const needsMore = (catalog: CatalogDef) =>
    (catalog.extra ?? []).some((extra) => extra.isRequired && extra.name !== "skip");
  const addons = await gatherCatalogAddons(authKey);
  return addons
    .map((addon) => ({ addon, catalogs: contentCatalogs(addon).filter((c) => !needsMore(c)) }))
    .filter(({ catalogs }) => catalogs.length > 0);
}

export type TraktListInfo = { id: number; name: string; by?: string };

type RawList = { name?: string; ids?: { trakt?: number }; user?: { username?: string } };

function traktLists(raw: readonly (RawList | undefined)[]): TraktListInfo[] {
  return raw.flatMap((list) =>
    list?.name && typeof list.ids?.trakt === "number"
      ? [{ id: list.ids.trakt, name: list.name, by: list.user?.username }]
      : [],
  );
}

/** The lists the person made on Trakt. */
export async function myTraktLists(): Promise<TraktListInfo[]> {
  return traktLists(await traktRequest<RawList[]>("/users/me/lists", { authed: true }));
}

/** Lists many people on Trakt like right now. */
export async function popularTraktLists(): Promise<TraktListInfo[]> {
  const rows = await traktRequest<{ list?: RawList }[]>("/lists/trending?limit=20", {
    authed: false,
  });
  return traktLists(rows.map((row) => row.list));
}
