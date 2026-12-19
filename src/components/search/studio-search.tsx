import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type UIEvent,
} from "react";
import {
  BookOpen,
  Clock,
  Headphones,
  Loader2,
  Play,
  Search as SearchIcon,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  Button,
  Chip,
  EmptyState,
  IconButton,
  Popover,
  PosterGrid,
  SegmentedPills,
  Toggle,
  type TabItem,
} from "@/components/studio";
import type { Meta } from "@/lib/cinemeta";
import type { EBook } from "@/lib/ebook/api";
import { useInstallFeatures } from "@/lib/features/install";
import { useT } from "@/lib/i18n";
import type { MangaSummary } from "@/lib/manga/model";
import { requestMusicSearch } from "@/lib/music/navigation";
import type { AnimeHit, MusicSearchHit, SearchPerson, SearchResults } from "@/lib/search";
import type { AddonQuery } from "@/lib/search-addons";
import { useView } from "@/lib/view";
import { useContentDrag } from "@/lib/window-drag";
import { StudioMetaCard, StudioSourceCard } from "@/views/discover/studio-shelf";
import { requestStudioDiscoverTab } from "@/views/discover/studio-discover";

export type StudioSearchGroup = "all" | "watch" | "read" | "listen";
/** A type chip: a SearchFilterKey, or a music kind inside Listen. */
export type StudioSearchType =
  | "movies"
  | "shows"
  | "anime"
  | "live"
  | "people"
  | "sports"
  | "manga"
  | "comics"
  | "ebooks"
  | "album"
  | "artist"
  | "track";

const GROUP_TYPES: Record<Exclude<StudioSearchGroup, "all">, StudioSearchType[]> = {
  watch: ["movies", "shows", "anime", "live", "people", "sports"],
  read: ["manga", "comics", "ebooks"],
  listen: ["album", "artist", "track"],
};

const TYPE_LABEL: Record<StudioSearchType, string> = {
  movies: "Movies",
  shows: "Shows",
  anime: "Anime",
  live: "Channels",
  people: "People",
  sports: "Sports",
  manga: "Manga",
  comics: "Comics",
  ebooks: "eBooks",
  album: "Albums",
  artist: "Artists",
  track: "Tracks",
};

const ONLINE_KEY = "harbor.search.studioOnline";

/** Whether add-on results show in Studio search. A view toggle, so it stays in localStorage. */
export function useStudioOnlineSearch(): [boolean, (next: boolean) => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(ONLINE_KEY) !== "0";
    } catch {
      return true;
    }
  });
  const set = (next: boolean) => {
    setOn(next);
    try {
      localStorage.setItem(ONLINE_KEY, next ? "1" : "0");
    } catch {
      // Storage can be unavailable; the toggle still works for this session.
    }
  };
  return [on, set];
}

export function countForType(results: SearchResults | null, type: StudioSearchType): number {
  if (!results) return 0;
  switch (type) {
    case "movies":
      return results.movies.length;
    case "shows":
      return results.series.length;
    case "anime":
      return results.anime.length;
    case "live":
      return results.liveTv.length;
    case "people":
      return results.people.length;
    case "sports":
      return results.sports.length;
    case "manga":
      return results.manga.length;
    case "comics":
      return results.comics.length;
    case "ebooks":
      return results.ebooks.length;
    default:
      return results.music.filter((m) => m.kind === type).length;
  }
}

/**
 * Studio's search page. It sits beside the rail instead of over the whole window: a wide pill
 * field, then All / Watch / Read / Listen with type chips, Filters and the online services
 * switch, then the body. Everything else (keys, focus trap, scroll memory, closing) stays with
 * SearchOverlay, which passes it in.
 */
