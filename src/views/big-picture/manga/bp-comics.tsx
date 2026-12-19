import { useEffect, useMemo, useRef } from "react";
import { BookOpen, Puzzle, Search } from "lucide-react";
import { pushBigPicture } from "@/lib/big-picture";
import { FREE_COMICS_ID } from "@/lib/manga/comics/holds";
import { comicListing, shelfListing } from "@/lib/manga/comics/listing";
import { useComicShelf, useComicSources } from "@/lib/manga/comics/use-comics";
import type { MangaListing } from "@/lib/manga/directory";
import { onShelf, type MangaSource } from "@/lib/manga/sources";
import { useMangaFavorites } from "@/lib/manga-favorites";
import { CONTINUE_READING_LIMIT, useMangaProgressList } from "@/lib/manga-progress";
import { observe } from "@/lib/visibility";
import { BP_POSTER_COLUMNS, BpGrid } from "../bp-grid";
import { useBpNoTitle } from "../bp-focus-meta";
import { useBpT } from "../bp-i18n";
import { BpChip, BpChipRow } from "../bp-library-chips";
import { BP_ROW_TITLE } from "../bp-row-header";
import { BP_STUDIO_GAP, BpCoversLoading, NOTE } from "../extensions/bp-room";
import { BpsButton, BpsEmptyState, useBpStudio } from "../studio";
import { BpMangaCard, BpMangaRow } from "./bp-manga-card";
import { BpMangaHeader, BpSideChips } from "./bp-manga-header";
import { focusBpManga } from "./use-bp-manga";

const ICON = { size: 18, strokeWidth: 2.2 } as const;

const open = (listing: MangaListing) => pushBigPicture({ kind: "manga-title", listing });
const resume = (listing: MangaListing) =>
  pushBigPicture({ kind: "manga-title", listing, resume: true });
const toSources = () => pushBigPicture({ kind: "manga-sources" });

function Failed({ name, restoreKey, onRetry }: { name: string; restoreKey: string; onRetry: () => void }) {
  const t = useBpT();
  return (
    <div className="flex flex-col gap-[10px]">
      <p className={NOTE}>{t("No answer from {names}.", { names: name })}</p>
      <BpChipRow>
        <BpChip label={t("Try again")} restoreKey={restoreKey} onSelect={onRetry} />
      </BpChipRow>
    </div>
  );
}

/** The first titles of one source. A row with nothing in it keeps its number, so the cursor can pass. */
function SourceRow({ source, index }: { source: MangaSource; index: number }) {
  const { items, state, next } = useComicShelf(source.id);
  const listings = useMemo(() => items.slice(0, 48).map(comicListing), [items]);
  if (listings.length > 0)
    return (
      <BpMangaRow index={index} title={source.name} rowKey={`comics-${source.id}`}>
        {listings.map((listing) => (
          <BpMangaCard key={listing.key} listing={listing} row={source.id} onOpen={open} />
        ))}
      </BpMangaRow>
    );
  return (
    <div data-bp-rail-row={index} className="empty:hidden">
      {state === "failed" && (
        <Failed name={source.name} restoreKey={`comics-retry:${source.id}`} onRetry={next} />
      )}
    </div>
  );
}

/** The built-in library, going on as far as the cursor does. */
function FreeComics({ source }: { source: MangaSource }) {
  const t = useBpT();
  const studio = useBpStudio();
  const { items, more, state, next } = useComicShelf(source.id);
  const listings = useMemo(() => items.map(comicListing), [items]);
  const end = useRef<HTMLDivElement | null>(null);
  const near = useRef(false);
  const ask = useRef(next);
  ask.current = next;
  useEffect(() => {
    const el = end.current;
    if (!el) return;
    return observe(el, (visible) => {
      near.current = visible;
      if (visible) ask.current();
    });
  }, []);
  // A page that doesn't fill the screen leaves its end in sight, which says nothing by itself.
  useEffect(() => {
    if (near.current && more && items.length > 0) ask.current();
  }, [items.length, more]);
  return (
    <>
      <h2 className={`mt-[var(--bp-row-gap)] ${BP_ROW_TITLE}`}>{t(source.name)}</h2>
      {listings.length > 0 && (
        <BpGrid columns={BP_POSTER_COLUMNS} gap={studio ? BP_STUDIO_GAP : undefined}>
          {listings.map((listing) => (
            <BpMangaCard key={listing.key} listing={listing} row="free" fluid onOpen={open} />
          ))}
        </BpGrid>
      )}
      <div ref={end} className="h-px w-full" />
      {state === "loading" &&
        listings.length === 0 &&
        (studio ? (
          <BpCoversLoading columns={BP_POSTER_COLUMNS} />
        ) : (
          <p className={NOTE}>{t("Loading…")}</p>
        ))}
      {state === "failed" && (
        <Failed name={t(source.name)} restoreKey="comics-retry:free" onRetry={next} />
      )}
    </>
  );
}

