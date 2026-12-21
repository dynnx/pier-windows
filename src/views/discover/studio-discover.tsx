import { useEffect, useState, type ReactNode, type RefObject } from "react";
import {
  BookOpen,
  Check,
  Clapperboard,
  Headphones,
  LayoutGrid,
  Pencil,
  RotateCcw,
} from "lucide-react";
import { BackToTop } from "@/components/back-to-top";
import { FloatingPageActions } from "@/components/floating-page-actions";
import { ScrollRootContext } from "@/components/row";
import { Button, EmptyState, UnderlineTabs, type TabItem } from "@/components/studio";
import { useInstallFeatures, useInstallFeaturesReady } from "@/lib/features/install";
import type { Meta } from "@/lib/cinemeta";
import type { LaneSource } from "@/lib/feed/featured/types";
import { pageOffOnServer } from "@/lib/server/info";
import { useT } from "@/lib/i18n";
import { SectionEditBar } from "./section-edit-bar";
import { StudioHero } from "./studio-hero";
import { StudioAnimeRows, StudioListenRows, StudioReadRows } from "./studio-tab-rows";

export type StudioDiscoverTab = "all" | "watch" | "read" | "listen";

const TAB_KEY = "harbor.discover.studioTab";
const TAB_EVENT = "harbor:discover-studio-tab";

/** Opens Discover on a tab, for example from search's Browse buttons. Pair with setView. */
export function requestStudioDiscoverTab(tab: StudioDiscoverTab) {
  try {
    localStorage.setItem(TAB_KEY, tab);
  } catch {
    // See readTab.
  }
  window.dispatchEvent(new CustomEvent<StudioDiscoverTab>(TAB_EVENT, { detail: tab }));
}

function readTab(): StudioDiscoverTab {
  try {
    const v = localStorage.getItem(TAB_KEY);
    if (v === "all" || v === "watch" || v === "read" || v === "listen") return v;
  } catch {
    // Storage can be unavailable in a locked-down WebView; the default tab is fine.
  }
  return "all";
}

/**
 * Studio's Discover page: "Discover" and Edit over a full-bleed hero carousel, then an
 * All / Watch / Read / Listen tab bar, then rows. Watch holds every row Discover already had (`watchRows`, still
 * customisable in edit mode) plus AniList anime; Read adds manga and books; Listen adds the
 * music chart; All shows everything.
 */
