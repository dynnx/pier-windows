import { ArrowUpDown, Bookmark, LayoutGrid, List, SearchX, SlidersHorizontal } from "lucide-react";
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { VirtualGrid } from "@/components/virtual-grid";
import {
  Button,
  Chip,
  EmptyState,
  IconButton,
  LetterScrubber,
  MenuItem,
  MenuSeparator,
  Popover,
  SearchField,
  SegmentedPills,
  Skeleton,
} from "@/components/studio";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import type { Meta } from "@/lib/cinemeta";
import { WatchlistCard } from "../watchlist-card";
import type { TypeKey } from "../shared";

export type StudioStatus = "any" | "unfinished" | "finished";
export type StudioLayout = "grid" | "list";

type Entry = { meta: Meta; key: string; stremioId?: string; localId?: string };

const LAYOUT_KEY = "harbor.library.layout";
const GAP_X = 18;
const GAP_Y = 34;
const ROW_GAP = 2;

function readLayout(): StudioLayout {
  try {
    return localStorage.getItem(LAYOUT_KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

/** The scrubber letter a title files under: A to Z, everything else under "#". */
export function letterOf(name: string | undefined): string {
  const first = (name ?? "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .charAt(0)
    .toUpperCase();
  return first >= "A" && first <= "Z" ? first : "#";
}

/**
 * The Studio Titles tab: one quiet chip row (Watch / Read / Listen, kind, status, filters),
 * search, sort and layout on the right, then the poster grid with a letter scrubber.
 * Every filter maps onto the state WatchlistTab already owns.
 */
export function StudioTitles<T extends Entry>({
  mode,
  hasAny,
  loading,
  groups,
  type,
  setType,
  query,
  setQuery,
  counts,
  status,
  setStatus,
  flat,
  toggleFlat,
  subtitle,
  emptyDescription,
  onRemove,
  onRemoveLocal,
  onOpenAudiobooks,
  scrollRef,
}: {
  mode: "library" | "watchlist";
  hasAny: boolean;
  loading: boolean;
  groups: Array<{ label: string; items: T[] }>;
  type: TypeKey;
  setType: (type: TypeKey) => void;
  query: string;
  setQuery: (query: string) => void;
  counts: { all: number; movie: number; series: number };
  status: StudioStatus;
  setStatus: (status: StudioStatus) => void;
  flat: boolean;
  toggleFlat: () => void;
  subtitle: string;
  emptyDescription: ReactNode;
  onRemove?: (stremioId: string) => void;
  onRemoveLocal?: (localId: string) => void;
  onOpenAudiobooks?: () => void;
  scrollRef?: RefObject<HTMLElement | null>;
}) {
  const t = useT();
  const { settings, update } = useSettings();
  const [layout, setLayoutState] = useState<StudioLayout>(readLayout);
  const setLayout = (next: StudioLayout) => {
    setLayoutState(next);
    try {
      localStorage.setItem(LAYOUT_KEY, next);
    } catch {}
  };
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const filtered = type !== "all" || status !== "any" || query.trim() !== "";
  const clearFilters = () => {
    setType("all");
    setStatus("any");
    setQuery("");
  };

  // Once the inline toolbar scrolls under the top bar, a compact copy docks into the bar's row.
  const toolbarWrapRef = useRef<HTMLDivElement>(null);
  const [dock, setDock] = useState<Element | null>(null);
  useEffect(() => {
    const wrap = toolbarWrapRef.current;
    if (!wrap || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const rect = entry.boundingClientRect;
        // A hidden (parked) layer measures zero; never dock from it.
        const above =
          rect.height > 0 && !entry.isIntersecting && rect.top < (entry.rootBounds?.top ?? 44);
        setDock(above ? document.querySelector("[data-studio-topbar-slot]") : null);
      },
      { rootMargin: "-44px 0px 0px 0px", threshold: 0 },
    );
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  const body = loading ? (
    <TitlesSkeleton layout={layout} />
  ) : !hasAny ? (
    <EmptyState
      icon={<Bookmark size={22} strokeWidth={1.8} />}
      title={t("Nothing here yet")}
      description={emptyDescription}
      className="py-24"
    />
  ) : total === 0 ? (
    <EmptyState
      icon={<SearchX size={22} strokeWidth={1.8} />}
      title={t("No matches for these filters.")}
      action={
        filtered ? (
          <Button variant="secondary" size="sm" onClick={clearFilters}>
            {t("Clear filters")}
          </Button>
        ) : undefined
      }
      className="py-24"
    />
  ) : (
    <TitlesGrid
      groups={groups}
      layout={layout}
      scrubber={settings.librarySort === "title"}
      onRemove={onRemove}
      onRemoveLocal={onRemoveLocal}
      scrollRef={scrollRef}
    />
  );

  const toolbarProps: ToolbarProps = {
    mode,
    type,
    setType,
    query,
    setQuery,
    counts,
    status,
    setStatus,
    flat,
    toggleFlat,
    layout,
    setLayout,
    onOpenAudiobooks,
    sort: settings.librarySort,
    setSort: (librarySort) => update({ librarySort }),
    savedOnly: settings.libraryBookmarkedOnly,
    setSavedOnly: (libraryBookmarkedOnly) => update({ libraryBookmarkedOnly }),
  };

  return (
    <section className="flex flex-col">
      <div ref={toolbarWrapRef}>
        <Toolbar {...toolbarProps} />
      </div>
      {dock && createPortal(<Toolbar {...toolbarProps} compact />, dock)}
      {subtitle && <p className="mb-4 text-[12px] text-ink-subtle">{subtitle}</p>}
      {body}
    </section>
  );
}

type ToolbarProps = {
  mode: "library" | "watchlist";
  type: TypeKey;
  setType: (type: TypeKey) => void;
  query: string;
  setQuery: (query: string) => void;
  counts: { all: number; movie: number; series: number };
  status: StudioStatus;
  setStatus: (status: StudioStatus) => void;
  flat: boolean;
  toggleFlat: () => void;
  layout: StudioLayout;
  setLayout: (layout: StudioLayout) => void;
  onOpenAudiobooks?: () => void;
  sort: "recent" | "title" | "year";
  setSort: (sort: "recent" | "title" | "year") => void;
  savedOnly: boolean;
  setSavedOnly: (on: boolean) => void;
};

function Toolbar({
  mode,
  type,
  setType,
  query,
  setQuery,
  counts,
  status,
  setStatus,
  flat,
  toggleFlat,
  layout,
  setLayout,
  onOpenAudiobooks,
  sort,
  setSort,
  savedOnly,
  setSavedOnly,
  compact = false,
}: ToolbarProps & { compact?: boolean }) {
  const t = useT();
  const { setView } = useView();
  const mediumRef = useRef<HTMLSpanElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);
  const filtersRef = useRef<HTMLSpanElement>(null);
  const sortRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<null | "read" | "listen" | "status" | "filters" | "sort">(null);
  const close = () => setMenu(null);

  const sortLabels: Record<"recent" | "title" | "year", string> = {
    recent: t("Recently added"),
    title: t("Title, A to Z"),
    year: t("Release year"),
  };
  const statusLabels: Record<StudioStatus, string> = {
    any: t("Any status"),
    unfinished: t("Not finished"),
    finished: t("Finished"),
  };
  const kinds: Array<{ id: "movie" | "series"; label: string; count: number }> = [
    { id: "movie", label: t("Movies"), count: counts.movie },
    { id: "series", label: t("Shows"), count: counts.series },
  ];

  return (
    <div
      data-studio-library-toolbar={compact ? "docked" : ""}
      className={
        compact
          ? "pointer-events-auto flex h-full min-w-0 flex-1 items-center gap-2 overflow-x-auto px-3 [scrollbar-width:none] animate-in fade-in slide-in-from-bottom-1 duration-150 motion-reduce:animate-none"
          : "-mx-[var(--studio-page-x)] mb-3 flex flex-wrap items-center gap-x-2 gap-y-2 px-[var(--studio-page-x)] py-3"
      }
    >
      <span ref={mediumRef} className="inline-flex">
        <SegmentedPills
          size="sm"
          label={t("Media")}
          value="watch"
          onChange={(id) => {
            if (id === "read") setMenu("read");
            else if (id === "listen") setMenu("listen");
          }}
          options={[
            { id: "watch", label: t("Watch") },
            { id: "read", label: t("Read") },
            { id: "listen", label: t("Listen") },
          ]}
        />
      </span>
      <Popover anchorRef={mediumRef} open={menu === "read"} onClose={close} width={200}>
        <MenuItem
          label={t("Manga")}
          onSelect={() => {
            close();
            setView("manga");
          }}
        />
        <MenuItem
          label={t("Books")}
          onSelect={() => {
            close();
            setView("ebook");
          }}
        />
      </Popover>
      <Popover anchorRef={mediumRef} open={menu === "listen"} onClose={close} width={200}>
        <MenuItem
          label={t("Music")}
          onSelect={() => {
            close();
            setView("music");
          }}
        />
        {onOpenAudiobooks && (
          <MenuItem
            label={t("Audiobooks")}
            onSelect={() => {
              close();
              onOpenAudiobooks();
            }}
          />
        )}
      </Popover>

      <span aria-hidden className="mx-1.5 h-5 w-px bg-edge" />

      {kinds.map((kind) => (
        <Chip
          key={kind.id}
          label={kind.label}
          selected={type === kind.id}
          onClick={() => setType(type === kind.id ? "all" : kind.id)}
          className={kind.count === 0 && type !== kind.id ? "opacity-50" : ""}
        />
      ))}

      {mode === "library" && (
        <span ref={statusRef} className="inline-flex">
          <Chip
            menu
            label={statusLabels[status]}
            selected={status !== "any"}
            onClick={() => setMenu(menu === "status" ? null : "status")}
          />
        </span>
      )}
      <Popover anchorRef={statusRef} open={menu === "status"} onClose={close} width={200}>
        {(["any", "unfinished", "finished"] as const).map((id) => (
          <MenuItem
            key={id}
            label={statusLabels[id]}
            checked={status === id}
            onSelect={() => {
              setStatus(id);
              close();
            }}
          />
        ))}
      </Popover>

      <span ref={filtersRef} className="inline-flex">
        <Chip
          icon={<SlidersHorizontal size={14} strokeWidth={2} aria-hidden />}
          label={t("Filters")}
          onClick={() => setMenu(menu === "filters" ? null : "filters")}
        />
      </span>
      <Popover anchorRef={filtersRef} open={menu === "filters"} onClose={close} width={280}>
        <MenuItem
          label={t("Watchlist shows only saved titles")}
          checked={savedOnly}
          onSelect={() => setSavedOnly(!savedOnly)}
        />
        {sort === "recent" && (
          <>
            <MenuSeparator />
            <MenuItem label={t("Grouped")} checked={!flat} onSelect={() => flat && toggleFlat()} />
            <MenuItem label={t("One list")} checked={flat} onSelect={() => !flat && toggleFlat()} />
          </>
        )}
      </Popover>

      <div
        className={`ms-auto flex items-center justify-end gap-1.5 ${compact ? "" : "min-w-0 flex-[1_1_340px]"}`}
      >
        <SearchField
          size="sm"
          value={query}
          onChange={setQuery}
          placeholder={compact ? t("Search titles") : t("Search")}
          className={compact ? "w-56" : "w-56 min-w-0 shrink"}
        />
        <button
          ref={sortRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={menu === "sort"}
          onClick={() => setMenu(menu === "sort" ? null : "sort")}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-medium text-ink-muted transition-colors duration-150 hover:bg-[var(--studio-hover)] hover:text-ink"
        >
          <ArrowUpDown size={14} strokeWidth={2} aria-hidden />
          {sortLabels[sort]}
        </button>
        <Popover anchorRef={sortRef} open={menu === "sort"} onClose={close} width={210}>
          {(["recent", "title", "year"] as const).map((id) => (
            <MenuItem
              key={id}
              label={sortLabels[id]}
              checked={sort === id}
              onSelect={() => {
                setSort(id);
                close();
              }}
            />
          ))}
        </Popover>
        <div className="flex items-center">
          <IconButton
            size="sm"
            label={t("Grid view")}
            aria-pressed={layout === "grid"}
            icon={<LayoutGrid size={15} strokeWidth={2} />}
            onClick={() => setLayout("grid")}
            className={layout === "grid" ? "text-ink" : "text-ink-subtle"}
          />
          <IconButton
            size="sm"
            label={t("List view")}
            aria-pressed={layout === "list"}
            icon={<List size={16} strokeWidth={2} />}
            onClick={() => setLayout("list")}
            className={layout === "list" ? "text-ink" : "text-ink-subtle"}
          />
        </div>
      </div>
    </div>
  );
}

function TitlesGrid<T extends Entry>({
  groups,
  layout,
  scrubber,
  onRemove,
  onRemoveLocal,
  scrollRef,
}: {
  groups: Array<{ label: string; items: T[] }>;
  layout: StudioLayout;
  scrubber: boolean;
  onRemove?: (stremioId: string) => void;
  onRemoveLocal?: (localId: string) => void;
  scrollRef?: RefObject<HTMLElement | null>;
}) {
  const t = useT();
  const { settings } = useSettings();
  const scale = settings.posterScale || 1;
  const minColumnWidth = layout === "list" ? 100_000 : Math.round(158 * scale);
  const gapY = layout === "list" ? ROW_GAP : GAP_Y;
  const estimateRowHeight = layout === "list" ? 64 : Math.round(158 * scale * 1.5 + 46);
  const wrapRef = useRef<HTMLDivElement>(null);
  const single = groups.length === 1;
  const items = single ? groups[0].items : null;

  const renderCard = (it: T) => (
    <StudioGroupedCard
      meta={it.meta}
      stremioId={it.stremioId}
      localId={it.localId}
      layout={layout === "list" ? "row" : "grid"}
      onRemove={onRemove}
      onRemoveLocal={onRemoveLocal}
    />
  );
  const grid = (list: T[]) =>
    scrollRef ? (
      <VirtualGrid
        items={list}
        scrollRef={scrollRef}
        minColumnWidth={minColumnWidth}
        gapX={GAP_X}
        gapY={gapY}
        estimateRowHeight={estimateRowHeight}
        getKey={(it) => it.key}
        renderItem={renderCard}
      />
    ) : (
      <div
        className="grid"
        style={{
          gridTemplateColumns:
            layout === "list" ? "1fr" : `repeat(auto-fill, minmax(${minColumnWidth}px, 1fr))`,
          columnGap: GAP_X,
          rowGap: gapY,
        }}
      >
        {list.map((it) => (
          <div key={it.key}>{renderCard(it)}</div>
        ))}
      </div>
    );

  return (
    <div className="studio-anim-fade-in relative flex items-start">
      <div ref={wrapRef} className="min-w-0 flex-1">
        {single
          ? grid(groups[0].items)
          : groups.map((g) => (
              <div key={g.label} className="mb-[var(--studio-row-gap)]">
                <h3 className="mb-3.5 flex items-baseline gap-2 text-[15px] font-semibold text-ink">
                  {t(g.label)}
                  <span className="text-[13px] font-normal text-ink-subtle">{g.items.length}</span>
                </h3>
                {grid(g.items)}
              </div>
            ))}
      </div>
      {scrubber && items && scrollRef && (
        <TitleScrubber
          items={items}
          wrapRef={wrapRef}
          scrollRef={scrollRef}
          minColumnWidth={minColumnWidth}
          gapY={gapY}
        />
      )}
    </div>
  );
}

/**
 * Jumps the virtual grid to the first title under a letter. Rows share one height, so a
 * rendered row gives the stride without asking the virtualizer.
 */
function TitleScrubber<T extends Entry>({
  items,
  wrapRef,
  scrollRef,
  minColumnWidth,
  gapY,
}: {
  items: T[];
  wrapRef: RefObject<HTMLDivElement | null>;
  scrollRef: RefObject<HTMLElement | null>;
  minColumnWidth: number;
  gapY: number;
}) {
  const letters = useMemo(() => items.map((it) => letterOf(it.meta.name)), [items]);
  const available = useMemo(() => new Set(letters), [letters]);
  const [active, setActive] = useState<string | null>(null);

  const geometry = useCallback(() => {
    const wrap = wrapRef.current;
    const scroller = scrollRef.current;
    const row = wrap?.querySelector<HTMLElement>("[data-index]");
    if (!wrap || !scroller || !row) return null;
    const width = row.clientWidth;
    const cols = Math.max(1, Math.floor((width + GAP_X) / (minColumnWidth + GAP_X)));
    const stride = row.offsetHeight + gapY;
    const top =
      wrap.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    // The top bar (with the docked filter toolbar inside it) covers the top of the scroller.
    const covered = 44;
    return { scroller, cols, stride, top, covered };
  }, [wrapRef, scrollRef, minColumnWidth, gapY]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const g = geometry();
      if (!g) return;
      const row = Math.max(0, Math.floor((g.scroller.scrollTop + g.covered - g.top) / g.stride));
      setActive(letters[Math.min(letters.length - 1, row * g.cols)] ?? null);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", onScroll);
    };
  }, [scrollRef, geometry, letters]);

  const jump = (letter: string) => {
    const index = letters.indexOf(letter);
    const g = geometry();
    if (index < 0 || !g) return;
    const row = Math.floor(index / g.cols);
    g.scroller.scrollTo({ top: Math.max(0, g.top + row * g.stride - g.covered - 8) });
    setActive(letter);
  };

  return (
    <div className="sticky top-[calc(var(--studio-bar-h)+64px)] z-10 -me-7 ms-2 shrink-0">
      <LetterScrubber available={available} active={active} onPick={jump} />
    </div>
  );
}

const StudioGroupedCard = memo(function StudioGroupedCard({
  meta,
  stremioId,
  localId,
  layout,
  onRemove,
  onRemoveLocal,
}: {
  meta: Meta;
  stremioId?: string;
  localId?: string;
  layout: "grid" | "row";
  onRemove?: (id: string) => void;
  onRemoveLocal?: (id: string) => void;
}) {
  const canRemove = !!((onRemove && stremioId) || (onRemoveLocal && localId));
  const remove = useCallback(() => {
    if (onRemove && stremioId) onRemove(stremioId);
    else if (onRemoveLocal && localId) onRemoveLocal(localId);
  }, [onRemove, onRemoveLocal, stremioId, localId]);
  return <WatchlistCard meta={meta} layout={layout} onRemove={canRemove ? remove : undefined} />;
});

function TitlesSkeleton({ layout }: { layout: StudioLayout }) {
  if (layout === "list")
    return (
      <div className="flex flex-col gap-0.5">
        {Array.from({ length: 10 }, (_, i) => (
          <div key={i} className="flex h-16 items-center gap-3.5 px-2">
            <Skeleton className="h-12 w-8" rounded="sm" />
            <div className="flex flex-1 flex-col gap-1.5">
              <Skeleton className="h-3 w-1/3" rounded="sm" />
              <Skeleton className="h-2.5 w-24" rounded="sm" />
            </div>
          </div>
        ))}
      </div>
    );
  return (
    <div
      aria-hidden
      className="grid"
      style={{
        gridTemplateColumns: "repeat(auto-fill, minmax(158px, 1fr))",
        columnGap: GAP_X,
        rowGap: GAP_Y,
      }}
    >
      {Array.from({ length: 18 }, (_, i) => (
        <div key={i}>
          <Skeleton className="aspect-[2/3] w-full" />
          <Skeleton className="mt-3 h-3 w-3/4" rounded="sm" />
          <Skeleton className="mt-1.5 h-2.5 w-1/2" rounded="sm" />
        </div>
      ))}
    </div>
  );
}
