import {
  BarChart3,
  Bookmark,
  Check,
  Clock,
  Eye,
  EyeOff,
  HardDrive,
  Library,
  SlidersHorizontal,
} from "lucide-react";
import { UiIcon } from "@/components/ui-icon";
import { Profiled } from "@/components/profiled";
import { AnchoredMenu } from "@/components/anchored-menu";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import traktLogo from "@/assets/trakt.svg";
import anilistLogo from "@/assets/anilist.png";
import simklLogo from "@/assets/simkl.png";
import publicmetadbLogo from "@/assets/publicmetadb.svg";
import letterboxdLogo from "@/assets/addon-logos/letterboxd.png";
import { MalLogo } from "@/components/icons/mal-logo";
import { useAnilist } from "@/lib/anilist/provider";
import { useMal } from "@/lib/mal/provider";
import { useSimkl } from "@/lib/simkl/provider";
import { usePublicMetaDb } from "@/lib/publicmetadb/provider";
import { useTrakt } from "@/lib/trakt/provider";
import { useScrollMemory, useView } from "@/lib/view";
import { useSettings } from "@/lib/settings";
import { useContentDrag } from "@/lib/window-drag";
import { useT } from "@/lib/i18n";
import { libraryTabOffInBrowser } from "@/lib/web/unavailable";
import { watchlistHas } from "@/lib/watchlist";
import { useLetterboxd } from "@/lib/stremboxd/provider";
import { AnilistTab } from "./library/anilist-tab";
import { HistoryTab } from "./library/history-tab";
import { LocalTab } from "./library/local-tab";
import { MalTab } from "./library/mal-tab";
import { MyListsTab } from "./library/my-lists-tab";
import { MyGroupsTab } from "./library/my-groups-tab";
import { FavoritesTab } from "./library/favorites-tab";
import { TabBtn, type Tab } from "./library/shared";
import {
  hasHiddenAvailableTab,
  hiddenLibraryTabs,
  isLibraryTabShown,
  toggleHiddenLibraryTab,
} from "./library/tab-visibility";
import { pushBackHandler } from "@/lib/back-intercept";
import { advanceFocus } from "@/lib/keyboard-navigation";
import { isBackKey } from "@/lib/keyboard-navigation/geometry";
import { SimklTab } from "./library/simkl-tab";
import { PublicMetaDbTab } from "./library/publicmetadb-tab";
import { TraktTab } from "./library/trakt-tab";
import { WatchlistTab } from "./library/watchlist-tab";
import { LetterboxdTab } from "./library/letterboxd-tab";
import { MediaServersTab } from "./library/media-servers-tab";
import { AudiobooksTab, useAudiobookServers } from "./library/audiobooks-tab";
import { TorboxTab } from "./library/torbox-tab";
import { useLocalLibrary } from "@/lib/local-library";
import {
  mediaServerConnections,
  subscribeMediaServerConnections,
} from "@/lib/media-server/connections";
import { pushActivityHint } from "@/lib/discord/activity-hint";
import { HeroCarousel } from "@/components/hero-carousel";
import { StudioHero, buildStudioHeroSlides } from "./home/studio/studio-hero";
import { LibraryFeaturedProvider, useLibraryFeatured } from "./library/featured-context";
import { pickFeatured } from "./library/featured-picks";
import { useIsStudio } from "@/chrome/studio/use-studio";
import { StudioLibraryHeader } from "./library/studio/studio-header";

const LIBRARY_TAB_KEY = "harbor.library.tab";

function readSavedTab(): Tab {
  try {
    let v = localStorage.getItem(LIBRARY_TAB_KEY);
    const migrated = "harbor.library.tab.split.v1";
    if (!localStorage.getItem(migrated)) {
      localStorage.setItem(migrated, "1");
      if (v === "watchlist") {
        localStorage.setItem(LIBRARY_TAB_KEY, "library");
        v = "library";
      }
    }
    if (
      v === "library" ||
      v === "watchlist" ||
      v === "history" ||
      v === "local" ||
      v === "media-servers" ||
      v === "audiobooks" ||
      v === "torbox" ||
      v === "lists" ||
      v === "groups" ||
      v === "favorites" ||
      v === "trakt" ||
      v === "anilist" ||
      v === "simkl" ||
      v === "publicmetadb" ||
      v === "letterboxd" ||
      v === "mal"
    )
      return v;
  } catch {}
  return "library";
}

