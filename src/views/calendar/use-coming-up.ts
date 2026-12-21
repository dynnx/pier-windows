import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { chapterItems, gameItems, mergeComingUp } from "@/lib/calendar-coming-up";
import type { CalendarItem } from "@/lib/calendar-core";
import { gameReleaseCalendar } from "@/lib/games/release-calendar";
import type { GameSummary } from "@/lib/games/types";
import { useT } from "@/lib/i18n";
import { readUpdates, subscribeUpdates, unreadOf } from "@/lib/manga/new-chapters";
import { useMangaFavorites } from "@/lib/manga-favorites";
import { readMangaChapterSet, useMangaProgressList } from "@/lib/manga-progress";
import { useProfiles } from "@/lib/profiles";
import { useOptionalGameAccess } from "../games/game-access";
import { useSavedGameReleases } from "../games/use-saved-game-releases";

const NO_GAMES: GameSummary[] = [];
const GAMES_CHECKED = 60;

/** Adds saved games and new chapters to the episodes and movies already loaded. */
export function useComingUp({
  enabled,
  active,
  gamesAllowed,
  items,
  year,
  month,
}: {
  enabled: boolean;
  active: boolean;
  gamesAllowed: boolean;
  items: CalendarItem[];
  year: number;
  month: number;
}) {
  const t = useT();
  const access = useOptionalGameAccess();
  const games = enabled && gamesAllowed && access ? access.saved : NO_GAMES;
  const releases = useSavedGameReleases(games, enabled && active);
  const { checked, loading, more } = releases;
  useEffect(() => {
    if (!loading && checked > 0 && checked < Math.min(games.length, GAMES_CHECKED)) more();
    // `more` is new on every render; the counts say when there is another batch to ask for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, checked, games.length]);

  const { activeId } = useProfiles();
  const pid = activeId ?? "default";
  const progress = useMangaProgressList();
  const { items: favorites } = useMangaFavorites();
  const raw = useSyncExternalStore(subscribeUpdates, () =>
    localStorage.getItem(`harbor.manga.updates.v1.${pid}`),
  );
  const chapters = useMemo(() => {
    if (!enabled) return [];
    const waiting = readUpdates(pid).updates.flatMap((update) => {
      const place = progress.find((entry) => entry.id === update.id);
      if (!place && !favorites.has(update.id)) return [];
      const numbers = unreadOf(update, readMangaChapterSet(pid, update.id), place).map((c) => c.n);
      return [{ ...update, numbers }];
    });
    return chapterItems(waiting, (numbers) =>
      numbers.length === 1
        ? t("Chapter {n}", { n: numbers[0] })
        : t("Chapters {from} to {to}", { from: numbers[0], to: numbers[numbers.length - 1] }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, raw, pid, progress, favorites, t]);

  const all = useMemo(() => {
    if (!enabled) return items;
    const { days } = gameReleaseCalendar(games, releases.results, year, month);
    return mergeComingUp([items, gameItems(days), chapters]);
  }, [enabled, items, games, releases.results, year, month, chapters]);

  const openGame = useCallback(
    (id: string) => {
      const game = games.find((entry) => entry.id === id);
      if (game) access?.navigate({ game });
    },
    [games, access],
  );

  return { items: all, loading: enabled && loading, openGame };
}
