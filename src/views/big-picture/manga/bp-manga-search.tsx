import { Search, WifiOff } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { isAndroid } from "@/lib/platform";
import { pushBigPicture } from "@/lib/big-picture";
import { comicListing } from "@/lib/manga/comics/listing";
import type { ComicAnswer } from "@/lib/manga/comics/search-comics";
import { useComicSearch, useReadingSide } from "@/lib/manga/comics/use-comics";
import type { MangaListing } from "@/lib/manga/directory";
import { searchCatalogue } from "@/lib/manga/search-catalogue";
import { BP_POSTER_COLUMNS, BpGrid, BpGridScroller } from "../bp-grid";
import { useBpT } from "../bp-i18n";
import { BpKeyboardSheet } from "../bp-keyboard-sheet";
import { BpSearchField } from "../search/bp-search-input";
import { markBpInteracted, setBpFocus } from "../use-bp-focus";
import { BP_STUDIO_GAP, BpCoversLoading, NOTE } from "../extensions/bp-room";
import { BpsEmptyState, useBpStudio } from "../studio";
import { BpMangaCard } from "./bp-manga-card";

const TYPING_MS = 350;

// Back from a title lands on the same results.
const last: { query: string; items: MangaListing[] } = { query: "", items: [] };
const lastComics: { query: string; answers: ComicAnswer[] } = { query: "", answers: [] };

const open = (listing: MangaListing) => pushBigPicture({ kind: "manga-title", listing });

export function BpMangaSearch() {
  return useReadingSide() === "comics" ? <ComicSearch /> : <CatalogueSearch />;
}

function CatalogueSearch() {
  const t = useBpT();
  const [query, setQuery] = useState(last.query);
  const [items, setItems] = useState(last.items);
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">(
    last.items.length > 0 ? "done" : "idle",
  );

  useEffect(() => {
    const asked = query.trim();
    if (asked === last.query && last.items.length > 0) return;
    if (asked.length < 2) {
      setItems([]);
      setState("idle");
      return;
    }
    let stopped = false;
    setState("busy");
    const timer = window.setTimeout(() => {
      void searchCatalogue(asked, (merged) => {
        if (stopped) return;
        last.query = asked;
        last.items = merged;
        setItems(merged);
      }).then(({ failed }) => {
        if (!stopped) setState(failed && last.items.length === 0 ? "failed" : "done");
      });
    }, TYPING_MS);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const message =
    state === "idle"
      ? t("Search by name, in English or Japanese.")
      : state === "busy"
        ? t("Searching…")
        : state === "failed"
          ? t("The search didn't go through. Check the connection and try again.")
          : t("Nothing found for “{query}”.", { query: query.trim() });

  return (
    <SearchPage
      query={query}
      setQuery={setQuery}
      placeholder="Search manga"
      empty={items.length === 0}
      busy={state === "busy"}
      failed={state === "failed"}
      message={message}
    >
      {items.map((listing) => (
        <BpMangaCard key={listing.key} listing={listing} row="search" fluid onOpen={open} />
      ))}
    </SearchPage>
  );
}

/** Every comics source at once, each title with the name of the source that has it. */
function ComicSearch() {
  const t = useBpT();
  const [query, setQuery] = useState(lastComics.query);
  const { answers, asking } = useComicSearch(query);
  const asked = query.trim();
  const fresh = !!answers && answers.length > 0;
  useEffect(() => {
    if (fresh && !asking) Object.assign(lastComics, { query: asked, answers });
  }, [fresh, asking, asked, answers]);
  const shown = fresh ? answers : asked && asked === lastComics.query ? lastComics.answers : [];
  const found = useMemo(
    () =>
      shown.flatMap(({ source, items }) =>
        items.map((one) => ({ listing: comicListing(one), source: source.name })),
      ),
    [shown],
  );
  const failed = shown.filter((one) => one.state === "failed").map((one) => t(one.source.name));
  const noAnswer = failed.length > 0 && t("No answer from {names}.", { names: failed.join(", ") });

  return (
    <SearchPage
      query={query}
      setQuery={setQuery}
      placeholder="Search comics"
      empty={found.length === 0}
      busy={asking}
      failed={!!noAnswer}
      message={
        !asked ? "" : asking ? t("Searching…") : noAnswer ? noAnswer : t("No comics found")
      }
      foot={noAnswer || undefined}
    >
      {found.map(({ listing, source }) => (
        <BpMangaCard
          key={listing.key}
          listing={listing}
          row="search"
          caption={t(source)}
          fluid
          onOpen={open}
        />
      ))}
    </SearchPage>
  );
}

function SearchPage({
  query,
  setQuery,
  placeholder,
  empty,
  busy,
  failed,
  message,
  foot,
  children,
}: {
  query: string;
  setQuery: (next: string | ((held: string) => string)) => void;
  placeholder: string;
  empty: boolean;
  busy: boolean;
  failed: boolean;
  /** Stands in for the results while there are none. */
  message: string;
  foot?: string;
  children: ReactNode;
}) {
  const studio = useBpStudio();
  const [typing, setTyping] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const startTyping = useCallback(() => {
    markBpInteracted();
    setTyping(true);
    if (isAndroid()) inputRef.current?.focus();
  }, []);
  const stopTyping = useCallback(() => {
    setTyping(false);
    setBpFocus(inputRef.current, { silent: true });
  }, []);

  return (
    <div className="relative flex h-full flex-col gap-[clamp(11px,1.4vh,22px)] px-[var(--bp-gutter)] pt-[var(--bp-page-top)]">
      <BpSearchField
        query={query}
        onQuery={setQuery}
        typing={typing}
        onStartTyping={startTyping}
        inputRef={inputRef}
        placeholder={placeholder}
        phone={false}
      />
      <BpGridScroller>
        {!empty ? (
          <>
            <BpGrid columns={BP_POSTER_COLUMNS} gap={studio ? BP_STUDIO_GAP : undefined}>
              {children}
            </BpGrid>
            {foot && <p className={NOTE}>{foot}</p>}
          </>
        ) : studio && busy ? (
          <BpCoversLoading columns={BP_POSTER_COLUMNS} />
        ) : !message ? null : studio ? (
          <BpsEmptyState
            icon={
              failed ? (
                <WifiOff size={28} strokeWidth={1.8} />
              ) : (
                <Search size={28} strokeWidth={1.8} />
              )
            }
            title={message}
          />
        ) : (
          <p className="py-[12vh] text-center text-[clamp(13.5px,1.95vh,22px)] font-medium text-ink-subtle">
            {message}
          </p>
        )}
      </BpGridScroller>
      {!isAndroid() && (
        <BpKeyboardSheet
          open={typing}
          onChar={(c) => setQuery((q) => q + c)}
          onBackspace={() => setQuery((q) => q.slice(0, -1))}
          onClear={() => setQuery("")}
          onDone={stopTyping}
        />
      )}
    </div>
  );
}