export function LibraryView({ active }: { active: boolean }) {
  const [tab, setTab] = useState<Tab>(readSavedTab);
  const { settings } = useSettings();
  const { isConnected: traktConnected } = useTrakt();
  const { isConnected: anilistConnected } = useAnilist();
  const { isConnected: malConnected } = useMal();
  const { isConnected: simklConnected } = useSimkl();
  const { isConnected: pmdbConnected } = usePublicMetaDb();
  const lb = useLetterboxd();
  const hasAudiobooks = useAudiobookServers().length > 0;
  const connectedSources = useConnectedSources(hasAudiobooks);
  const scrollRef = useRef<HTMLElement>(null);
  const studio = useIsStudio();
  const [titleCounts, setTitleCounts] = useState<{ library?: number; watchlist?: number }>({});
  const reportLibraryCount = useCallback(
    (n: number) => setTitleCounts((c) => (c.library === n ? c : { ...c, library: n })),
    [],
  );
  const reportWatchlistCount = useCallback(
    (n: number) => setTitleCounts((c) => (c.watchlist === n ? c : { ...c, watchlist: n })),
    [],
  );
  const openAudiobooks = useCallback(() => setTab("audiobooks"), []);
  useScrollMemory("library", scrollRef, active);
  const contentDrag = useContentDrag();
  useEffect(() => {
    const openGroup = () => setTab("groups");
    window.addEventListener("harbor:open-library-group", openGroup);
    return () => window.removeEventListener("harbor:open-library-group", openGroup);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LIBRARY_TAB_KEY, tab);
    } catch {}
  }, [tab]);

  useEffect(() => {
    if (tab === "trakt" && !traktConnected) setTab("library");
  }, [tab, traktConnected]);

  useEffect(() => {
    if (tab === "audiobooks" && !hasAudiobooks) setTab("library");
  }, [tab, hasAudiobooks]);

  useEffect(() => {
    if (tab === "anilist" && !anilistConnected) setTab("library");
  }, [tab, anilistConnected]);

  useEffect(() => {
    if (tab === "simkl" && !simklConnected) setTab("library");
  }, [tab, simklConnected]);

  useEffect(() => {
    if (tab === "publicmetadb" && !pmdbConnected) setTab("library");
  }, [tab, pmdbConnected]);

  useEffect(() => {
    if (tab === "letterboxd" && !lb.isActive) setTab("library");
  }, [tab, lb.isActive]);

  useEffect(() => {
    if (tab === "mal" && !malConnected) setTab("library");
  }, [tab, malConnected]);

  useEffect(() => {
    if (!active) return;
    const label =
      tab === "watchlist"
        ? "Browsing their watchlist"
        : tab === "history"
          ? "Browsing their watch history"
          : tab === "lists"
            ? "Browsing their lists"
            : tab === "trakt"
              ? "Browsing their Trakt library"
              : tab === "simkl"
                ? "Browsing their Simkl library"
                : tab === "letterboxd"
                  ? "Browsing their Letterboxd library"
                  : tab === "mal"
                    ? "Browsing their MyAnimeList library"
                    : "Browsing their Stremio library";
    return pushActivityHint({ details: label, state: "Library" });
  }, [active, tab]);

  return (
    <main
      ref={scrollRef}
      data-harbor-library
      className={
        studio
          ? "flex-1 overflow-y-auto px-[var(--studio-page-x)] pt-[var(--studio-page-top)] pb-14"
          : "flex-1 overflow-y-auto px-5 pt-24 pb-14 sm:px-8 lg:px-[var(--page-x,3rem)] lg:pt-28"
      }
    >
      <LibraryFeaturedProvider>
        <div
          {...contentDrag}
          data-context-page-background
          className={studio ? "flex flex-col gap-2" : "flex flex-col gap-7"}
        >
          {settings.libraryHero && <LibraryHero tabKey={tab} />}
          <Header
            active={active}
            tab={tab}
            onTab={setTab}
            traktConnected={traktConnected}
            anilistConnected={anilistConnected}
            malConnected={malConnected}
            simklConnected={simklConnected}
            pmdbConnected={pmdbConnected}
            lbConnected={lb.isActive}
            connectedSources={connectedSources}
            studio={studio}
            titleCount={
              tab === "library"
                ? (titleCounts.library ?? null)
                : tab === "watchlist"
                  ? (titleCounts.watchlist ?? null)
                  : null
            }
          />
          {LIST_TABS.includes(tab) && <LibrarySubTabs tab={tab} ids={LIST_TABS} onTab={setTab} />}
          {SOURCE_TABS.includes(tab) && (
            <LibrarySubTabs
              tab={tab}
              ids={connectedSources.includes(tab) ? connectedSources : [tab, ...connectedSources]}
              onTab={setTab}
            />
          )}
          {tab === "library" && (
            <Profiled id="library.collection">
              <WatchlistTab
                mode="library"
                scrollRef={scrollRef}
                onCount={studio ? reportLibraryCount : undefined}
                onOpenAudiobooks={hasAudiobooks ? openAudiobooks : undefined}
              />
            </Profiled>
          )}
          {tab === "watchlist" && (
            <Profiled id="library.watchlist">
              <WatchlistTab
                mode="watchlist"
                scrollRef={scrollRef}
                onCount={studio ? reportWatchlistCount : undefined}
                onOpenAudiobooks={hasAudiobooks ? openAudiobooks : undefined}
              />
            </Profiled>
          )}
          {tab === "history" && (
            <Profiled id="library.history">
              <HistoryTab />
            </Profiled>
          )}
          {tab === "local" && <LocalTab scrollRef={scrollRef} />}
          {tab === "media-servers" && <MediaServersTab scrollRef={scrollRef} />}
          {tab === "audiobooks" && hasAudiobooks && <AudiobooksTab scrollRef={scrollRef} />}
          {tab === "torbox" && <TorboxTab />}
          {tab === "lists" && <MyListsTab />}
          {tab === "groups" && <MyGroupsTab />}
          {tab === "favorites" && <FavoritesTab />}
          {tab === "trakt" && traktConnected && <TraktTab />}
          {tab === "anilist" && anilistConnected && <AnilistTab />}
          {tab === "simkl" && simklConnected && <SimklTab />}
          {tab === "publicmetadb" && pmdbConnected && <PublicMetaDbTab />}
          {tab === "letterboxd" && lb.isActive && <LetterboxdTab />}
          {tab === "mal" && malConnected && <MalTab />}
        </div>
      </LibraryFeaturedProvider>
    </main>
  );
}

