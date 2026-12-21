import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Loader2,
  SlidersHorizontal,
  Star,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applyCalendarFilter,
  groupByDate,
  todayLocalISO,
  type CalendarFilter,
  type CalendarItem,
} from "@/lib/calendar-core";
import { kindOf, type ComingUpKind } from "@/lib/calendar-coming-up";
import { CalendarSkeleton } from "./calendar/calendar-skeleton";
import { CalendarConfigRail } from "./calendar/config/config-rail";
import { buildActiveCount } from "./calendar/config/rail-sources";
import { useComingUp } from "./calendar/use-coming-up";
import { useCalendarData } from "./calendar/use-calendar-data";
import { useAuth } from "@/lib/auth";
import { library, type LibraryItem } from "@/lib/stremio";
import { useSettings } from "@/lib/settings";
import { useTrakt } from "@/lib/trakt/provider";
import { useSimkl } from "@/lib/simkl/provider";
import { useScrollMemory, useView } from "@/lib/view";
import { useSessionState } from "@/lib/session-state";
import { useT } from "@/lib/i18n";
import { AuthModal } from "@/components/auth-modal";
import { RemindersManagerButton } from "@/components/reminders-manager";
import { clearUnseenReminders } from "@/lib/reminders";
import { DayModal } from "./calendar/day-modal";
import { EmptyState, ErrorState, NoKeyState, NotSignedInState } from "./calendar/empty-states";
import { MonthGrid } from "./calendar/month-grid";
import { SourceSwitcher } from "./calendar/source-switcher";
import { GameCalendarPanel } from "./calendar/game-release-calendar";
import { NavChevron } from "@/components/nav-arrow";
import { useIsStudio } from "@/chrome/studio/use-studio";
import { Chip, FilterChips, PageHeader, SegmentedPills, UnderlineTabs } from "@/components/studio";
import "./harbor-extras/studio-extras.css";
import {
  shortTimeZone,
  StudioAgenda,
  StudioModePills,
  StudioMonthGrid,
  StudioPeriodNav,
  StudioViewOptions,
  StudioWeekColumns,
  StudioWeekSkeleton,
  weekRangeLabel,
  weeksOf,
  type StudioCalendarMode,
} from "./calendar/studio-calendar";
import { useSourceOptions } from "./calendar/source-switcher";
import {
  buildLibraryNameSet,
  buildMonthCells,
  CALENDAR_POSTER_SIZES,
  calendarEpisodeHint,
  calendarToMeta,
  FILTERS,
  MONTH_NAMES,
  normalizeName,
} from "./calendar/utils";

const KINDS: Array<{ id: ComingUpKind; label: string }> = [
  { id: "episode", label: "Episodes" },
  { id: "movie", label: "Movies" },
  { id: "anime", label: "Anime" },
  { id: "game", label: "Games" },
  { id: "chapter", label: "Chapters" },
];

