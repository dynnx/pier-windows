import { useEffect, useRef } from "react";
import { useMangaFavorites } from "@/lib/manga-favorites";
import {
  dropMangaProgress,
  listMangaProgress,
  placeMangaProgress,
  subscribeMangaProgress,
} from "@/lib/manga-progress";
import { installedPluginsSync } from "@/lib/manga/plugins";
import { linkedListing, linkListing } from "@/lib/manga/reading-links";
import { knownMangaSources } from "@/lib/manga/sources";
import { useProfiles } from "@/lib/profiles";
import { installedForPhone } from "@/lib/tv-link/phone-extensions";
import { noteChanges, removalKeys, type MangaShelf, type Removals } from "@/lib/tv-link/manga";

const REMOVALS_KEY = "harbor.tvlink.removals.v1.";
// Every page turned is a change, and a look goes through the whole library.
const LOOK_AFTER_MS = 1_000;

function readRemovals(pid: string): Removals {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(REMOVALS_KEY + pid) || "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Removals) : {};
  } catch {
    return {};
  }
}

function saveRemovals(pid: string, next: Removals): void {
  try {
    localStorage.setItem(REMOVALS_KEY + pid, JSON.stringify(next));
  } catch {
    /* the next sync tries again */
  }
}

export type WatchedShelf = MangaShelf & { subscribe: (notify: () => void) => () => void };

/** The followed manga and reading places of the open profile, and what was taken off them. */
export function useMangaShelf(): WatchedShelf {
  const { activeId } = useProfiles();
  const pid = activeId ?? "default";
  const favorites = useMangaFavorites();
  const latest = useRef({ pid, favorites });
  latest.current = { pid, favorites };
  // Follows live in React state, which a sync changes faster than it renders.
  const follows = useRef(favorites.items);
  follows.current = favorites.items;

  const made = useRef<{ shelf: WatchedShelf; look: () => void; soon: () => () => void } | null>(
    null,
  );
  made.current ??= (() => {
    const watchers = new Set<() => void>();
    let before: { pid: string; r: string[][]; f: string[][] } | null = null;
    let quiet = false;
    let timer = 0;

    const names = () => ({
      pid: latest.current.pid,
      r: shelf.reading().map((entry) => removalKeys(shelf, "r", entry.id)),
      f: shelf.follows().map((entry) => removalKeys(shelf, "f", entry.id)),
    });
    const look = (): void => {
      if (quiet) return;
      window.clearTimeout(timer);
      timer = 0;
      const last = before;
      const next = names();
      before = next;
      // Another profile's lists are not a change to these.
      if (!last || last.pid !== next.pid) return;
      for (const list of ["r", "f"] as const) {
        const removals = noteChanges(last[list], next[list], readRemovals(next.pid), Date.now());
        if (removals) saveRemovals(next.pid, removals);
      }
    };
    /** Taken off because another device did: that one knows when, and it is not now. */
    const quietly = (work: () => void): void => {
      look();
      quiet = true;
      try {
        work();
      } finally {
        quiet = false;
        before = names();
      }
    };

    const shelf: WatchedShelf = {
      reading: () => listMangaProgress(latest.current.pid),
      saveReading: (entries) => placeMangaProgress(latest.current.pid, entries),
      dropReading: (ids) => quietly(() => dropMangaProgress(latest.current.pid, ids)),
      follows: () => [...follows.current.values()],
      addFollows: (entries) => {
        if (!latest.current.favorites.change(entries)) return;
        follows.current = new Map([
          ...follows.current,
          ...entries.map((entry) => [entry.id, entry] as const),
        ]);
      },
      dropFollows: (entries) =>
        quietly(() => {
          const ids = entries.map((entry) => entry.id);
          if (!latest.current.favorites.change([], ids)) return;
          const next = new Map(follows.current);
          for (const id of ids) next.delete(id);
          follows.current = next;
        }),
      removals: () => {
        // What was taken off a moment ago counts as well.
        look();
        return readRemovals(latest.current.pid);
      },
      saveRemovals: (next) => saveRemovals(latest.current.pid, next),
      listing: linkedListing,
      link: linkListing,
      sources: () =>
        new Set([
          ...knownMangaSources().map((source) => source.id),
          ...installedPluginsSync().map((plugin) => plugin.id),
        ]),
      extensions: installedForPhone,
      subscribe: (notify) => {
        watchers.add(notify);
        return () => void watchers.delete(notify);
      },
    };
    return {
      shelf,
      look: () => {
        look();
        watchers.forEach((notify) => notify());
      },
      soon: () => {
        const stop = subscribeMangaProgress(() => {
          watchers.forEach((notify) => notify());
          if (!quiet) timer ||= window.setTimeout(look, LOOK_AFTER_MS);
        });
        return () => {
          stop();
          if (timer) look();
        };
      },
    };
  })();

  const { shelf, look, soon } = made.current;
  useEffect(() => soon(), [soon]);
  useEffect(() => look(), [look, pid, favorites.items]);
  return shelf;
}