// The tab bar keeps four tabs. Lists, groups and favorites share "Lists"; folders, media
// servers, TorBox and audiobooks share "Sources", which shows only once one of them is set up.
const LIST_TABS: Tab[] = ["lists", "groups", "favorites"];
const SOURCE_TABS: Tab[] = ["local", "media-servers", "torbox", "audiobooks"];

function useConnectedSources(hasAudiobooks: boolean): Tab[] {
  const { settings } = useSettings();
  const local = useLocalLibrary().length > 0;
  const [servers, setServers] = useState(() => mediaServerConnections().length > 0);
  useEffect(
    () => subscribeMediaServerConnections(() => setServers(mediaServerConnections().length > 0)),
    [],
  );
  const torbox = !!settings.tbKey?.trim();
  return SOURCE_TABS.filter(
    (id) =>
      !libraryTabOffInBrowser(id) &&
      (id === "local"
        ? local
        : id === "media-servers"
          ? servers
          : id === "torbox"
            ? torbox
            : hasAudiobooks),
  );
}

function LibrarySubTabs({ tab, ids, onTab }: { tab: Tab; ids: Tab[]; onTab: (tab: Tab) => void }) {
  const t = useT();
  const label: Partial<Record<Tab, string>> = {
    lists: t("My lists"),
    groups: t("Groups"),
    favorites: t("Favorites"),
    local: t("Folders"),
    "media-servers": t("Media servers"),
    torbox: "TorBox",
    audiobooks: t("Audiobooks"),
  };
  if (ids.length < 2) return null;
  return (
    <div role="tablist" className="mb-4 flex flex-wrap gap-1.5">
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={tab === id}
          onClick={() => onTab(id)}
          className={`h-8 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
            tab === id ? "bg-ink text-canvas" : "bg-white/[0.06] text-ink-muted hover:text-ink"
          }`}
        >
          {label[id] ?? id}
        </button>
      ))}
    </div>
  );
}