export function CalendarView({
  active = true,
  gamesAllowed = true,
}: {
  active?: boolean;
  gamesAllowed?: boolean;
}) {
  const t = useT();
  const studio = useIsStudio();
  const { settings, update } = useSettings();
  const { authKey } = useAuth();
  const [showAuth, setShowAuth] = useState(false);
  const { openSettings, openMeta, openManga, setView } = useView();
  const today = useMemo(() => new Date(), []);
  const [year, setYear] = useSessionState("calendar.year", today.getFullYear());
  const [month, setMonth] = useSessionState("calendar.month", today.getMonth());
  const [filter, setFilter] = useSessionState<CalendarFilter>("calendar.filter", "all");
  const [watchlistOnly, setWatchlistOnly] = useSessionState("calendar.watchlistOnly", false);
  const [kind, setKind] = useSessionState<ComingUpKind | "all">("calendar.comingUpKind", "all");
  const [animeDub, setAnimeDub] = useSessionState("calendar.animeDub", false);
  const [studioMode, setStudioMode] = useSessionState<StudioCalendarMode>(
    "calendar.studioMode",
    "week",
  );
  // null follows today's week; a negative value counts back from the month's last week.
  const [weekPick, setWeekPick] = useSessionState<number | null>("calendar.studioWeek", null);
  const scrollRef = useRef<HTMLDivElement>(null);
  useScrollMemory("calendar", scrollRef, active);
  const [libraryItems, setLibraryItems] = useState<LibraryItem[]>([]);
  const [dayModal, setDayModal] = useState<string | null>(null);
  const [configOpen, setConfigOpen] = useState(() => {
    try {
      return localStorage.getItem("harbor.calendar.filtersOpen") !== "0";
    } catch {
      return true;
    }
  });
  const [railOverlay, setRailOverlay] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 1600,
  );
  const railHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem("harbor.calendar.filtersOpen", configOpen ? "1" : "0");
    } catch {
      /* noop */
    }
  }, [configOpen]);

  useEffect(() => {
    const el = railHostRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      if (w > 0) setRailOverlay(w < 1360);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    clearUnseenReminders();
  }, []);

  const source =
    (settings.calendarSource === "games" && !gamesAllowed) ||
    (settings.calendarSource === "coming-up" && !studio)
      ? "library"
      : settings.calendarSource;
  const comingUp = source === "coming-up";
  const { isConnected: traktConnected } = useTrakt();
  const { isConnected: simklConnected } = useSimkl();

  const {
    items: loaded,
    loading: loadingShows,
    error,
    progress,
  } = useCalendarData({
    source,
    authKey,
    traktConnected,
    simklConnected,
    settings,
    year,
    month,
    animeDub,
  });
  const followed = useComingUp({
    enabled: comingUp,
    active,
    gamesAllowed,
    items: loaded,
    year,
    month,
  });
  const items = followed.items;
  const loading = loadingShows || followed.loading;

  useEffect(() => {
    if (!authKey || source !== "all") {
      setLibraryItems([]);
      return;
    }
    let cancelled = false;
    library(authKey)
      .then((rows) => {
        if (!cancelled) setLibraryItems(rows);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authKey, source]);

  const libraryNames = useMemo(() => buildLibraryNameSet(libraryItems), [libraryItems]);

  const filtered = useMemo(() => {
    const hideAnime = (list: CalendarItem[]) =>
      settings.hideContent.anime ? list.filter((i) => !i.isAnime) : list;
    if (source === "coming-up") {
      return hideAnime(items).filter((i) => kind === "all" || kindOf(i) === kind);
    }
    if (source !== "all" && source !== "simkl-anticipated") return hideAnime(items);
    // All upcoming is exclusively movies and TV — anime lives in the dedicated Anime source.
    const f: CalendarFilter = source === "all" && filter === "anime" ? "all" : filter;
    let out = hideAnime(applyCalendarFilter(items, f));
    if (source === "all") out = out.filter((i) => !i.isAnime);
    if (source === "all" && watchlistOnly) {
      out = out.filter((i) => {
        const t = i.type === "tv" ? "tv" : "movie";
        return libraryNames.has(`${normalizeName(i.name)}::${t}`);
      });
    }
    return out;
  }, [source, items, kind, filter, watchlistOnly, libraryNames, settings.hideContent.anime]);

  const grouped = useMemo(() => groupByDate(filtered), [filtered]);
  const cells = useMemo(
    () => buildMonthCells(year, month, settings.weekStartsMonday),
    [year, month, settings.weekStartsMonday],
  );

  const { openGame } = followed;
  const openItem = useCallback(
    (item: CalendarItem) => {
      if (item.kind === "game" && item.refId) return openGame(item.refId);
      if (item.kind === "chapter" && item.refId) return openManga(item.refId);
      openMeta(calendarToMeta(item), { episodeHint: calendarEpisodeHint(item) ?? undefined });
    },
    [openMeta, openManga, openGame],
  );

  const todayISO = todayLocalISO();
  const weeks = useMemo(() => weeksOf(cells), [cells]);
  const todayWeek = weeks.findIndex((w) => w.some((c) => c.iso === todayISO));
  const weekIndex =
    weekPick == null
      ? Math.max(0, todayWeek)
      : weekPick < 0
        ? Math.max(0, weeks.length + weekPick)
        : Math.min(weekPick, weeks.length - 1);
  const weekMode = studio && studioMode === "week" && source !== "games";

  const goPrev = () => {
    if (weekMode && weekIndex > 0) {
      setWeekPick(weekIndex - 1);
      return;
    }
    // The last row of the previous month repeats the first row of this one; skip it.
    if (weekMode) setWeekPick(weeks[0]?.some((c) => !c.inMonth) ? -2 : -1);
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };
  const goNext = () => {
    if (weekMode && weekIndex < weeks.length - 1) {
      setWeekPick(weekIndex + 1);
      return;
    }
    // The first row of the next month repeats the last row of this one; skip it.
    if (weekMode) setWeekPick(weeks[weekIndex]?.some((c) => !c.inMonth) ? 1 : 0);
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };
  const goToday = () => {
    setYear(today.getFullYear());
    setMonth(today.getMonth());
    setWeekPick(null);
  };

  const dayModalItems = dayModal ? (grouped.get(dayModal) ?? []) : [];

  const showAllControls = source === "all";
  const showPremiereFilters = source === "simkl-anticipated";
  const hideTypeTag = source === "anime";
  const filtersActiveCount = buildActiveCount(settings.customCalendar);
  const filters =
    settings.hideContent.anime || source === "all"
      ? FILTERS.filter((f) => f.id !== "anime")
      : FILTERS;

  const kinds = useMemo(
    () => KINDS.filter((k) => k.id === kind || items.some((i) => kindOf(i) === k.id)),
    [items, kind],
  );
  const timeZone = useMemo(() => shortTimeZone(), []);
  const sourceOptions = useSourceOptions({
    traktConnected,
    simklConnected,
    gamesAllowed,
    comingUp: studio,
  });
  const loadingPill = loading && source !== "games" && !error && (
    <span
      role="status"
      aria-live="polite"
      className="studio-anim-fade-in me-2 flex h-8 items-center gap-2 rounded-full bg-elevated px-3 text-[12px] text-ink-muted"
    >
      <Loader2 size={13} strokeWidth={2} className="animate-spin" aria-hidden />
      <span className="tabular-nums">
        {progress
          ? t("Checking {done} of {total} titles", { done: progress.done, total: progress.total })
          : t("Loading releases…")}
      </span>
    </span>
  );

  let body: React.ReactNode;
  if (source === "games") {
    body = (
      <GameCalendarPanel
        year={year}
        month={month}
        weekStartsMonday={settings.weekStartsMonday}
        active={active}
      />
    );
  } else if (source === "library" && !authKey) {
    body = <NotSignedInState onSignIn={() => setShowAuth(true)} />;
  } else if (source === "all" && !settings.tmdbKey) {
    body = <NoKeyState onSetup={() => openSettings("library", "providers")} />;
  } else if (error && filtered.length === 0) {
    body = <ErrorState message={error} />;
  } else if (loading && filtered.length === 0) {
    body = weekMode ? <StudioWeekSkeleton /> : <CalendarSkeleton />;
  } else if (filtered.length === 0) {
    body = (
      <EmptyState
        source={source}
        filter={filter}
        watchlistOnly={watchlistOnly}
        animeDub={animeDub}
        onSignIn={comingUp && !authKey ? () => setShowAuth(true) : undefined}
        onBrowse={() => setView("discover")}
      />
    );
  } else if (studio && studioMode === "week") {
    body = (
      <StudioWeekColumns
        week={weeks[weekIndex] ?? []}
        grouped={grouped}
        todayISO={todayISO}
        weekStartsMonday={settings.weekStartsMonday}
        onOpenItem={openItem}
        hideTypeTag={hideTypeTag}
      />
    );
  } else if (studio && studioMode === "agenda") {
    body = (
      <StudioAgenda
        cells={cells}
        grouped={grouped}
        todayISO={todayISO}
        onOpenItem={openItem}
        hideTypeTag={hideTypeTag}
      />
    );
  } else if (studio) {
    body = (
      <StudioMonthGrid
        cells={cells}
        grouped={grouped}
        todayISO={todayISO}
        weekStartsMonday={settings.weekStartsMonday}
        onOpenItem={openItem}
        onOpenDay={(iso) => setDayModal(iso)}
        hideTypeTag={hideTypeTag}
      />
    );
  } else {
    body = (
      <MonthGrid
        cells={cells}
        grouped={grouped}
        todayISO={todayISO}
        weekStartsMonday={settings.weekStartsMonday}
        onOpenItem={openItem}
        onOpenDay={(iso) => setDayModal(iso)}
        hideTypeTag={hideTypeTag}
      />
    );
  }

  return (
    <main
      data-tv-chrome-offset
      className={`flex h-full flex-col overflow-hidden${source === "games" ? " calendar-games-view" : ""}`}
    >
      {studio ? (
        <PageHeader
          className="shrink-0 pb-4"
          title={t("Calendar")}
          subtitle={timeZone ? t("Times in {zone}", { zone: timeZone }) : undefined}
          actions={
            <>
              {loadingPill}
              <StudioPeriodNav
                label={
                  weekMode
                    ? `${weekIndex === todayWeek ? `${t("This week")}, ` : ""}${weekRangeLabel(weeks[weekIndex] ?? [])}`
                    : `${t(MONTH_NAMES[month])} ${year}`
                }
                prevLabel={weekMode ? t("Previous week") : t("Previous month")}
                nextLabel={weekMode ? t("Next week") : t("Next month")}
                onPrev={goPrev}
                onNext={goNext}
                onToday={goToday}
              />
              {source !== "games" && (
                <span className="studio-cal-reminders ms-1 inline-flex">
                  <RemindersManagerButton
                    onOpenItem={(r) =>
                      openMeta({ id: r.id, type: "series", name: r.name, poster: r.poster })
                    }
                  />
                </span>
              )}
            </>
          }
        >
          <UnderlineTabs
            label={t("Source")}
            tabs={sourceOptions.map((o) => ({
              id: o.id,
              label: <span title={t(o.hint)}>{t(o.label)}</span>,
            }))}
            value={source}
            onChange={(s) => update({ calendarSource: s })}
          />
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {comingUp && kinds.length > 1 && (
              <FilterChips
                label={t("Filters")}
                value={kind}
                onChange={(next) => setKind((next as ComingUpKind | null) ?? "all")}
                chips={[{ id: "all", label: "All" }, ...kinds].map((k) => ({
                  id: k.id,
                  label: t(k.label),
                }))}
              />
            )}
            {(showAllControls || showPremiereFilters) && (
              <FilterChips
                label={t("Filters")}
                value={filter}
                onChange={(next) => setFilter((next as CalendarFilter | null) ?? "all")}
                chips={filters.map((f) => ({
                  id: f.id,
                  label: (
                    <>
                      {t(f.label)}
                      <span className="text-[11.5px] tabular-nums opacity-60">
                        {f.id === "all"
                          ? showAllControls
                            ? filtered.length
                            : items.length
                          : applyCalendarFilter(items, f.id).length}
                      </span>
                    </>
                  ),
                }))}
              />
            )}
            {showAllControls && (
              <span
                className="inline-flex"
                title={!authKey ? t("Sign in to filter by your library") : undefined}
              >
                <Chip
                  icon={
                    <Star
                      size={12}
                      strokeWidth={2.2}
                      aria-hidden
                      className={watchlistOnly ? "fill-current" : ""}
                    />
                  }
                  label={t("Watchlist only")}
                  selected={watchlistOnly}
                  onClick={() => authKey && setWatchlistOnly((v) => !v)}
                  className={authKey ? "" : "pointer-events-none opacity-50"}
                />
              </span>
            )}
            {source === "anime" && (
              <SegmentedPills
                size="sm"
                value={animeDub ? "dub" : "sub"}
                onChange={(mode) => setAnimeDub(mode === "dub")}
                options={[
                  { id: "sub", label: t("Sub") },
                  { id: "dub", label: t("Dub") },
                ]}
              />
            )}
            <StudioViewOptions showPosterSize={source !== "games"} />
            {source === "custom" && railOverlay && (
              <Chip
                icon={<SlidersHorizontal size={14} strokeWidth={1.9} aria-hidden />}
                label={
                  filtersActiveCount > 0 ? (
                    <>
                      {t("Filters")}
                      <span className="text-[11.5px] tabular-nums opacity-60">
                        {filtersActiveCount}
                      </span>
                    </>
                  ) : (
                    t("Filters")
                  )
                }
                selected={configOpen}
                onClick={() => setConfigOpen((o) => !o)}
              />
            )}
            {source !== "games" && (
              <div className="ms-auto">
                <StudioModePills value={studioMode} onChange={setStudioMode} />
              </div>
            )}
          </div>
        </PageHeader>
      ) : (
        <header className="shrink-0 border-b border-edge-soft px-[var(--page-x,3rem)] pb-5 pt-24">
          <div className="flex items-end justify-between gap-6">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.32em] text-ink-subtle">
                {t("Releases")}
              </span>
              <h1 className="font-display text-[44px] font-medium leading-none tracking-tight text-ink">
                {t("Calendar")}
              </h1>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {loading && source !== "games" && !error && (
                <div
                  role="status"
                  aria-live="polite"
                  className="me-1 flex h-10 items-center gap-2 rounded-full border border-edge-soft bg-elevated/30 px-4 text-[12.5px] font-semibold text-ink-muted"
                >
                  <Loader2 size={14} strokeWidth={2.2} className="animate-spin text-accent" />
                  <span className="tabular-nums">
                    {progress
                      ? t("Checking {done} of {total} titles", {
                          done: progress.done,
                          total: progress.total,
                        })
                      : t("Loading releases…")}
                  </span>
                </div>
              )}
              <button
                onClick={goPrev}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-edge-soft text-ink-muted transition-colors hover:border-edge hover:text-ink"
                aria-label={t("Previous month")}
              >
                {source === "games" ? (
                  <span className="dir-icon">
                    <NavChevron dir="left" size={16} />
                  </span>
                ) : (
                  <ChevronLeft size={16} strokeWidth={2.2} className="dir-icon" />
                )}
              </button>
              <button
                onClick={goToday}
                className="h-10 rounded-full border border-edge-soft px-4 text-[13px] font-semibold text-ink-muted transition-colors hover:border-edge hover:text-ink"
              >
                {t("Today")}
              </button>
              <div className="flex h-10 min-w-[150px] items-center justify-center gap-2 rounded-full border border-edge-soft px-5 text-[14px] font-semibold text-ink">
                <CalendarIcon size={14} strokeWidth={2} className="text-ink-subtle" />
                {t(MONTH_NAMES[month])} {year}
              </div>
              <button
                onClick={goNext}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-edge-soft text-ink-muted transition-colors hover:border-edge hover:text-ink"
                aria-label={t("Next month")}
              >
                {source === "games" ? (
                  <span className="dir-icon">
                    <NavChevron dir="right" size={16} />
                  </span>
                ) : (
                  <ChevronRight size={16} strokeWidth={2.2} className="dir-icon" />
                )}
              </button>
              {source !== "games" && (
                <>
                  <span className="mx-1 h-5 w-px bg-edge-soft" />
                  <RemindersManagerButton
                    onOpenItem={(r) =>
                      openMeta({ id: r.id, type: "series", name: r.name, poster: r.poster })
                    }
                  />
                </>
              )}
            </div>
          </div>
          <nav className="mt-6 flex flex-wrap items-center gap-3">
            <SourceSwitcher
              value={source}
              onChange={(s) => update({ calendarSource: s })}
              traktConnected={traktConnected}
              simklConnected={simklConnected}
              gamesAllowed={gamesAllowed}
            />
            {source === "anime" && (
              <div className="flex items-center gap-1 rounded-full border border-edge-soft bg-elevated/30 p-1">
                {(["sub", "dub"] as const).map((mode) => {
                  const active = animeDub === (mode === "dub");
                  return (
                    <button
                      key={mode}
                      onClick={() => setAnimeDub(mode === "dub")}
                      aria-pressed={active}
                      className={`rounded-full px-4 py-1.5 text-[12.5px] font-semibold transition-colors ${
                        active
                          ? "bg-ink text-canvas"
                          : "text-ink-muted hover:bg-raised/60 hover:text-ink"
                      }`}
                    >
                      {t(mode === "sub" ? "Sub" : "Dub")}
                    </button>
                  );
                })}
              </div>
            )}
            <button
              onClick={() => update({ weekStartsMonday: !settings.weekStartsMonday })}
              className={`rounded-full px-4 py-1.5 text-[12.5px] font-semibold transition-colors ${
                settings.weekStartsMonday
                  ? "bg-ink text-canvas"
                  : "border border-edge-soft text-ink-muted hover:border-edge hover:text-ink"
              }`}
            >
              {t("Start week on Monday")}
            </button>
            {source !== "games" && (
              <div className="flex items-center gap-1 rounded-full border border-edge-soft bg-elevated/30 p-1">
                {CALENDAR_POSTER_SIZES.map(({ value, label }) => {
                  const active = settings.calendarPosterSize === value;
                  return (
                    <button
                      key={value}
                      onClick={() => update({ calendarPosterSize: value })}
                      aria-pressed={active}
                      className={`rounded-full px-4 py-1.5 text-[12.5px] font-semibold transition-colors ${
                        active
                          ? "bg-ink text-canvas"
                          : "text-ink-muted hover:bg-raised/60 hover:text-ink"
                      }`}
                    >
                      {t(label)}
                    </button>
                  );
                })}
              </div>
            )}
            {source === "custom" && railOverlay && (
              <button
                type="button"
                onClick={() => setConfigOpen((o) => !o)}
                aria-pressed={configOpen}
                className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-[12.5px] font-semibold transition-colors ${
                  configOpen
                    ? "bg-ink text-canvas"
                    : "border border-edge-soft text-ink-muted hover:border-edge hover:text-ink"
                }`}
              >
                <SlidersHorizontal size={14} strokeWidth={2.2} />
                {t("Filters")}
                {filtersActiveCount > 0 && (
                  <span
                    className={`grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-bold tabular-nums ${
                      configOpen ? "bg-canvas/20 text-canvas" : "bg-accent-soft text-accent"
                    }`}
                  >
                    {filtersActiveCount}
                  </span>
                )}
              </button>
            )}
            {showAllControls && (
              <>
                <span className="mx-1 h-5 w-px bg-edge-soft" />
                <div className="flex flex-wrap items-center gap-2">
                  {filters.map((f) => {
                    const active = filter === f.id;
                    const count =
                      f.id === "all" ? filtered.length : applyCalendarFilter(items, f.id).length;
                    return (
                      <button
                        key={f.id}
                        onClick={() => setFilter(f.id)}
                        className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors ${
                          active
                            ? "bg-ink text-canvas"
                            : "border border-edge-soft text-ink-muted hover:border-edge hover:text-ink"
                        }`}
                      >
                        {t(f.label)}
                        <span
                          className={`text-[11px] tabular-nums ${
                            active ? "text-canvas/65" : "text-ink-subtle"
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                  <button
                    onClick={() => authKey && setWatchlistOnly((v) => !v)}
                    disabled={!authKey}
                    title={!authKey ? t("Sign in to filter by your library") : undefined}
                    className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      watchlistOnly
                        ? "bg-ink text-canvas"
                        : "border border-edge-soft text-ink-muted hover:border-edge hover:text-ink"
                    }`}
                  >
                    <Star
                      size={11}
                      strokeWidth={2.4}
                      className={watchlistOnly ? "fill-canvas" : ""}
                    />
                    {t("Watchlist only")}
                  </button>
                </div>
              </>
            )}
            {showPremiereFilters && (
              <>
                <span className="mx-1 h-5 w-px bg-edge-soft" />
                <div className="flex flex-wrap items-center gap-2">
                  {filters.map((f) => {
                    const active = filter === f.id;
                    const count =
                      f.id === "all" ? items.length : applyCalendarFilter(items, f.id).length;
                    return (
                      <button
                        key={f.id}
                        onClick={() => setFilter(f.id)}
                        className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors ${
                          active
                            ? "bg-ink text-canvas"
                            : "border border-edge-soft text-ink-muted hover:border-edge hover:text-ink"
                        }`}
                      >
                        {t(f.label)}
                        <span
                          className={`text-[11px] tabular-nums ${
                            active ? "text-canvas/65" : "text-ink-subtle"
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </nav>
        </header>
      )}

      <div ref={railHostRef} className="relative flex min-h-0 flex-1">
        <div
          ref={scrollRef}
          className={`calendar-body-scroll min-w-0 flex-1 overflow-y-auto ${
            studio
              ? "overflow-x-auto px-[var(--studio-page-x)] pb-12 pt-4"
              : "px-[var(--page-x,3rem)] py-8"
          }`}
        >
          {body}
        </div>
        {source === "custom" && (
          <CalendarConfigRail
            open={configOpen}
            onOpenChange={setConfigOpen}
            tmdbKey={settings.tmdbKey}
            traktConnected={traktConnected}
            value={settings.customCalendar}
            onChange={(next) => update({ customCalendar: next })}
            resultCount={filtered.length}
            onConnectTrakt={() => openSettings("trakt")}
            overlay={railOverlay}
          />
        )}
      </div>

      {dayModal && dayModalItems.length > 0 && (
        <DayModal
          dateISO={dayModal}
          items={dayModalItems}
          onClose={() => setDayModal(null)}
          onOpenItem={(it) => {
            setDayModal(null);
            openItem(it);
          }}
          hideTypeTag={hideTypeTag}
        />
      )}

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </main>
  );
}
