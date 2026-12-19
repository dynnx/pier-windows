import { useEffect, useMemo, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import { HIDDEN_GEMS_ROW, SEASON_ANIME_ROW } from "@/lib/home-defaults";
import { isRowHidden, type HomeRowCustomization } from "@/lib/home-customization";
import { useIsStudio } from "@/chrome/studio/use-studio";
import { useTabLocked } from "@/lib/parental";
import { jikanAiringNow, stripFranchiseSuffix } from "@/lib/providers/jikan";
import { tmdbDiscover, tmdbTrendingMix, tmdbSeriesRow } from "@/lib/providers/tmdb";
import { TMDB_ANIME_ROWS } from "@/lib/providers/tmdb/tmdb-anime-rows";
import { useSettings } from "@/lib/settings";
import type { HomeRow, RowSpec } from "../home-types";
import { useHomeSportsWanted } from "./use-home-sports";

type ExtraSpec = RowSpec & { rank?: boolean };

const LOADED = new Map<string, Meta[]>();

const SEASON_ANIME: ExtraSpec = {
  key: SEASON_ANIME_ROW,
  type: "series",
  name: "Anime This Season",
  fetcher: async (p) =>
    (await jikanAiringNow(p)).map((m) => ({ ...m, name: stripFranchiseSuffix(m.name) })),
};

/** The same films as "Hidden Gems" on the Movies page. */
const hiddenGems = (key: string): ExtraSpec => ({
  key: HIDDEN_GEMS_ROW,
  type: "movie",
  name: "Hidden Gems",
  fetcher: (p) =>
    tmdbDiscover(key, "movie", {
      "vote_average.gte": "7.6",
      "vote_count.gte": "200",
      "vote_count.lte": "1500",
      sort_by: "vote_average.desc",
      page: String(p),
    }),
});

/** Rows that load on their own, and only while they are switched on in "Customize home". */
export function useExtraRows(
  defaults: boolean,
  homeRows: Pick<HomeRowCustomization, "hidden" | "shown">,
): { leading: HomeRow[]; trailing: HomeRow[] } {
  const { settings } = useSettings();
  const { tmdbKey: key, region, hideContent } = settings;
  const sports = useHomeSportsWanted();
  const mangaLocked = useTabLocked("manga");
  const animeLocked = useTabLocked("anime");
  const studio = useIsStudio();
  const anime = defaults && !animeLocked && !hideContent.anime;
  const specs = useMemo<ExtraSpec[]>(() => {
    const season: ExtraSpec[] = anime ? [SEASON_ANIME] : [];
    if (!key) return season;
    return [
      ...season,
      ...(defaults ? [hiddenGems(key)] : []),
      {
        key: "tmdb-top10-mix",
        type: "movie",
        name: "Top 10 Today",
        rank: true,
        fetcher: (p) => tmdbTrendingMix(key, "day", p),
      },
      {
        key: "tmdb-airing-today",
        type: "series",
        name: "Airing Today",
        fetcher: (p) => tmdbSeriesRow(key, "airing_today", p),
      },
      ...TMDB_ANIME_ROWS.map((row) => ({
        key: row.key,
        type: "series" as const,
        name: row.title,
        fetcher: (p: number) => row.fetcher(key, p),
      })),
    ];
  }, [key, defaults, anime]);
  const [, setLoads] = useState(0);
  const wanted = specs.filter((spec) => !isRowHidden(homeRows, spec.key));
  const wantedKeys = wanted.map((spec) => spec.key).join(",");
  const cacheKey = (row: string) => `${row}|${region}|${settings.uiLanguage ?? ""}`;
  useEffect(() => {
    let alive = true;
    for (const spec of wanted) {
      const at = cacheKey(spec.key);
      if (LOADED.has(at)) continue;
      void spec
        .fetcher(1)
        .then((metas) => {
          if (metas.length === 0) return;
          LOADED.set(at, metas);
          if (alive) setLoads((n) => n + 1);
        })
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedKeys, specs, region, settings.uiLanguage]);

  const leading = useMemo<HomeRow[]>(() => {
    const own = (rowKey: string, name: string, kind: NonNullable<HomeRow["kind"]>): HomeRow => ({
      key: rowKey,
      type: "movie",
      name,
      kind,
      metas: [],
      page: 1,
      hasMore: false,
      noDedup: true,
    });
    const games = sports ? [own("home-sports", "Your Games", "sports")] : [];
    const reading = mangaLocked ? [] : [own("home-manga", "Continue Reading", "manga")];
    if (!studio) return [...games, ...reading];
    // The same rows in the same order as the iPhone's Home, right under Continue Watching.
    return [
      ...reading,
      own("new-episodes", "New Releases", "episodes"),
      own("coming-up", "Coming Up", "upcoming"),
      ...games,
    ];
  }, [sports, mangaLocked, studio]);

  const trailing = specs.map<HomeRow>((spec) => ({
    ...spec,
    metas: LOADED.get(cacheKey(spec.key)) ?? [],
    page: 1,
    hasMore: false,
    noDedup: true,
  }));
  const loaded = trailing.map((row) => row.metas.length).join(",");
  return useMemo(
    () => ({ leading, trailing }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [leading, specs, loaded],
  );
}