export function StudioDiscoverPage({
  scrollRef,
  scrollCb,
  scrollEl,
  contentDrag,
  featured,
  featuredSources,
  featuredReady,
  featuredHidden,
  editMode,
  hasChanges,
  onToggleEdit,
  onReset,
  onToggleFeatured,
  watchRows,
}: {
  scrollRef: RefObject<HTMLElement | null>;
  scrollCb: (el: HTMLElement | null) => void;
  scrollEl: HTMLElement | null;
  contentDrag: { "data-tauri-drag-region"?: string };
  featured: Meta[];
  featuredSources: ReadonlyMap<string, LaneSource>;
  featuredReady: boolean;
  featuredHidden: boolean;
  editMode: boolean;
  hasChanges: boolean;
  onToggleEdit: () => void;
  onReset: () => void;
  onToggleFeatured: () => void;
  watchRows: ReactNode;
}) {
  const t = useT();
  const [tab, setTabState] = useState<StudioDiscoverTab>(readTab);
  const setTab = (next: StudioDiscoverTab) => {
    setTabState(next);
    try {
      localStorage.setItem(TAB_KEY, next);
    } catch {
      // See readTab.
    }
  };
  useEffect(() => {
    const onTab = (e: Event) => setTabState((e as CustomEvent<StudioDiscoverTab>).detail);
    window.addEventListener(TAB_EVENT, onTab);
    return () => window.removeEventListener(TAB_EVENT, onTab);
  }, []);
  // Row editing applies to the Watch rows, so editing always shows them.
  // Music needs the installed app, so Harbor Server has no Listen tab.
  const listenTab = !pageOffOnServer("music");
  const shownTab: StudioDiscoverTab =
    (editMode && tab !== "watch") || (tab === "listen" && !listenTab) ? "all" : tab;
  const tabs: TabItem<StudioDiscoverTab>[] = [
    { id: "all", label: t("All"), icon: <LayoutGrid size={15} strokeWidth={2} aria-hidden /> },
    {
      id: "watch",
      label: t("Watch"),
      icon: <Clapperboard size={15} strokeWidth={2} aria-hidden />,
    },
    { id: "read", label: t("Read"), icon: <BookOpen size={15} strokeWidth={2} aria-hidden /> },
    ...(listenTab
      ? [
          {
            id: "listen" as const,
            label: t("Listen"),
            icon: <Headphones size={15} strokeWidth={2} aria-hidden />,
          },
        ]
      : []),
  ];
  const features = useInstallFeatures();
  const featuresReady = useInstallFeaturesReady();
  // Until the app answers, assume the features are on so the rows show their skeletons.
  const readOn = !featuresReady || features.manga || features.ebook;
  const listenOn = !featuresReady || features.music;
  const heroHasContent = !featuredReady || featured.length > 0;
  const showHero = (editMode || !featuredHidden) && heroHasContent;

  const actions = (
    <div className="flex items-center gap-2">
      {editMode && hasChanges && (
        <Button variant="ghost" size="sm" onClick={onReset}>
          <RotateCcw size={13} strokeWidth={2.2} aria-hidden />
          {t("Reset")}
        </Button>
      )}
      <Button
        variant={editMode ? "primary" : "ghost"}
        size="sm"
        aria-pressed={editMode}
        onClick={onToggleEdit}
      >
        {editMode ? (
          <Check size={14} strokeWidth={2.4} aria-hidden />
        ) : (
          <Pencil size={13} strokeWidth={2.2} aria-hidden />
        )}
        {editMode ? t("Done") : t("Edit")}
      </Button>
    </div>
  );

  const header = (
    <header
      className={`flex items-center gap-4 px-[var(--studio-page-x)] pt-[var(--studio-page-top)] ${
        showHero ? "absolute inset-x-0 top-0 z-10" : "pb-6"
      }`}
    >
      <h1 className="shrink-0 text-[length:var(--studio-text-title)] font-semibold leading-8 tracking-[-0.01em] text-ink">
        {t("Discover")}
      </h1>
      <div className="ms-auto">{actions}</div>
    </header>
  );

  // The kinds switch sits where the rows begin, as a tab bar, instead of crowding the window's
  // top edge next to the title.
  const kinds = (
    <div className="px-[var(--studio-page-x)] pt-6">
      <UnderlineTabs tabs={tabs} value={shownTab} onChange={setTab} label={t("Discover")} />
    </div>
  );

  return (
    <main
      ref={scrollCb}
      data-art-page=""
      className="relative flex-1 overflow-y-auto overflow-x-hidden pb-20"
    >
      <ScrollRootContext.Provider value={scrollEl}>
        <div {...contentDrag} data-context-page-background className="flex flex-col">
          {showHero ? (
            <div className="relative">
              <div className={featuredHidden ? "pointer-events-none opacity-40" : ""}>
                <StudioHero
                  items={featuredReady ? featured : []}
                  sources={featuredSources}
                  ready={featuredReady}
                />
              </div>
              {header}
            </div>
          ) : (
            header
          )}
          {editMode && (
            <div className="px-[var(--studio-page-x)] pt-4">
              <SectionEditBar
                name={t("Featured & Recommended")}
                hidden={featuredHidden}
                onToggle={onToggleFeatured}
              />
            </div>
          )}
          {kinds}
          <div key={shownTab} className="studio-anim-fade-in pt-6">
            {shownTab === "all" && (
              <>
                <StudioAnimeRows />
                {watchRows}
                <StudioReadRows />
                <StudioListenRows />
              </>
            )}
            {shownTab === "watch" && (
              <>
                {watchRows}
                <StudioAnimeRows />
              </>
            )}
            {shownTab === "read" &&
              (readOn ? (
                <StudioReadRows />
              ) : (
                <EmptyState
                  icon={<BookOpen size={20} aria-hidden />}
                  title={t("Nothing to read here yet")}
                  description={t("Manga and eBooks are turned off in this copy of Pier.")}
                />
              ))}
            {shownTab === "listen" &&
              (listenOn ? (
                <StudioListenRows />
              ) : (
                <EmptyState
                  icon={<Headphones size={20} aria-hidden />}
                  title={t("Music needs the Pier app")}
                  description={t("Music is not available in this copy of Pier.")}
                />
              ))}
          </div>
        </div>
      </ScrollRootContext.Provider>
      <BackToTop scrollRef={scrollRef} />
      {editMode && (
        <FloatingPageActions>
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-edge bg-elevated/95 p-1.5 shadow-[var(--studio-shadow-pop)] backdrop-blur-md">
            {actions}
          </div>
        </FloatingPageActions>
      )}
    </main>
  );
}