export function StudioSearchView({
  panelRef,
  bodyRef,
  onBodyScroll,
  closing,
  onClose,
  onDismiss,
  inputRef,
  query,
  onQuery,
  onKeyDown,
  placeholder,
  inputOverlay,
  aiMode,
  loading,
  aiButton,
  onClear,
  showToolbar,
  group,
  onGroup,
  type,
  onType,
  results,
  online,
  onOnline,
  onlineCount,
  filtersMenu,
  filtersActive,
  children,
  after,
}: {
  panelRef: RefObject<HTMLDivElement | null>;
  bodyRef: RefObject<HTMLDivElement | null>;
  onBodyScroll: (e: UIEvent<HTMLDivElement>) => void;
  closing: boolean;
  onClose: () => void;
  onDismiss: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  onQuery: (q: string) => void;
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
  placeholder: string;
  inputOverlay?: ReactNode;
  aiMode: boolean;
  loading: boolean;
  aiButton?: ReactNode;
  onClear: () => void;
  showToolbar: boolean;
  group: StudioSearchGroup;
  onGroup: (g: StudioSearchGroup) => void;
  type: StudioSearchType | null;
  onType: (t: StudioSearchType | null) => void;
  results: SearchResults | null;
  online: boolean;
  onOnline: (next: boolean) => void;
  onlineCount: number;
  filtersMenu: (close: () => void) => ReactNode;
  filtersActive: boolean;
  children: ReactNode;
  /** Rendered after the panel, for example the TV guide modal. */
  after?: ReactNode;
}) {
  const t = useT();
  const drag = useContentDrag();
  const features = useInstallFeatures();
  const filtersRef = useRef<HTMLDivElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // The rail stays visible beside search, so using it leaves search the way Escape does.
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  useEffect(() => {
    if (closing) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target?.closest("[data-studio-rail], [data-studio-topnav]")) return;
      if (target.closest("[data-harbor-search]")) return;
      dismiss.current();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [closing]);

  const groups: TabItem<StudioSearchGroup>[] = [
    { id: "all", label: t("All") },
    { id: "watch", label: t("Watch") },
    ...(features.manga || features.ebook ? [{ id: "read" as const, label: t("Read") }] : []),
    ...(features.music ? [{ id: "listen" as const, label: t("Listen") }] : []),
  ];
  const typeChips =
    group === "all"
      ? []
      : GROUP_TYPES[group].filter((ty) => !results || countForType(results, ty) > 0);

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label={t("Search")}
      data-search-overlay="true"
      data-tv-focus-scope={closing ? undefined : "true"}
      className={`fixed bottom-[var(--studio-dock-h,0px)] end-0 start-[var(--studio-rail-w)] top-0 z-[200] flex flex-col bg-canvas ${
        closing
          ? "pointer-events-none opacity-0 transition-opacity duration-150"
          : "studio-anim-fade-in"
      }`}
    >
      <div
        ref={bodyRef}
        onScroll={onBodyScroll}
        className="relative isolate min-h-0 flex-1 overflow-y-auto overflow-x-hidden [scrollbar-width:thin]"
      >
        <div className="mx-auto w-full max-w-[var(--studio-page-max)] px-[var(--studio-page-x)] pb-20">
          <div {...drag} className="pt-[var(--studio-page-top)]" />
          <div data-tv-focus-container className="flex items-center gap-3">
            <div
              className={`relative flex h-12 w-full max-w-[716px] items-center gap-2 rounded-full border bg-elevated/60 ps-4 pe-1.5 transition-colors duration-150 focus-within:border-ink/40 focus-within:bg-elevated ${
                aiMode ? "border-ink/40" : "border-edge"
              }`}
            >
              <SearchIcon
                size={18}
                strokeWidth={2}
                aria-hidden
                className="shrink-0 text-ink-muted"
              />
              <div className="relative min-w-0 flex-1">
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => onQuery(e.target.value)}
                  onKeyDown={onKeyDown}
                  placeholder={placeholder}
                  aria-label={t("Search")}
                  spellCheck={false}
                  autoComplete="off"
                  data-tv-text-auto="true"
                  className="h-11 w-full bg-transparent text-[15px] text-ink placeholder:text-ink-subtle focus:outline-none"
                />
                {inputOverlay}
              </div>
              {loading && (
                <Loader2
                  size={16}
                  aria-hidden
                  className="shrink-0 animate-spin text-ink-subtle motion-reduce:animate-none"
                />
              )}
              {aiButton}
              {query && (
                <IconButton
                  label={t("Clear")}
                  icon={<X size={16} strokeWidth={2.2} />}
                  size="sm"
                  onClick={onClear}
                />
              )}
            </div>
            <IconButton
              label={t("Close search")}
              icon={<X size={18} strokeWidth={2} />}
              variant="secondary"
              onClick={onClose}
              className="ms-auto"
            />
          </div>

          {showToolbar && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <SegmentedPills
                options={groups}
                value={group}
                onChange={(g) => {
                  onGroup(g);
                  onType(null);
                }}
                label={t("Search")}
              />
              {typeChips.length > 0 && (
                <>
                  <span aria-hidden className="mx-1 h-5 w-px bg-edge" />
                  {typeChips.map((ty) => (
                    <Chip
                      key={ty}
                      label={t(TYPE_LABEL[ty])}
                      selected={type === ty}
                      onClick={() => onType(type === ty ? null : ty)}
                    />
                  ))}
                </>
              )}
              <div ref={filtersRef}>
                <Chip
                  label={t("Filters")}
                  icon={<SlidersHorizontal size={14} strokeWidth={2} aria-hidden />}
                  selected={filtersActive}
                  menu
                  onClick={() => setFiltersOpen((v) => !v)}
                />
              </div>
              <Popover
                anchorRef={filtersRef}
                open={filtersOpen}
                onClose={() => setFiltersOpen(false)}
                width={260}
              >
                {filtersMenu(() => setFiltersOpen(false))}
              </Popover>
              {onlineCount > 0 && (
                <label className="ms-auto flex cursor-pointer items-center gap-2.5 text-[13px] text-ink-muted">
                  <span>{t("Also search {n} online services", { n: onlineCount })}</span>
                  <Toggle
                    checked={online}
                    onChange={onOnline}
                    label={t("Also search {n} online services", { n: onlineCount })}
                  />
                </label>
              )}
            </div>
          )}

          <div className="mt-8">{children}</div>
        </div>
      </div>
      {after}
    </div>
  );
}

