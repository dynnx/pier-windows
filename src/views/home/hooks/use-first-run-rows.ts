import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Meta } from "@/lib/cinemeta";
import { getVoteEntries, subscribePrefs } from "@/lib/feed/preferences";
import { watchAndLearn } from "@/lib/first-run/films";
import { learningOn } from "@/lib/first-run/learning";
import { mergeLoved } from "@/lib/first-run/loved";
import { LEARN_ROW, LOVED_ROW } from "@/lib/home-defaults";
import { useT } from "@/lib/i18n";
import { useActiveKid } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";
import type { LibraryItem } from "@/lib/stremio";
import type { HomeRow } from "../home-types";
import { similarTo } from "./use-because-row";

const SEEDS = 5;

/** The newest thumbs-up titles, as a key so the hook only reloads when they change. */
function lovedKey(): string {
  return getVoteEntries()
    .filter((entry) => entry.vote === "up" && entry.name)
    .sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0))
    .slice(0, SEEDS)
    .map((entry) => `${entry.type ?? "movie"}|${entry.id}|${entry.name}`)
    .join("\n");
}

/** "Because you loved these": titles like the ones given a thumbs up, each one only once. */
export function useLovedRow(library: LibraryItem[], { listed }: { listed: boolean }): HomeRow[] {
  const t = useT();
  const { tmdbKey } = useSettings().settings;
  const key = useSyncExternalStore(subscribePrefs, lovedKey, lovedKey);
  const seeds = useMemo<Meta[]>(
    () =>
      key
        ? key.split("\n").map((line) => {
            const [type, id, ...name] = line.split("|");
            return { id, type: type === "series" ? "series" : "movie", name: name.join("|") };
          })
        : [],
    [key],
  );
  const [lists, setLists] = useState<Meta[][]>([]);
  useEffect(() => {
    if (!listed || !seeds.length) return setLists([]);
    let alive = true;
    void Promise.all(seeds.map((seed) => similarTo(seed, tmdbKey))).then((found) => {
      if (alive) setLists(found);
    });
    return () => {
      alive = false;
    };
  }, [listed, seeds, tmdbKey]);

  return useMemo(() => {
    if (!listed || !seeds.length) return [];
    const leaveOut = [...seeds.map((seed) => seed.id), ...library.map((item) => item._id)];
    return [
      {
        key: LOVED_ROW,
        type: "movie",
        name: t("Because you loved these"),
        metas: mergeLoved(lists, leaveOut),
        page: 1,
        hasMore: false,
        noDedup: true,
      },
    ];
  }, [listed, seeds, lists, library, t]);
}

/** "Watch and learn": only while Subling is on in the player, and never for a kid. */
export function useLearnRow({ listed }: { listed: boolean }): HomeRow[] {
  const t = useT();
  const { settings } = useSettings();
  const kid = !!useActiveKid();
  const on = listed && learningOn(settings, kid);
  const learning = settings.sublingTv.learning;
  const native = settings.uiLanguage;
  return useMemo(() => {
    if (!on) return [];
    return [
      {
        key: LEARN_ROW,
        type: "movie",
        name: t("Watch and learn"),
        metas: watchAndLearn(learning, native),
        page: 1,
        hasMore: false,
        noDedup: true,
        shape: "wide",
      },
    ];
  }, [on, learning, native, t]);
}