/**
 * Featured carousel above the tab bar, drawn from whatever the open tab is
 * showing. Hidden below two slides so a small or unhydrated tab doesn't render
 * a dead carousel.
 */
function LibraryHero({ tabKey }: { tabKey: Tab }) {
  const metas = useLibraryFeatured();
  const slides = useMemo(
    () => pickFeatured(metas, tabKey).map((meta) => ({ meta })),
    [metas, tabKey],
  );
  const studio = useIsStudio();
  const { settings } = useSettings();
  const studioSlides = useMemo(
    () => (studio ? buildStudioHeroSlides([], [], slides) : []),
    [studio, slides],
  );
  if (slides.length < 2) return null;
  // Studio shows the same hero as Home, full width at the top of the page.
  if (studio)
    return (
      <div
        className="-mx-[var(--studio-page-x)] -mt-[var(--studio-page-top)] mb-2"
        style={{ ["--studio-home-x" as string]: "var(--studio-page-x)" }}
      >
        <StudioHero page="library" slides={studioSlides} playTrailers={settings.heroTrailers} />
      </div>
    );
  return <HeroCarousel slides={slides} />;
}

function Header({
  active,
  tab,
  onTab,
  traktConnected,
  anilistConnected,
  malConnected,
  simklConnected,
  pmdbConnected,
  lbConnected,
  connectedSources,
  studio = false,
  titleCount = null,
}: {
  connectedSources: Tab[];
  studio?: boolean;
  titleCount?: number | null;
  active: boolean;
  tab: Tab;
  onTab: (t: Tab) => void;
  traktConnected: boolean;
  anilistConnected: boolean;
  malConnected: boolean;
  simklConnected: boolean;
  pmdbConnected: boolean;
  lbConnected: boolean;
}) {
  const t = useT();
  const { setView } = useView();
  const { settings, update } = useSettings();
  const tabsButtonRef = useRef<HTMLButtonElement>(null);
  const tabsMenuRef = useRef<HTMLDivElement>(null);
  const tabsMenuId = useId();
  const tabsMenuLabelId = useId();
  const [tabsMenuOpen, setTabsMenuOpen] = useState(false);
  const closeTabsMenu = useCallback((restoreFocus: boolean) => {
    setTabsMenuOpen(false);
    const trigger = tabsButtonRef.current;
    if (restoreFocus && trigger) advanceFocus(trigger);
  }, []);
  const dismissTabsMenu = useCallback(
    () => closeTabsMenu(!!tabsMenuRef.current?.contains(document.activeElement)),
    [closeTabsMenu],
  );
  useEffect(() => {
    if (!tabsMenuOpen) return;
    // Same as Dropdown: the shell handles Back before window key listeners, so the
    // open menu takes Back first and keyboard or controller Back cannot leave the page.
    const removeBack = pushBackHandler(() => {
      closeTabsMenu(true);
      return true;
    });
    const onKey = (e: KeyboardEvent) => {
      if (!isBackKey(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      closeTabsMenu(true);
    };
    window.addEventListener("keydown", onKey, true);
    const frame = requestAnimationFrame(() => {
      const first = tabsMenuRef.current?.querySelector<HTMLElement>("button");
      if (first) advanceFocus(first);
    });
    return () => {
      cancelAnimationFrame(frame);
      removeBack();
      window.removeEventListener("keydown", onKey, true);
    };
  }, [tabsMenuOpen, closeTabsMenu]);
  // The Library view stays mounted, so a hotkey that changes view must not leave the menu open.
  useEffect(() => {
    if (!active) setTabsMenuOpen(false);
  }, [active]);
  const hidden = useMemo(
    () => hiddenLibraryTabs(settings.libraryHiddenTabs),
    [settings.libraryHiddenTabs],
  );
  const toggleTab = (id: Tab) => {
    const next = toggleHiddenLibraryTab(hidden, id);
    update({ libraryHiddenTabs: next });
    if (id === tab && next.includes(id)) onTab("library");
  };
  // The grouped tabs take the id of the page inside them that is open, so the bar shows them active.
  const sourceId = SOURCE_TABS.includes(tab) ? tab : connectedSources[0];
  const tabs: { id: Tab; label: string; icon: ReactNode }[] = [
    { id: "library", label: t("Library"), icon: <Library size={14} strokeWidth={2.2} /> },
    { id: "watchlist", label: t("Watchlist"), icon: <Bookmark size={14} strokeWidth={2.2} /> },
    { id: "history", label: t("History"), icon: <Clock size={14} strokeWidth={2.2} /> },
    {
      id: LIST_TABS.includes(tab) ? tab : "lists",
      label: t("Lists"),
      icon: <UiIcon name="list" className="h-3.5 w-3.5" />,
    },
  ];
  if (sourceId)
    tabs.push({
      id: sourceId,
      label: t("Sources"),
      icon: <HardDrive size={14} strokeWidth={2.2} />,
    });
  if (traktConnected)
    tabs.push({
      id: "trakt",
      label: "Trakt",
      icon: <img src={traktLogo} alt="" className="h-3.5 w-3.5 object-contain" />,
    });
  if (anilistConnected)
    tabs.push({
      id: "anilist",
      label: "AniList",
      icon: <img src={anilistLogo} alt="" className="h-3.5 w-3.5 rounded-[3px] object-contain" />,
    });
  if (malConnected)
    tabs.push({ id: "mal", label: "MAL", icon: <MalLogo className="h-3.5 w-3.5" /> });
  if (simklConnected)
    tabs.push({
      id: "simkl",
      label: "Simkl",
      icon: <img src={simklLogo} alt="" className="h-3.5 w-3.5 object-contain" />,
    });
  if (pmdbConnected)
    tabs.push({
      id: "publicmetadb",
      label: "PMDB",
      icon: (
        <img src={publicmetadbLogo} alt="" className="h-3.5 w-3.5 rounded-[3px] object-contain" />
      ),
    });
  if (lbConnected)
    tabs.push({
      id: "letterboxd",
      label: "Letterboxd",
      icon: (
        <img src={letterboxdLogo} alt="" className="h-3.5 w-3.5 rounded-[3px] object-contain" />
      ),
    });
  const hasHiddenTabs = hasHiddenAvailableTab(
    tabs.map((entry) => entry.id),
    hidden,
  );
  if (studio)
    return (
      <StudioLibraryHeader
        tabs={tabs.map((entry) =>
          entry.id === "library" ? { ...entry, label: t("Titles") } : entry,
        )}
        shownIds={
          new Set(tabs.filter((entry) => isLibraryTabShown(entry.id, hidden, tab)).map((e) => e.id))
        }
        tab={tab}
        onTab={onTab}
        hidden={hidden}
        onToggleTab={toggleTab}
        count={titleCount}
        hero={settings.libraryHero}
        onToggleHero={() => update({ libraryHero: !settings.libraryHero })}
        onStats={settings.wrappedButton ? () => setView("wrapped") : undefined}
      />
    );
  return (
    <header className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-6">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-[0.28em] text-ink-subtle">
            {t("My library")}
          </span>
          <h1 className="font-display text-[44px] font-medium leading-[1.05] text-ink">
            {t("Your collection.")}
          </h1>
          <p className="text-[14px] leading-snug text-ink-muted">
            {t(
              "Library is everything from Stremio, Trakt, and this device. Watchlist is only titles you haven't watched yet. History is what you've watched. Local is files on your computer.",
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-4 self-center">
          <button
            ref={tabsButtonRef}
            type="button"
            onClick={() => (tabsMenuOpen ? closeTabsMenu(false) : setTabsMenuOpen(true))}
            aria-expanded={tabsMenuOpen}
            aria-controls={tabsMenuOpen ? tabsMenuId : undefined}
            title={t("Choose which tabs appear in your library")}
            className={`flex items-center gap-1.5 text-[13px] font-medium transition-colors ${
              tabsMenuOpen || hasHiddenTabs ? "text-ink" : "text-ink-muted hover:text-ink"
            }`}
          >
            <SlidersHorizontal size={15} strokeWidth={2} />
            {t("Tabs")}
          </button>
          <button
            type="button"
            onClick={() => update({ libraryHero: !settings.libraryHero })}
            title={t("Show a featured banner at the top of your library")}
            className={`flex items-center gap-1.5 text-[13px] font-medium transition-colors ${
              settings.libraryHero ? "text-ink" : "text-ink-muted hover:text-ink"
            }`}
          >
            {settings.libraryHero ? (
              <Eye size={15} strokeWidth={2} />
            ) : (
              <EyeOff size={15} strokeWidth={2} />
            )}
            {t("Featured")}
          </button>
          {settings.wrappedButton && (
            <button
              type="button"
              onClick={() => setView("wrapped")}
              className="flex items-center gap-1.5 text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
            >
              <BarChart3 size={15} strokeWidth={2} />
              {t("Stats")}
            </button>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1 overflow-x-auto border-b border-edge-soft [&>button]:shrink-0">
        {tabs
          .filter((entry) => isLibraryTabShown(entry.id, hidden, tab))
          .map((entry) => (
            <TabBtn key={entry.id} active={tab === entry.id} onClick={() => onTab(entry.id)}>
              {entry.icon}
              {entry.label}
            </TabBtn>
          ))}
      </div>
      <AnchoredMenu
        anchorRef={tabsButtonRef}
        open={tabsMenuOpen}
        onClose={dismissTabsMenu}
        width={240}
      >
        <div
          ref={tabsMenuRef}
          id={tabsMenuId}
          role="group"
          aria-labelledby={tabsMenuLabelId}
          data-tv-focus-scope
          className="animate-menu-pop flex min-h-0 flex-col overflow-hidden rounded-md bg-elevated shadow-[0_18px_44px_-18px_rgba(0,0,0,0.85)]"
        >
          <div className="shrink-0 px-3 pt-2.5 pb-1.5">
            <span
              id={tabsMenuLabelId}
              className="text-[10.5px] font-medium uppercase tracking-wider text-ink-subtle"
            >
              {t("Show tabs")}
            </span>
          </div>
          <div className="max-h-[352px] min-h-0 overflow-y-auto pb-1">
            {tabs
              .filter((entry) => entry.id !== "library")
              .map((entry) => {
                const shown = !hidden.has(entry.id);
                return (
                  <button
                    key={entry.id}
                    type="button"
                    aria-pressed={shown}
                    onClick={() => toggleTab(entry.id)}
                    className="flex min-h-[40px] w-full items-center gap-2.5 px-3 py-2 text-start text-[13px] text-ink-muted transition-colors hover:bg-raised hover:text-ink"
                  >
                    <span
                      className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] transition-colors ${
                        shown
                          ? "bg-accent text-canvas"
                          : "bg-canvas ring-1 ring-inset ring-edge-soft"
                      }`}
                    >
                      {shown && <Check size={12} strokeWidth={3} />}
                    </span>
                    <span className="flex shrink-0 items-center">{entry.icon}</span>
                    <span className="flex-1 truncate">{entry.label}</span>
                  </button>
                );
              })}
          </div>
        </div>
      </AnchoredMenu>
    </header>
  );
}

void watchlistHas;
