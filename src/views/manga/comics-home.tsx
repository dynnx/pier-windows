import { ArrowDownToLine, Loader2 } from "lucide-react";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Search } from "@/components/icons/search-icon";
import { useT } from "@/lib/i18n";
import { FREE_COMICS_ID } from "@/lib/manga/comics/holds";
import { useComicSearch, useComicShelf, useComicSources } from "@/lib/manga/comics/use-comics";
import { onShelf, type MangaSource } from "@/lib/manga/sources";
import type { MangaSummary } from "@/lib/manga/types";
import { useMangaDownloadsCount } from "@/lib/manga-downloads";
import { useMangaFavorites } from "@/lib/manga-favorites";
import type { MangaProgressEntry } from "@/lib/manga-progress";
import { useSessionState } from "@/lib/session-state";
import { ManageServersButton } from "./manga-browse/filters";
import { MangaCard } from "./manga-browse/manga-card";
import { SkeletonGrid } from "./manga-browse/states";
import { MangaContinue } from "./manga-continue";
import { MangaNewChapters } from "./manga-new-chapters";
import { MangaPosterRow } from "./manga-poster-row";
import { PrivateReadingToggle } from "./private-reading-toggle";

const GRID = "repeat(auto-fill, minmax(150px, 1fr))";
const QUIET = "text-[13.5px] text-ink-subtle";

type Open = (mangaId: string) => void;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-[22px] font-medium tracking-tight text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Grid({ items, onOpen }: { items: MangaSummary[]; onOpen: Open }) {
  return (
    <div className="grid gap-x-4 gap-y-7" style={{ gridTemplateColumns: GRID }}>
      {items.map((one) => (
        <MangaCard key={one.id} manga={one} onOpen={onOpen} />
      ))}
    </div>
  );
}

/** Every comics source's finds, each under its own name, as they come in. */
function Found({ query, onOpen }: { query: string; onOpen: Open }) {
  const t = useT();
  const { answers, asking } = useComicSearch(query);
  const found = (answers ?? []).filter((one) => one.items.length > 0);
  const failed = (answers ?? []).filter((one) => one.state === "failed");
  return (
    <div className="flex flex-col gap-10">
      {found.map(({ source, items }) => (
        <Section key={source.id} title={source.id === FREE_COMICS_ID ? t(source.name) : source.name}>
          <Grid items={items} onOpen={onOpen} />
        </Section>
      ))}
      {asking && (found.length > 0 ? <Busy /> : <SkeletonGrid />)}
      {!asking && found.length === 0 && failed.length === 0 && (
        <p className="py-16 text-center text-[14px] text-ink-muted">{t("No comics found")}</p>
      )}
      {failed.length > 0 && (
        <p className={QUIET}>
          {t("No answer from {names}.", { names: failed.map((one) => one.source.name).join(", ") })}
        </p>
      )}
    </div>
  );
}

const Busy = () => (
  <div className="flex justify-center py-4">
    <Loader2 className="h-6 w-6 animate-spin text-ink-subtle motion-reduce:animate-none" />
  </div>
);

/** One of the reader's own sources as a row. Left out while it has nothing to show. */
function SourceRow({ source, onOpen }: { source: MangaSource; onOpen: Open }) {
  const { items, state, next } = useComicShelf(source.id);
  if (items.length === 0 && state === "idle") return null;
  return (
    <Section title={source.name}>
      {items.length === 0 && state === "failed" ? (
        <Failed name={source.name} onRetry={next} />
      ) : (
        <MangaPosterRow
          items={items.length > 0 ? items : null}
          onOpen={(one) => onOpen(one.id)}
          scrollKey={`comics:${source.id}`}
        />
      )}
    </Section>
  );
}

function Failed({ name, onRetry }: { name: string; onRetry: () => void }) {
  const t = useT();
  return (
    <p className={QUIET}>
      {t("No answer from {names}.", { names: name })}{" "}
      <button
        type="button"
        onClick={onRetry}
        className="font-medium text-ink-muted transition-colors hover:text-ink"
      >
        {t("Try again")}
      </button>
    </p>
  );
}