function ResultSection({
  title,
  source,
  count,
  cap = 14,
  min = 150,
  children,
}: {
  title: ReactNode;
  source?: string;
  count: number;
  cap?: number;
  min?: number;
  children: ReactNode[];
}) {
  const t = useT();
  const [all, setAll] = useState(false);
  if (children.length === 0) return null;
  const shown = all ? children : children.slice(0, cap);
  return (
    <section className="studio-anim-fade-up mb-10">
      <div className="mb-4 flex items-baseline gap-2">
        <h3 className="text-[length:var(--studio-text-section)] font-semibold leading-6 text-ink">
          {title}
        </h3>
        <span className="text-[13px] text-ink-subtle">
          {[source, t("{n} results", { n: count })].filter(Boolean).join(" · ")}
        </span>
        {children.length > cap && (
          <Button variant="ghost" size="sm" className="ms-auto" onClick={() => setAll((v) => !v)}>
            {all ? t("Show less") : t("See all")}
          </Button>
        )}
      </div>
      <PosterGrid min={min}>{shown}</PosterGrid>
    </section>
  );
}

/** A grey grid shaped like a result section, for a source that has not answered yet. */
export function StudioResultSkeleton({ title }: { title?: ReactNode }) {
  return (
    <section aria-hidden className="mb-10">
      <div className="mb-4 flex items-baseline gap-2">
        {title ? (
          <h3 className="text-[length:var(--studio-text-section)] font-semibold leading-6 text-ink-muted">
            {title}
          </h3>
        ) : (
          <div className="studio-skeleton h-5 w-40 rounded-[var(--studio-radius-sm)]" />
        )}
      </div>
      <PosterGrid min={150}>
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i}>
            <div className="studio-skeleton aspect-[2/3] w-full rounded-[var(--studio-radius-md)]" />
            <div className="studio-skeleton mt-2 h-3.5 w-3/4 rounded-[var(--studio-radius-xs)]" />
          </div>
        ))}
      </PosterGrid>
    </section>
  );
}

function animeHitMeta(hit: AnimeHit): Meta {
  const id = hit.kitsuId
    ? `kitsu:${hit.kitsuId}`
    : hit.malId
      ? `mal:${hit.malId}`
      : hit.anilistId
        ? `anilist:${hit.anilistId}`
        : `mal:${hit.malId}`;
  return {
    id,
    type: "anime",
    name: hit.name,
    poster: hit.poster ?? undefined,
    background: hit.background ?? hit.poster ?? undefined,
    description: hit.overview,
    releaseInfo: hit.year ?? undefined,
    imdbRating: hit.score > 0 ? hit.score.toFixed(1) : undefined,
    malId: hit.malId || undefined,
    animeFormat: hit.format ?? undefined,
  };
}

const EBOOK_SOURCE: Record<EBook["source"], string | undefined> = {
  anilist: "AniList",
  googlebooks: "Google Books",
  openlibrary: "Open Library",
  wikidata: "Wikidata",
  source: undefined,
};

/**
 * Search results grouped by source, each as a poster grid with its name and count. Rows the
 * Studio look does not redraw (top match, live TV, collections, sports, characters, add-on
 * hits) come in as slots so they keep every feature they have.
 */
