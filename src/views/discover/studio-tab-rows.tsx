import { useEffect, useState } from "react";
import { useHideAnime } from "@/lib/anime-hide";
import { fetchAnilistTopAnime, fetchAnilistTrendingAnime } from "@/lib/anilist/browse";
import type { Meta } from "@/lib/cinemeta";
import { browsePopularEBooks, type EBook } from "@/lib/ebook/api";
import { useInstallFeatures, useInstallFeaturesReady } from "@/lib/features/install";
import { useT } from "@/lib/i18n";
import { popularManga } from "@/lib/manga/api";
import type { MangaSummary } from "@/lib/manga/model";
import { loadMusicDiscoveryChart, type MusicDiscoveryChart } from "@/lib/music/discovery";
import { requestMusicSearch } from "@/lib/music/navigation";
import { useProfiles } from "@/lib/profiles";
import { useView, useViewActions } from "@/lib/view";
import { StudioMetaCard, StudioShelf, StudioSourceCard } from "./studio-shelf";

// One fetch per session for each source: Discover stays mounted while parked, and switching
// tabs must not refetch.
const cache = new Map<string, Promise<unknown>>();

function useSourceList<T>(key: string, load: () => Promise<T[]>, enabled: boolean) {
  const [state, setState] = useState<{ key: string; items: T[] | null }>({ key, items: null });
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    let p = cache.get(key) as Promise<T[]> | undefined;
    if (!p) {
      p = load().catch(() => {
        cache.delete(key);
        return [] as T[];
      });
      cache.set(key, p);
    }
    p.then((items) => {
      if (alive) setState({ key, items });
    });
    return () => {
      alive = false;
    };
    // `load` is a fresh closure every render; the key names the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return state.key === key ? state.items : null;
}

function staticGrid(list: Meta[]) {
  return async (page: number) => (page <= 1 ? list : []);
}

/** AniList's trending and top anime, for the Watch tab. Hidden with Harbor's "hide anime". */
export function StudioAnimeRows() {
  const t = useT();
  const hideAnime = useHideAnime();
  const { activeProfile } = useProfiles();
  const enabled = !hideAnime && !activeProfile?.kid;
  const { openGrid } = useViewActions();
  const trending = useSourceList("anilist:trending", () => fetchAnilistTrendingAnime(40), enabled);
  const top = useSourceList("anilist:top", () => fetchAnilistTopAnime(40), enabled);
  if (!enabled) return null;
  const rows: Array<{ id: string; title: string; items: Meta[] | null }> = [
    { id: "trending", title: t("Trending anime"), items: trending },
    { id: "top", title: t("Top anime"), items: top },
  ];
  return (
    <>
      {rows.map((row) =>
        row.items && row.items.length === 0 ? null : (
          <StudioShelf
            key={row.id}
            anchor={`discover:studio-anime-${row.id}`}
            title={row.title}
            loading={row.items === null}
            onViewAll={
              row.items
                ? () =>
                    openGrid({
                      title: row.title,
                      fetcher: staticGrid(row.items ?? []),
                      initial: row.items ?? undefined,
                      initialPage: 1,
                    })
                : undefined
            }
          >
            {(row.items ?? []).map((m) => (
              <StudioMetaCard key={m.id} meta={m} />
            ))}
          </StudioShelf>
        ),
      )}
    </>
  );
}

const EBOOK_SOURCE: Record<EBook["source"], string | undefined> = {
  anilist: "AniList",
  googlebooks: "Google Books",
  openlibrary: "Open Library",
  wikidata: "Wikidata",
  source: undefined,
};

/** Popular manga and books, for the Read tab. Each follows its install feature. */
export function StudioReadRows() {
  const t = useT();
  const features = useInstallFeatures();
  const ready = useInstallFeaturesReady();
  const { activeProfile } = useProfiles();
  const { openManga, openEBook, setView } = useView();
  const mangaOn = ready && features.manga && !activeProfile?.kid;
  const ebookOn = ready && features.ebook;
  const manga = useSourceList<MangaSummary>("manga:popular", () => popularManga(0), mangaOn);
  const books = useSourceList<EBook>("ebook:popular", () => browsePopularEBooks(), ebookOn);
  return (
    <>
      {mangaOn && !(manga && manga.length === 0) && (
        <StudioShelf
          anchor="discover:studio-manga"
          title={t("Popular manga")}
          caption={t("Manga")}
          loading={manga === null}
          onViewAll={() => setView("manga")}
        >
          {(manga ?? []).map((m) => (
            <StudioSourceCard
              key={m.id}
              title={m.title}
              subtitle={[m.year, m.author].filter(Boolean).join(" · ") || undefined}
              image={m.cover}
              onOpen={() => openManga(m.id)}
            />
          ))}
        </StudioShelf>
      )}
      {ebookOn && !(books && books.length === 0) && (
        <StudioShelf
          anchor="discover:studio-ebooks"
          title={t("Popular books")}
          caption={t("eBooks")}
          loading={books === null}
          onViewAll={() => setView("ebook")}
        >
          {(books ?? []).map((b) => (
            <StudioSourceCard
              key={b.id}
              title={b.title}
              subtitle={b.authors[0]}
              image={b.cover}
              source={EBOOK_SOURCE[b.source] ?? b.providerName}
              onOpen={() => openEBook(b.id)}
            />
          ))}
        </StudioShelf>
      )}
    </>
  );
}

/** Deezer's chart: top albums as squares and top artists as round avatars, for the Listen tab. */
export function StudioListenRows() {
  const t = useT();
  const features = useInstallFeatures();
  const ready = useInstallFeaturesReady();
  const { setView } = useView();
  const enabled = ready && features.music;
  const chart = useSourceList<MusicDiscoveryChart>(
    "music:chart",
    async () => [await loadMusicDiscoveryChart(0)],
    enabled,
  );
  if (!enabled) return null;
  const loading = chart === null;
  const albums = chart?.[0]?.albums ?? [];
  const artists = chart?.[0]?.artists ?? [];
  const openMusic = (query: string) => {
    requestMusicSearch(query);
    setView("music");
  };
  return (
    <>
      {(loading || albums.length > 0) && (
        <StudioShelf
          anchor="discover:studio-albums"
          title={t("Top albums")}
          shape="square"
          loading={loading}
          onViewAll={() => setView("music")}
        >
          {albums.map((a) => (
            <StudioSourceCard
              key={a.id}
              shape="square"
              title={a.title}
              subtitle={a.artist}
              image={a.artwork}
              onOpen={() => openMusic(`${a.title} ${a.artist}`.trim())}
            />
          ))}
        </StudioShelf>
      )}
      {(loading || artists.length > 0) && (
        <StudioShelf
          anchor="discover:studio-artists"
          title={t("Top artists")}
          shape="round"
          loading={loading}
          onViewAll={() => setView("music")}
        >
          {artists.map((a) => (
            <StudioSourceCard
              key={a.id}
              shape="round"
              title={a.name}
              subtitle={a.subtitle}
              image={a.artwork}
              onOpen={() => openMusic(a.name)}
            />
          ))}
        </StudioShelf>
      )}
    </>
  );
}