/** The built-in library, going on as far as the reader scrolls. */
function FreeComics({ source, onOpen }: { source: MangaSource; onOpen: Open }) {
  const t = useT();
  const { items, more, state, next } = useComicShelf(source.id);
  const end = useRef<HTMLDivElement>(null);
  const ask = useRef(next);
  ask.current = next;
  const waiting = more && state === "idle" && items.length > 0;
  useEffect(() => {
    const el = end.current;
    if (!el || !waiting) return;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) ask.current();
      },
      { rootMargin: "800px 0px" },
    );
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [waiting, items.length]);
  return (
    <Section title={t(source.name)}>
      {items.length > 0 && <Grid items={items} onOpen={onOpen} />}
      <div ref={end} />
      {state === "loading" && (items.length > 0 ? <Busy /> : <SkeletonGrid />)}
      {state === "failed" && <Failed name={t(source.name)} onRetry={next} />}
    </Section>
  );
}

export function ComicsHome({
  onResume,
  onOpen,
  onManageSources,
  onOpenDownloads,
}: {
  onResume: (entry: MangaProgressEntry) => void | Promise<void>;
  onOpen: Open;
  onManageSources: () => void;
  onOpenDownloads: () => void;
}) {
  const t = useT();
  const [query, setQuery] = useSessionState<string>("manga.comics.query", "");
  const sources = useComicSources();
  const downloads = useMangaDownloadsCount();
  const { items: favorites } = useMangaFavorites();
  const saved = useMemo(
    () =>
      [...favorites.values()]
        .filter((one) => onShelf("comics", one.id, one.sourceId))
        .sort((a, b) => b.addedAt - a.addedAt),
    // A source that is added or switched moves its titles to the other shelf.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [favorites, sources],
  );
  const searching = query.trim() !== "";
  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[160px] max-w-sm flex-1">
          <Search
            size={16}
            className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ink-subtle"
          />
          <input data-search-box=""
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search comics")}
            aria-label={t("Search comics")}
            className="w-full rounded-full bg-elevated/40 py-2.5 ps-10 pe-4 text-[13.5px] text-ink outline-none ring-1 ring-edge-soft/60 placeholder:text-ink-subtle focus:ring-edge"
          />
        </div>
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <PrivateReadingToggle />
          <button
            type="button"
            onClick={onOpenDownloads}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-edge-soft bg-elevated/40 px-3 text-[13px] text-ink transition-colors hover:bg-elevated/70"
          >
            <ArrowDownToLine size={16} strokeWidth={2} />
            {t("Downloads")}
            {downloads > 0 && <span className="tabular-nums text-ink-muted">{downloads}</span>}
          </button>
          <ManageServersButton onClick={onManageSources} className="shrink-0" />
        </div>
      </div>
      {searching ? (
        <Found query={query} onOpen={onOpen} />
      ) : (
        <>
          <div className="empty:hidden [&>section]:mb-0 flex flex-col gap-10">
            <MangaNewChapters shelf="comics" onOpen={onOpen} />
            <MangaContinue shelf="comics" onResume={onResume} onOpen={onOpen} />
          </div>
          {saved.length > 0 && (
            <Section title={t("Saved comics")}>
              <Grid items={saved} onOpen={onOpen} />
            </Section>
          )}
          {sources.map((source) =>
            source.id === FREE_COMICS_ID ? (
              <FreeComics key={source.id} source={source} onOpen={onOpen} />
            ) : (
              <SourceRow key={source.id} source={source} onOpen={onOpen} />
            ),
          )}
          {sources.length === 0 && (
            <p className={QUIET}>
              {t("No comics source is on.")}{" "}
              <button
                type="button"
                onClick={onManageSources}
                className="font-medium text-ink-muted transition-colors hover:text-ink"
              >
                {t("Manage sources")}
              </button>
            </p>
          )}
        </>
      )}
    </div>
  );
}