export function StudioSearchResults({
  results,
  addonQueries,
  group,
  type,
  addonFilter,
  online,
  excludePersonId,
  commit,
  onOpenPerson,
  slots,
}: {
  results: SearchResults;
  addonQueries: AddonQuery[];
  group: StudioSearchGroup;
  type: StudioSearchType | null;
  addonFilter: string | null;
  online: boolean;
  excludePersonId?: number;
  commit: () => void;
  onOpenPerson: (p: SearchPerson) => void;
  slots: {
    top?: ReactNode;
    live?: ReactNode;
    addonHits?: ReactNode;
    collections?: ReactNode;
    sports?: ReactNode;
    characters?: ReactNode;
  };
}) {
  const t = useT();
  const { openManga, openEBook, setView } = useView();
  const inGroup = (g: Exclude<StudioSearchGroup, "all">) =>
    !addonFilter && (group === "all" || group === g);
  const show = (ty: StudioSearchType) => {
    const g = (Object.keys(GROUP_TYPES) as Array<keyof typeof GROUP_TYPES>).find((k) =>
      GROUP_TYPES[k].includes(ty),
    );
    if (!g || !inGroup(g)) return false;
    return !type || type === ty;
  };
  const music = (kind: MusicSearchHit["kind"]) =>
    show(kind) ? results.music.filter((m) => m.kind === kind) : [];
  const openMusic = (hit: MusicSearchHit) => {
    commit();
    requestMusicSearch(hit.kind === "artist" ? hit.title : `${hit.title} ${hit.subtitle}`.trim());
    setView("music");
  };
  const people = show("people")
    ? results.people.filter((p) => p.profile && p.id !== excludePersonId)
    : [];
  const showAddons = online && (group === "all" || group === "watch") && !type;
  const groupsShown = showAddons
    ? results.addonGroups.filter((g) => !addonFilter || g.id === addonFilter)
    : [];
  const shownIds = new Set(groupsShown.map((g) => g.id));
  const pending = showAddons
    ? addonQueries.filter(
        (q) =>
          q.state === "pending" && !shownIds.has(q.id) && (!addonFilter || q.id === addonFilter),
      )
    : [];

  return (
    <div>
      {group === "all" && !type && !addonFilter && slots.top && (
        <div className="mb-10">{slots.top}</div>
      )}
      {show("live") && slots.live}
      {showAddons && slots.addonHits}
      <ResultSection title={t("People")} source="TMDB" count={people.length} min={120}>
        {people.map((p) => (
          <StudioSourceCard
            key={p.id}
            shape="round"
            title={p.name}
            subtitle={p.knownFor}
            image={`https://image.tmdb.org/t/p/w342${p.profile}`}
            onOpen={() => onOpenPerson(p)}
          />
        ))}
      </ResultSection>
      <ResultSection
        title={t("Movies")}
        source="TMDB"
        count={show("movies") ? results.movies.length : 0}
      >
        {(show("movies") ? results.movies : []).map((m) => (
          <StudioMetaCard key={m.id} meta={m} source="TMDB" onBeforeOpen={commit} />
        ))}
      </ResultSection>
      <ResultSection
        title={t("Shows")}
        source="TMDB"
        count={show("shows") ? results.series.length : 0}
      >
        {(show("shows") ? results.series : []).map((m) => (
          <StudioMetaCard key={m.id} meta={m} source="TMDB" onBeforeOpen={commit} />
        ))}
      </ResultSection>
      {inGroup("watch") && !type && slots.collections}
      <ResultSection
        title={t("Anime")}
        source="AniList"
        count={show("anime") ? results.anime.length : 0}
      >
        {(show("anime") ? results.anime : []).map((hit) => {
          const meta = animeHitMeta(hit);
          return (
            <StudioMetaCard
              key={meta.id}
              meta={meta}
              source="AniList"
              exact
              onBeforeOpen={commit}
            />
          );
        })}
      </ResultSection>
      {show("sports") && slots.sports}
      {inGroup("watch") && !type && slots.characters}
      <ResultSection title={t("Manga")} count={show("manga") ? results.manga.length : 0}>
        {(show("manga") ? results.manga : []).map((m: MangaSummary) => (
          <StudioSourceCard
            key={m.id}
            title={m.title}
            subtitle={[m.year, m.author].filter(Boolean).join(" · ") || undefined}
            image={m.cover}
            onOpen={() => {
              commit();
              openManga(m.id);
            }}
          />
        ))}
      </ResultSection>
      <ResultSection title={t("Comics")} count={show("comics") ? results.comics.length : 0}>
        {(show("comics") ? results.comics : []).map((m) => (
          <StudioSourceCard
            key={m.id}
            title={m.title}
            subtitle={[m.year, m.author].filter(Boolean).join(" · ") || undefined}
            image={m.cover}
            source={t(m.sourceName)}
            onOpen={() => {
              commit();
              openManga(m.id);
            }}
          />
        ))}
      </ResultSection>
      <ResultSection title={t("eBooks")} count={show("ebooks") ? results.ebooks.length : 0}>
        {(show("ebooks") ? results.ebooks : []).map((b) => (
          <StudioSourceCard
            key={b.id}
            title={b.title}
            subtitle={b.authors[0]}
            image={b.cover}
            source={EBOOK_SOURCE[b.source] ?? b.providerName}
            onOpen={() => {
              commit();
              openEBook(b.id);
            }}
          />
        ))}
      </ResultSection>
      {(["album", "artist", "track"] as const).map((kind) => {
        const hits = music(kind);
        return (
          <ResultSection
            key={kind}
            title={t(TYPE_LABEL[kind])}
            source="Deezer"
            count={hits.length}
            min={kind === "artist" ? 120 : 150}
          >
            {hits.map((hit) => (
              <StudioSourceCard
                key={hit.id}
                shape={kind === "artist" ? "round" : "square"}
                title={hit.title}
                subtitle={hit.subtitle}
                image={hit.artwork}
                source={kind === "artist" ? undefined : "Deezer"}
                onOpen={() => openMusic(hit)}
              />
            ))}
          </ResultSection>
        );
      })}
      {groupsShown.map((g) => (
        <ResultSection key={g.id} title={g.name} count={g.metas.length}>
          {g.metas.map((m) => (
            <StudioMetaCard key={m.id} meta={m} source={g.name} onBeforeOpen={commit} />
          ))}
        </ResultSection>
      ))}
      {pending.map((q) => (
        <StudioResultSkeleton key={q.id} title={q.name} />
      ))}
    </div>
  );
}

