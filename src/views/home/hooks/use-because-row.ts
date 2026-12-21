import { useEffect, useMemo, useState } from "react";
import { useHideAnimeRows } from "@/lib/anime-hide";
import type { Meta } from "@/lib/cinemeta";
import { isCwDismissed } from "@/lib/cw-dismiss";
import { BECAUSE_ROW } from "@/lib/home-defaults";
import { watchedSeeds } from "@/lib/home-seeds";
import { useT } from "@/lib/i18n";
import { loadMoreLikeThis } from "@/lib/recommendations";
import { useSettings } from "@/lib/settings";
import type { LibraryItem } from "@/lib/stremio";
import type { HomeRow } from "../home-types";

const FEWEST = 6;
const LOADED = new Map<string, Promise<Meta[]>>();

export function similarTo(seed: Meta, tmdbKey: string): Promise<Meta[]> {
  const at = `${seed.id}|${tmdbKey ? "tmdb" : ""}`;
  const known = LOADED.get(at);
  if (known) return known;
  const load = loadMoreLikeThis(seed, tmdbKey || null).catch(() => [] as Meta[]);
  LOADED.set(at, load);
  // Nothing found is often a connection that failed, so it is worth asking again later.
  void load.then((metas) => metas.length === 0 && LOADED.delete(at));
  return load;
}

/**
 * "Because you watched ...", from the last title watched that has enough to go with it. `listed`
 * keeps the row in "Customize home", empty; only `wanted` looks for titles to fill it.
 */
export function useBecauseRow(
  library: LibraryItem[],
  cwItems: LibraryItem[],
  { listed, wanted }: { listed: boolean; wanted: boolean },
): HomeRow[] {
  const t = useT();
  const { settings } = useSettings();
  const { tmdbKey } = settings;
  const seeds = useMemo(
    () =>
      wanted
        ? watchedSeeds(
            cwItems,
            library.filter((item) => !isCwDismissed(item)),
          )
        : [],
    [wanted, cwItems, library],
  );
  const seedKey = seeds.map((seed) => seed.id).join(",");
  const [found, setFound] = useState<{ seed: Meta; metas: Meta[] } | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      for (const seed of seeds) {
        const metas = await similarTo(seed, tmdbKey);
        if (!alive) return;
        if (metas.length < FEWEST) continue;
        setFound({ seed, metas });
        return;
      }
      setFound(null);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedKey, tmdbKey]);

  const similar = useMemo<Meta[]>(() => {
    if (!found) return [];
    const own = new Set([...cwItems, ...library].map((item) => item._id));
    return found.metas.filter((meta) => !own.has(meta.id));
  }, [found, cwItems, library]);
  const pool = useMemo(() => [{ metas: similar }], [similar]);
  const metas = useHideAnimeRows(pool)[0]?.metas;
  return useMemo(() => {
    if (!listed) return [];
    return [
      {
        key: BECAUSE_ROW,
        type: "movie",
        name: found
          ? t("studioHome.becauseYouWatched", { title: found.seed.name })
          : "Because you watched",
        metas: metas ?? [],
        page: 1,
        hasMore: false,
        noDedup: true,
      },
    ];
  }, [listed, found, metas, t]);
}
