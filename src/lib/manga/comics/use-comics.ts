import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { comicProviders, comicSources, subscribeMangaSources, type MangaSource } from "../sources";
import { MANGA_PAGE, type MangaSummary } from "../types";
import { askComics, searchComics, type ComicAnswer } from "./search-comics";

export type ReadingSide = "manga" | "comics";

const SIDE_KEY = "harbor.manga.side.v1";
const SEARCH_WAIT_MS = 350;

const sideListeners = new Set<() => void>();
let side: ReadingSide | null = null;

export function readingSide(): ReadingSide {
  if (!side) {
    try {
      side = localStorage.getItem(SIDE_KEY) === "comics" ? "comics" : "manga";
    } catch {
      side = "manga";
    }
  }
  return side;
}

export function setReadingSide(next: ReadingSide): void {
  if (readingSide() === next) return;
  side = next;
  try {
    localStorage.setItem(SIDE_KEY, next);
  } catch {
    // It still counts until the app closes.
  }
  for (const listener of sideListeners) listener();
}

const subscribeSide = (listener: () => void) => {
  sideListeners.add(listener);
  return () => {
    sideListeners.delete(listener);
  };
};

/** Manga or comics, as last chosen on this device. */
export const useReadingSide = (): ReadingSide => useSyncExternalStore(subscribeSide, readingSide);

export function useComicSources(): MangaSource[] {
  const [sources, setSources] = useState(comicSources);
  useEffect(() => {
    const update = () =>
      setSources((held) => {
        const next = comicSources();
        const same =
          held.length === next.length &&
          held.every((one, i) => one.id === next[i].id && one.name === next[i].name);
        return same ? held : next;
      });
    update();
    return subscribeMangaSources(update);
  }, []);
  return sources;
}

/** Every comics source's answer to a search, as they come. Null when nothing is searched for. */
export function useComicSearch(text: string): { answers: ComicAnswer[] | null; asking: boolean } {
  const query = text.trim();
  const sources = useComicSources();
  const [held, setHeld] = useState<{ query: string; answers: ComicAnswer[] } | null>(null);
  useEffect(() => {
    if (!query) return;
    const stop = new AbortController();
    const timer = setTimeout(
      () => void searchComics(query, (answers) => setHeld({ query, answers }), stop.signal),
      SEARCH_WAIT_MS,
    );
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [query, sources]);
  if (!query) return { answers: null, asking: false };
  if (held?.query !== query) return { answers: [], asking: true };
  return { answers: held.answers, asking: held.answers.some((one) => one.state === "asking") };
}

type Shelf = { items: MangaSummary[]; pages: number; more: boolean; state: "idle" | "loading" | "failed" };
const EMPTY: Shelf = { items: [], pages: 0, more: true, state: "idle" };
/** Kept while the app is open, so coming back from a title starts where it was left. */
const shelves = new Map<string, Shelf>();

/** One comics source's own list, page by page. */
export function useComicShelf(sourceId: string): Shelf & { next: () => void } {
  const [shelf, setShelf] = useState<Shelf>(() => shelves.get(sourceId) ?? EMPTY);
  const busy = useRef(false);
  const shown = useRef(true);
  const next = useCallback(async () => {
    const held = shelves.get(sourceId) ?? EMPTY;
    if (busy.current || !held.more) return;
    const found = comicProviders().find(({ source }) => source.id === sourceId);
    if (!found) return;
    busy.current = true;
    setShelf({ ...held, state: "loading" });
    let after: Shelf;
    try {
      const items = await askComics(found.source, found.provider, (one) =>
        one.popular(held.pages * MANGA_PAGE),
      );
      const here = new Set(held.items.map((one) => one.id));
      const fresh = items.filter((one) => !here.has(one.id));
      after = {
        items: [...held.items, ...fresh],
        pages: held.pages + 1,
        more: fresh.length > 0,
        state: "idle",
      };
      shelves.set(sourceId, after);
    } catch {
      after = { ...held, state: "failed" };
    }
    busy.current = false;
    if (shown.current) setShelf(after);
  }, [sourceId]);
  useEffect(() => {
    shown.current = true;
    if (!shelves.has(sourceId)) void next();
    return () => {
      shown.current = false;
    };
  }, [sourceId, next]);
  return { ...shelf, next: () => void next() };
}
