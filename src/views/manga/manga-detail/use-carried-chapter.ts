import { useEffect, useRef, useState } from "react";
import {
  carriedChapter,
  carriedStart,
  dropCarriedChapter,
  subscribeCarriedChapter,
  type CarriedStart,
} from "@/lib/manga/carried-chapter";
import type { MangaChapter } from "@/lib/manga/model";
import { chapterPages } from "@/lib/manga/api";
import { carriedPage } from "@/lib/manga/source-match";

/** How long a source may take to say how many pages its copy has. */
const PAGES_MS = 8_000;

/** Opens the chapter another device sent for this title, at the page it was left on there. */
export function useCarriedChapter({
  mangaId,
  shown,
  all,
  looking,
  ready,
  open,
}: {
  mangaId: string;
  /** The chapters of the source the page is on. */
  shown: MangaChapter[];
  all: MangaChapter[];
  /** Some sources have yet to answer. */
  looking: boolean;
  /** The page has settled on a source. */
  ready: boolean;
  open: (start: CarriedStart, page: number) => void;
}): void {
  const [sent, setSent] = useState(0);
  const openRef = useRef(open);
  openRef.current = open;
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, [mangaId]);
  useEffect(
    () => subscribeCarriedChapter((id) => id === mangaId && setSent((n) => n + 1)),
    [mangaId],
  );

  const title = useRef(mangaId);
  useEffect(() => {
    // Right after a change of title the chapters are still the last one's.
    const changed = title.current !== mangaId;
    title.current = mangaId;
    const carried = changed ? null : carriedChapter(mangaId);
    if (!carried || (!ready && looking)) return;
    const { place, onMissing } = carried;
    const start = carriedStart(place, shown, all);
    if (!start) {
      if (looking) return;
      dropCarriedChapter();
      onMissing?.();
      return;
    }
    dropCarriedChapter();
    const page = start.next ? 0 : Math.max(0, place.page - 1);
    if (start.same || page === 0) {
      openRef.current(start, page);
      return;
    }
    // Another source's copy may be cut into a different number of pages.
    let timer = 0;
    const late = new Promise<string[]>((done) => {
      timer = window.setTimeout(() => done([]), PAGES_MS);
    });
    void Promise.race([chapterPages(start.chapters[start.index].id).catch(() => []), late]).then(
      (pages) => {
        window.clearTimeout(timer);
        if (!alive.current) return;
        openRef.current(
          start,
          pages.length > 0 ? carriedPage(page, place.totalPages, pages.length) : page,
        );
      },
    );
  }, [mangaId, shown, all, looking, ready, sent]);
}