/**
 * Studio's search home: recent searches with Clear and Browse buttons for Watch / Read / Listen.
 * The classic home (trending, jump to, genres, Surprise me) follows as children, so none of it
 * is lost.
 */
export function StudioSearchHome({
  recent,
  onPick,
  onRemove,
  onClearRecent,
  onClose,
  children,
}: {
  recent: string[];
  onPick: (q: string) => void;
  onRemove: (q: string) => void;
  onClearRecent: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const t = useT();
  const { setView } = useView();
  const features = useInstallFeatures();
  const browse = (tab: "watch" | "read" | "listen") => {
    requestStudioDiscoverTab(tab);
    setView("discover");
    onClose();
  };
  const heading = "text-[length:var(--studio-text-section)] font-semibold leading-6 text-ink";
  return (
    <div className="flex flex-col gap-10">
      <div className="studio-stagger flex max-w-[716px] flex-col gap-10">
        {recent.length > 0 && (
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className={heading}>{t("Recent searches")}</h3>
              <Button variant="ghost" size="sm" onClick={onClearRecent}>
                {t("Clear")}
              </Button>
            </div>
            <ul className="flex flex-col">
              {recent.map((q) => (
                <li key={q} className="group flex items-center">
                  <button
                    type="button"
                    onClick={() => onPick(q)}
                    className="flex h-10 min-w-0 flex-1 items-center gap-3 rounded-[var(--studio-radius-md)] px-2 text-start text-[14px] text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:bg-[var(--studio-hover)] focus-visible:outline-none"
                  >
                    <Clock
                      size={15}
                      strokeWidth={2}
                      aria-hidden
                      className="shrink-0 text-ink-subtle"
                    />
                    <span className="truncate">{q}</span>
                  </button>
                  <IconButton
                    label={t("Remove {name}", { name: q })}
                    icon={<X size={14} strokeWidth={2.2} />}
                    size="sm"
                    className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                    onClick={() => onRemove(q)}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3 className={`mb-3 ${heading}`}>{t("Browse")}</h3>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => browse("watch")}>
              <Play size={14} strokeWidth={0} fill="currentColor" aria-hidden />
              {t("Watch")}
            </Button>
            {(features.manga || features.ebook) && (
              <Button variant="secondary" onClick={() => browse("read")}>
                <BookOpen size={15} strokeWidth={2} aria-hidden />
                {t("Read")}
              </Button>
            )}
            {features.music && (
              <Button variant="secondary" onClick={() => browse("listen")}>
                <Headphones size={15} strokeWidth={2} aria-hidden />
                {t("Listen")}
              </Button>
            )}
          </div>
        </section>
      </div>
      {children}
    </div>
  );
}

/** Studio's "nothing found" message. */
export function StudioNoResults({ query }: { query: string }) {
  const t = useT();
  return (
    <EmptyState
      icon={<SearchIcon size={20} aria-hidden />}
      title={t('No matches for "{query}"', { query })}
      description={t(
        'Try a different spelling, a person\'s name, a year like "1972", or a genre like "Horror".',
      )}
    />
  );
}