/** The Comics side of the Manga page: what is being read, what is kept, and every comics source. */
export function BpComics() {
  useBpNoTitle();
  const t = useBpT();
  const studio = useBpStudio();
  const sources = useComicSources();
  const progress = useMangaProgressList();
  const favorites = useMangaFavorites();
  const own = sources.filter((source) => source.id !== FREE_COMICS_ID);
  const free = sources.find((source) => source.id === FREE_COMICS_ID);

  const reads = useMemo(
    () =>
      progress
        .filter((entry) => onShelf("comics", entry.id, entry.sourceId))
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, CONTINUE_READING_LIMIT)
        .map((entry) => ({ entry, listing: shelfListing(entry) })),
    // Switching a source to comics moves its titles here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [progress, sources],
  );
  const saved = useMemo(
    () =>
      [...favorites.items.values()]
        .filter((fav) => onShelf("comics", fav.id, fav.sourceId))
        .sort((a, b) => b.addedAt - a.addedAt)
        .map(shelfListing),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [favorites.items, sources],
  );
  const first = reads[0]?.listing ?? saved[0];
  useEffect(() => {
    if (first) focusBpManga(first);
    // Only to have a title up there before the ring reaches a card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first === undefined]);

  let rows = 0;
  const row = () => rows++;
  return (
    <div className="relative flex h-full flex-col pt-[var(--bp-page-top)]">
      <BpMangaHeader title={t("Comics")} />
      <div
        data-bp-scroll-y
        className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-[var(--bp-gutter)] pb-[var(--bp-hint-h)] pt-[14px] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div
          className={`flex flex-col ${
            studio ? "gap-[var(--bp-row-gap)]" : "gap-[clamp(12px,2vh,28px)]"
          }`}
        >
          <div data-bp-rail-row={row()}>
            <BpChipRow>
              <BpSideChips side="comics" />
              <BpChip
                label={t("Search")}
                icon={<Search {...ICON} />}
                restoreKey="manga:search"
                autofocus={reads.length === 0}
                onSelect={() => pushBigPicture({ kind: "manga-search" })}
              />
              <BpChip
                label={t("Sources")}
                icon={<Puzzle {...ICON} />}
                restoreKey="manga:sources"
                onSelect={toSources}
              />
            </BpChipRow>
          </div>
          {reads.length > 0 && (
            <BpMangaRow index={row()} title={t("Continue reading")} rowKey="comics-continue">
              {reads.map(({ entry, listing }, i) => (
                <BpMangaCard
                  key={entry.id}
                  listing={listing}
                  row="continue"
                  autofocus={i === 0}
                  caption={entry.chapterLabel}
                  progress={entry.totalPages > 0 ? entry.page / entry.totalPages : undefined}
                  onOpen={resume}
                />
              ))}
            </BpMangaRow>
          )}
          {saved.length > 0 && (
            <BpMangaRow index={row()} title={t("Saved comics")} rowKey="comics-saved">
              {saved.slice(0, 40).map((listing) => (
                <BpMangaCard key={listing.key} listing={listing} row="saved" onOpen={open} />
              ))}
            </BpMangaRow>
          )}
          {own.map((source) => (
            <SourceRow key={source.id} source={source} index={row()} />
          ))}
        </div>
        {free && <FreeComics source={free} />}
        {sources.length === 0 &&
          (studio ? (
            <BpsEmptyState
              icon={<BookOpen size={28} strokeWidth={1.8} />}
              title={t("No comics source is on.")}
              action={
                <BpsButton tone="primary" restoreKey="comics:sources" onSelect={toSources}>
                  {t("Manage sources")}
                </BpsButton>
              }
            />
          ) : (
            <div className="flex flex-col gap-[10px] pt-[14px]">
              <p className={NOTE}>{t("No comics source is on.")}</p>
              <BpChipRow>
                <BpChip
                  label={t("Manage sources")}
                  restoreKey="comics:sources"
                  onSelect={toSources}
                />
              </BpChipRow>
            </div>
          ))}
      </div>
    </div>
  );
}
