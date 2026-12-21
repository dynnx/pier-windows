import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Info, Star, X } from "lucide-react";
import {
  Chip,
  MenuItem,
  PageHeader,
  Popover,
  SearchField,
  Select,
  UnderlineTabs,
  staggerStyle,
  type TabItem,
} from "@/components/studio";
import { useT, useUiLanguage } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import {
  channelSources,
  isPlaylistOn,
  playlistIdOf,
  toPlaylistSource,
} from "@/lib/iptv/playlist-sources";
import { usePlaylists } from "@/lib/iptv/playlists-store";
import { useScrollMemory, useView } from "@/lib/view";
import { useLocalBackCapability } from "@/lib/use-local-back-capability";
import { FAVORITES_GROUP_KEY, useFavorites } from "@/lib/iptv/favorites";
import { clearPlaylistCache, getCachedPlaylist } from "@/lib/iptv/store";
import { pushActivityHint } from "@/lib/discord/activity-hint";
import {
  recentChannels,
  recordChannelPlay,
  useChannelStatsVersion,
} from "@/lib/iptv/channel-stats";
import { liveChannelSource } from "@/lib/iptv/playback-source";
import { arabicAwareMatch } from "@/lib/iptv/rtl";
import { computeTvgIdCounts, epgProgramsForChannel } from "@/lib/iptv/epg-resolver";
import type { EpgProgram, IptvChannel, IptvPlaylist, IptvPlaylistSource } from "@/lib/iptv/types";
import { usePlaylistMutations } from "../hooks/use-playlist-mutations";
import { synthChannelMeta, useLiveActions } from "../hooks/use-live-actions";
import { useAllPlaylists } from "../hooks/use-all-playlists";
import { useChannelPipeline } from "../hooks/use-channel-pipeline";
import { nowOn, useEpg, useNowTick } from "../hooks/use-epg";
import { useXtreamEpgFallback } from "../hooks/use-xtream-epg-fallback";
import { useIptvPlaylist } from "../hooks/use-iptv-playlist";
import { ErrorBlock, NothingOn } from "../channel-grid";
import { PlaylistEmpty } from "../playlist-empty";
import { LiveHome } from "../live-home";
import { supportsMultiview, VIEW_MODE_EVENT, type ViewMode } from "../view-mode-toggle";
import { MultiviewView } from "../../multiview";
import { ChannelTile, channelNumber } from "./channel-tile";
import { clearHiddenChannels, setChannelHidden, useHiddenChannels } from "./hidden-channels";
import { StudioChannelPage, type ChannelSourceOption } from "./studio-channel-page";
import { StudioChannelsTab } from "./studio-channels-tab";
import { StudioGuide, dayStart } from "./studio-guide";
import { StudioMatches } from "./studio-matches";
import { StudioSourcesTab, sourceLacksGuide } from "./studio-sources-tab";
import { StudioTimePicker } from "./studio-time-picker";
import "./studio-live.css";

type Tab = "guide" | "channels" | "now" | "multiview" | "sources";

const ACTIVE_KEY = "harbor.iptv.active";
const EMPTY_CHANNELS: IptvChannel[] = [];
const SPAN_MINUTES = 180;
const MAX_CHIPS = 10;
const HOUR_MS = 3_600_000;

// The Live layer is dropped a few seconds after the player opens and mounted again on return,
// so the page the user was on (tab, channel page, filters) is kept here between mounts.
const memory: {
  tab: Tab;
  channel: IptvChannel | null;
  group: string | null;
  query: string;
  windowStart: number | null;
} = { tab: "guide", channel: null, group: null, query: "", windowStart: null };

function readActiveId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

function writeActiveId(id: string | null) {
  try {
    if (id) localStorage.setItem(ACTIVE_KEY, id);
    else localStorage.removeItem(ACTIVE_KEY);
  } catch {}
}

function tabFromMode(mode: ViewMode): Tab {
  if (mode === "grid") return "channels";
  if (mode === "home") return "now";
  if (mode === "multiview") return supportsMultiview() ? "multiview" : "guide";
  return "guide";
}

const QUALITY_WORDS = /\b(4k|uhd|fhd|hd|sd|hevc|h\.?265|\d{3,4}[pi])\b/g;

function sameChannelKey(name: string): string {
  return name
    .toLowerCase()
    .replace(QUALITY_WORDS, " ")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

function useLocalHourStart(nowMs: number): number {
  return Math.floor(nowMs / HOUR_MS) * HOUR_MS;
}

function zoneCity(): string | null {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const city = zone?.split("/").pop();
    return city ? city.replace(/_/g, " ") : null;
  } catch {
    return null;
  }
}

/**
 * Live TV in the Studio look: title with today's date, Guide · Channels · On now · Multiview ·
 * Sources tabs, recent channels, category chips, search over channels and programs, a time
 * picker, today's matches and the guide. Playing a channel opens its page underneath the player,
 * so Back lands there with the stream still running in the corner.
 */
export function StudioLiveView({ active }: { active: boolean }) {
  const t = useT();
  const locale = useUiLanguage();
  const { settings } = useSettings();
  const { openMeta, openPlayer, player } = useView();
  const sources = usePlaylists();
  const allSources = useMemo(() => channelSources(sources), [sources]);
  const managedSources = useMemo(() => sources.map(toPlaylistSource), [sources]);
  const offSources = useMemo(
    () => new Set(sources.filter((s) => !isPlaylistOn(s)).map((s) => s.id)),
    [sources],
  );

  const [activeId, setActiveId] = useState<string | null>(() => readActiveId());
  useEffect(() => {
    if (allSources.length === 0) {
      if (activeId !== null) {
        setActiveId(null);
        writeActiveId(null);
      }
      return;
    }
    if (!activeId || !allSources.find((s) => s.id === activeId)) {
      const fallback = allSources[0]?.id ?? null;
      setActiveId(fallback);
      writeActiveId(fallback);
    }
  }, [allSources, activeId]);
  const selectActive = useCallback((id: string | null) => {
    setActiveId(id);
    writeActiveId(id);
  }, []);

  const activeSource: IptvPlaylistSource | null = useMemo(() => {
    if (!activeId) return null;
    return allSources.find((s) => s.id === activeId) ?? null;
  }, [activeId, allSources]);

  const { state, refresh } = useIptvPlaylist(active ? activeSource : null);
  const cachedForActive = getCachedPlaylist(activeSource?.id ?? "");
  const playlist =
    state.kind === "ready"
      ? state.playlist
      : cachedForActive && cachedForActive.id === activeId
        ? cachedForActive
        : null;
  const {
    index: baseEpg,
    loading: epgLoading,
    error: epgError,
    configured: epgConfigured,
  } = useEpg(active ? activeSource : null);
  const [epgErrorHidden, setEpgErrorHidden] = useState<string | null>(null);
  const epgErrorShown = epgError && epgError !== epgErrorHidden ? epgError : null;
  const epg = useXtreamEpgFallback(activeSource, playlist?.channels ?? EMPTY_CHANNELS, baseEpg);
  const nowMs = useNowTick(30_000);

  const favorites = useFavorites();
  const hidden = useHiddenChannels();

  const [tab, setTabState] = useState<Tab>(() =>
    memory.tab === "multiview" && !supportsMultiview() ? "guide" : memory.tab,
  );
  const [pageChannel, setPageChannelState] = useState<IptvChannel | null>(() => memory.channel);
  const [group, setGroupState] = useState<string | null>(() => memory.group);
  const [query, setQueryState] = useState(() => memory.query);
  const [windowOverride, setWindowOverride] = useState<number | null>(() => memory.windowStart);
  const setTab = useCallback((next: Tab) => {
    memory.tab = next;
    memory.channel = null;
    setTabState(next);
    setPageChannelState(null);
  }, []);
  const setPageChannel = useCallback((ch: IptvChannel | null) => {
    memory.channel = ch;
    setPageChannelState(ch);
  }, []);
  const setGroup = useCallback((g: string | null) => {
    memory.group = g;
    setGroupState(g);
  }, []);
  const setQuery = useCallback((q: string) => {
    memory.query = q;
    setQueryState(q);
  }, []);
  const changeWindow = useCallback((start: number | null) => {
    memory.windowStart = start;
    setWindowOverride(start);
  }, []);

  // Other screens ask Live for a mode (for example "open the guide"); map it onto a tab.
  useEffect(() => {
    const onRequest = (event: Event) =>
      setTab(tabFromMode((event as CustomEvent<ViewMode>).detail));
    window.addEventListener(VIEW_MODE_EVENT, onRequest);
    return () => window.removeEventListener(VIEW_MODE_EVENT, onRequest);
  }, [setTab]);

  const prevActiveId = useRef(activeId);
  useEffect(() => {
    if (prevActiveId.current === activeId) return;
    prevActiveId.current = activeId;
    setGroup(null);
    setQuery("");
  }, [activeId, setGroup, setQuery]);

  const atRoot = tab === "guide" && !pageChannel && !query && group === null;
  useLocalBackCapability(active && sources.length > 0 && !atRoot);
  useEffect(() => {
    if (!active) return;
    const onLocalBack = (e: Event) => {
      if (sources.length === 0 || atRoot) return;
      e.preventDefault();
      if (pageChannel) {
        setPageChannel(null);
        return;
      }
      setTab("guide");
      setQuery("");
      setGroup(null);
    };
    window.addEventListener("harbor:local-back", onLocalBack);
    return () => window.removeEventListener("harbor:local-back", onLocalBack);
  }, [active, atRoot, pageChannel, setGroup, setPageChannel, setQuery, setTab, sources.length]);

  const [immersive, setImmersive] = useState(false);
  useEffect(() => {
    const onImm = (e: Event) => setImmersive((e as CustomEvent<boolean>).detail === true);
    window.addEventListener("harbor:immersive", onImm);
    return () => window.removeEventListener("harbor:immersive", onImm);
  }, []);
  useEffect(() => {
    if (tab !== "multiview" && immersive) setImmersive(false);
  }, [tab, immersive]);

  const region = settings.region || "US";
  const preferredLanguages =
    settings.preferredLanguages.length > 0 ? settings.preferredLanguages : ["English"];
  const inFavorites = group === FAVORITES_GROUP_KEY;
  const stubSources = useMemo(() => {
    const ids = new Set<string>();
    for (const f of favorites.items.values()) if (!f.url) ids.add(f.sourceId);
    return allSources.filter((s) => ids.has(s.id));
  }, [favorites.items, allSources]);
  const multiview = tab === "multiview";
  const allPlaylists = useAllPlaylists(
    multiview ? allSources : stubSources,
    multiview || (inFavorites && stubSources.length > 0),
  );

  const pipelineMode: ViewMode =
    tab === "channels"
      ? "grid"
      : tab === "multiview"
        ? "multiview"
        : tab === "now"
          ? "home"
          : "guide";
  const { sortedGroups, shownChannels, mvChannels, visible } = useChannelPipeline({
    playlist,
    region,
    preferredLanguages,
    mode: pipelineMode,
    group,
    query: tab === "channels" ? query : "",
    favorites,
    allPlaylists,
    allSources,
    offSources,
  });

  const {
    addPlaylist,
    removePlaylist,
    editPlaylist,
    togglePlaylist,
    reorderPlaylist,
    movePlaylistTop,
  } = usePlaylistMutations({ activeId, setActiveId: selectActive, refresh });
  const { handlePlayCatchup, exportPlaylist } = useLiveActions({ epg, activeId, playlist });
  const refreshActive = useCallback(() => {
    if (activeId) clearPlaylistCache(activeId);
    refresh();
  }, [activeId, refresh]);

  const numbers = useMemo(() => {
    const m = new Map<string, string>();
    shownChannels.forEach((ch, i) => m.set(ch.id, channelNumber(ch, i)));
    return m;
  }, [shownChannels]);
  const tvgIdCounts = useMemo(() => computeTvgIdCounts(shownChannels), [shownChannels]);

  // Playing opens the channel's page under the player, so Back docks the stream in the corner
  // over that page (the player's own docked-preview flow).
  const watch = useCallback(
    (ch: IptvChannel) => {
      recordChannelPlay(ch);
      const program = nowOn(epg, ch.tvgId, Date.now()).current?.title ?? undefined;
      setPageChannel(ch);
      openPlayer({ ...liveChannelSource(ch, ch.group ?? "Live", program), sportsDocked: false });
    },
    [epg, openPlayer, setPageChannel],
  );
  const catchup = useCallback(
    (ch: IptvChannel, p: EpgProgram) => {
      setPageChannel(ch);
      handlePlayCatchup(ch, p);
    },
    [handlePlayCatchup, setPageChannel],
  );
  const openChannel = useCallback(
    (ch: IptvChannel) => {
      setPageChannel(ch);
      scrollRef.current?.scrollTo({ top: 0 });
    },
    [setPageChannel],
  );

  const guideChannels = useMemo(() => {
    const base = hidden.size > 0 ? visible.filter((c) => !hidden.has(c.id)) : visible;
    if (tab !== "guide") return base;
    const q = query.trim().toLowerCase();
    if (!q) return base;
    const from = dayStart(nowMs) - 86_400_000;
    const to = dayStart(nowMs) + 4 * 86_400_000;
    const searchPrograms = !!epg && q.length >= 2;
    return base.filter((ch) => {
      if (arabicAwareMatch(`${ch.name} ${ch.group ?? ""}`, q)) return true;
      if (!searchPrograms) return false;
      const programs = epgProgramsForChannel(ch, epg, tvgIdCounts) ?? [];
      return programs.some(
        (p) => p.endMs > from && p.startMs < to && !!p.title && arabicAwareMatch(p.title, q),
      );
    });
  }, [visible, hidden, tab, query, epg, tvgIdCounts, nowMs]);

  const statsVersion = useChannelStatsVersion();
  const recent = useMemo(() => {
    const byId = new Map((playlist?.channels ?? EMPTY_CHANNELS).map((c) => [c.id, c] as const));
    return recentChannels(10, activeId ?? undefined)
      .filter((s) => !hidden.has(s.id))
      .map<IptvChannel>(
        (s) =>
          byId.get(s.id) ?? {
            id: s.id,
            tvgId: null,
            name: s.name,
            logo: s.logo,
            group: s.group,
            url: s.url,
            catchupSource: null,
            durationSec: null,
            attrs: {},
          },
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playlist?.channels, activeId, hidden, statsVersion]);

  const channelSourcesFor = useCallback(
    (ch: IptvChannel): ChannelSourceOption[] => {
      const key = sameChannelKey(ch.name);
      const nameOf = new Map(managedSources.map((s) => [s.id, s.name] as const));
      const out: ChannelSourceOption[] = [
        { channel: ch, sourceName: nameOf.get(playlistIdOf(ch.id)) ?? t("Live TV") },
      ];
      const seen = new Set([ch.url]);
      const lists: IptvPlaylist[] = [];
      for (const s of allSources) {
        const pl =
          s.id === activeId ? playlist : (allPlaylists.get(s.id) ?? getCachedPlaylist(s.id));
        if (pl) lists.push(pl);
      }
      for (const pl of lists) {
        for (const c of pl.channels) {
          if (seen.has(c.url) || sameChannelKey(c.name) !== key) continue;
          seen.add(c.url);
          out.push({ channel: c, sourceName: nameOf.get(pl.id) ?? pl.id });
          if (out.length >= 8) return out;
        }
      }
      return out;
    },
    [managedSources, allSources, activeId, playlist, allPlaylists, t],
  );

  const missingGuide = useMemo(() => {
    if (managedSources.some((s) => s.kind === "epg" && s.enabled !== false)) return 0;
    return allSources.filter(sourceLacksGuide).length;
  }, [managedSources, allSources]);

  const hourStart = useLocalHourStart(nowMs);
  const windowStart = windowOverride ?? hourStart;

  const scrollRef = useRef<HTMLElement>(null);
  useScrollMemory("live-studio", scrollRef, active);

  useEffect(() => {
    if (!active || tab !== "guide") return;
    return pushActivityHint({ details: "Browsing the TV guide", state: "Live TV" });
  }, [active, tab]);

  // While a stream plays in the corner, the page keeps a column free for it and the corner
  // player moves up beside the title (studio-live.css).
  const pipShown = active && !!player?.sportsDocked && !player.pipDocked;
  useEffect(() => {
    const root = document.documentElement;
    if (pipShown) root.dataset.studioLivePip = "";
    const frame = requestAnimationFrame(() =>
      window.dispatchEvent(new Event("harbor:mpv-refresh-geom")),
    );
    return () => {
      cancelAnimationFrame(frame);
      delete root.dataset.studioLivePip;
    };
  }, [pipShown]);

  const city = zoneCity();
  const date = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date(nowMs));
  const subtitle = city ? t("{date}, {city} time", { date, city }) : date;

  if (sources.length === 0) {
    return (
      <main
        data-rail-flush
        data-live-page
        className="media-start-scroll min-h-0 flex-1 overflow-y-auto"
      >
        {/* Studio hides the start page's own heading (polish.css), so the page title lives here
            as on every other Studio page. */}
        <PageHeader title={t("Live TV")} />
        <div className="pt-5">
          <PlaylistEmpty offerFree onSave={(entry) => addPlaylist(entry)} />
        </div>
      </main>
    );
  }

  const tabs: TabItem<Tab>[] = [
    { id: "guide", label: t("Guide") },
    { id: "channels", label: t("Channels"), count: shownChannels.length || undefined },
    { id: "now", label: t("On now") },
    ...(supportsMultiview() ? [{ id: "multiview" as const, label: t("Multiview") }] : []),
    { id: "sources", label: t("Sources"), count: sources.length },
  ];
  const sourceOptions = allSources.map((s) => ({ value: s.id, label: s.name }));
  const needsPlaylist = tab === "guide" || tab === "channels" || tab === "now";
  const multiviewTab = tab === "multiview";

  return (
    <main
      ref={scrollRef}
      data-rail-flush
      data-live-page
      data-studio-live
      data-pip={pipShown ? "" : undefined}
      className={`relative flex min-h-0 min-w-0 flex-1 flex-col ${
        multiviewTab ? "overflow-hidden" : "overflow-y-auto"
      }`}
    >
      {!immersive && !pageChannel && (
        <PageHeader
          title={t("Live TV")}
          subtitle={subtitle}
          className="studio-live-page-pad studio-anim-fade-in"
          actions={
            sourceOptions.length > 1 ? (
              <Select
                value={activeId ?? ""}
                options={sourceOptions}
                onChange={(id) => selectActive(id)}
                label={t("Playlist")}
                width={220}
              />
            ) : undefined
          }
        >
          <UnderlineTabs tabs={tabs} value={tab} onChange={setTab} label={t("Live TV")} />
        </PageHeader>
      )}

      <div
        className={`studio-live-page-pad flex min-h-0 flex-col px-[var(--studio-page-x)] ${
          multiviewTab ? "flex-1" : ""
        } ${pageChannel ? "pt-[var(--studio-page-top)]" : immersive ? "" : "pt-5"}`}
      >
        {epgErrorShown && !epg && needsPlaylist && !pageChannel && (
          <div className="studio-anim-fade-in mb-4 flex items-center gap-2 rounded-[var(--studio-radius-lg)] bg-danger/10 py-2 pe-2 ps-4 text-[12.5px] text-ink-muted">
            <span className="font-semibold text-danger">{t("EPG failed:")}</span>
            <span className="min-w-0 flex-1 truncate" title={epgErrorShown}>
              {epgErrorShown}
            </span>
            <button
              type="button"
              onClick={() => setEpgErrorHidden(epgErrorShown)}
              aria-label={t("Dismiss")}
              className="grid size-7 shrink-0 place-items-center rounded-full text-ink-subtle transition-colors hover:bg-[var(--studio-hover)] hover:text-ink"
            >
              <X size={14} strokeWidth={2.4} />
            </button>
          </div>
        )}

        {pageChannel ? (
          <StudioChannelPage
            key={pageChannel.id}
            channel={pageChannel}
            number={numbers.get(pageChannel.id) ?? "1"}
            epg={epg}
            tvgIdCounts={tvgIdCounts}
            nowMs={nowMs}
            favorite={favorites.has(pageChannel.id)}
            hidden={hidden.has(pageChannel.id)}
            sources={channelSourcesFor(pageChannel)}
            onBack={() => setPageChannel(null)}
            onWatch={watch}
            onPlayCatchup={catchup}
            onToggleFavorite={() => favorites.toggle(pageChannel)}
            onToggleHidden={() => setChannelHidden(pageChannel.id, !hidden.has(pageChannel.id))}
            onDetails={() => openMeta(synthChannelMeta(pageChannel), { liveContext: true })}
          />
        ) : tab === "sources" ? (
          <StudioSourcesTab
            sources={managedSources}
            activeId={activeId}
            channelCount={playlist?.channels.length ?? null}
            fetchedAt={playlist?.fetchedAt ?? null}
            loading={state.kind === "loading"}
            hiddenCount={hidden.size}
            onSelect={(id) => selectActive(id)}
            onAdd={addPlaylist}
            onEdit={editPlaylist}
            onRemove={removePlaylist}
            onToggle={togglePlaylist}
            onMove={reorderPlaylist}
            onMoveTop={movePlaylistTop}
            onRefresh={refreshActive}
            onExport={exportPlaylist}
            onClearHidden={clearHiddenChannels}
          />
        ) : allSources.length === 0 ? (
          <NothingOn guideOnly={sources.every((s) => s.kind === "epg")} />
        ) : multiviewTab ? (
          <div className="flex min-h-0 flex-1 flex-col pb-3">
            <MultiviewView
              channels={mvChannels}
              epg={epg}
              active={active}
              sources={allSources}
              playlists={allPlaylists}
              loading={allSources.length > 0 && allPlaylists.size < allSources.length}
            />
          </div>
        ) : state.kind === "error" ? (
          <ErrorBlock message={state.message} onRetry={refreshActive} />
        ) : state.kind === "loading" && !playlist ? (
          <StudioLiveSkeleton />
        ) : tab === "now" ? (
          playlist && (
            <LiveHome
              channels={shownChannels}
              epg={epg}
              nowMs={nowMs}
              sourceId={activeId ?? ""}
              region={region}
              favorites={favorites}
              onPlay={watch}
              onOpenCategory={(g) => {
                setGroup(g);
                setTab("channels");
              }}
            />
          )
        ) : (
          <div className="flex flex-col gap-6">
            {tab === "guide" && recent.length > 0 && !query && (
              <RecentRow
                channels={recent}
                numbers={numbers}
                epg={epg}
                nowMs={nowMs}
                onWatch={watch}
              />
            )}
            <div className="flex flex-wrap items-center gap-3">
              <GroupChips
                groups={sortedGroups}
                value={group}
                onChange={setGroup}
                favoritesCount={favorites.count}
              />
              <SearchField
                value={query}
                onChange={setQuery}
                size="sm"
                className="w-[260px]"
                placeholder={
                  tab === "guide" ? t("Search channels and programs") : t("Search channels")
                }
              />
              {tab === "guide" && (
                <StudioTimePicker windowStart={windowStart} nowMs={nowMs} onChange={changeWindow} />
              )}
            </div>
            {tab === "guide" && missingGuide > 0 && (
              <div className="studio-anim-fade-in flex items-center gap-3 rounded-[var(--studio-radius-lg)] bg-surface px-4 py-2.5 text-[13px] text-ink-muted">
                <Info size={15} aria-hidden className="shrink-0 text-ink-subtle" />
                <span className="min-w-0 flex-1">
                  {missingGuide === 1
                    ? t("1 source has no guide.")
                    : t("{n} sources have no guide.", { n: missingGuide })}
                </span>
                <button
                  type="button"
                  onClick={() => setTab("sources")}
                  className="shrink-0 font-medium text-ink transition-opacity hover:opacity-80"
                >
                  {t("Open sources")}
                </button>
              </div>
            )}
            {tab === "guide" && !query && (
              <StudioMatches channels={shownChannels} nowMs={nowMs} onWatch={watch} />
            )}
            {guideChannels.length === 0 ? (
              <EmptyChannels
                onClear={() => {
                  setQuery("");
                  setGroup(null);
                }}
              />
            ) : tab === "guide" ? (
              <StudioGuide
                channels={guideChannels}
                numbers={numbers}
                epg={epg}
                epgLoading={epgLoading}
                epgConfigured={epgConfigured}
                epgError={epgError}
                nowMs={nowMs}
                windowStart={windowStart}
                spanMinutes={SPAN_MINUTES}
                scrollRootRef={scrollRef}
                resetKey={`studio|${activeId}|${group ?? ""}|${query}`}
                currentChannelId={player?.isLive ? player.meta.id.replace(/^iptv:/, "") : null}
                onOpenChannel={openChannel}
                onPlay={watch}
                onPlayCatchup={catchup}
              />
            ) : (
              <StudioChannelsTab
                channels={guideChannels}
                numbers={numbers}
                epg={epg}
                nowMs={nowMs}
                favoriteIds={favorites.ids}
                scrollRootRef={scrollRef}
                resetKey={`studio-grid|${activeId}|${group ?? ""}|${query}`}
                onOpenChannel={openChannel}
                onPlay={watch}
                onToggleFavorite={(ch) => favorites.toggle(ch)}
              />
            )}
          </div>
        )}
      </div>
    </main>
  );
}

function RecentRow({
  channels,
  numbers,
  epg,
  nowMs,
  onWatch,
}: {
  channels: IptvChannel[];
  numbers: ReadonlyMap<string, string>;
  epg: ReturnType<typeof useXtreamEpgFallback>;
  nowMs: number;
  onWatch: (ch: IptvChannel) => void;
}) {
  const t = useT();
  return (
    <section aria-label={t("Recent")}>
      <h2 className="mb-3 text-[length:var(--studio-text-section)] font-semibold text-ink">
        {t("Recent")}
      </h2>
      <div
        data-tv-nav-zone=""
        className="studio-live-hscroll studio-stagger flex gap-3 overflow-x-auto pb-1"
      >
        {channels.map((ch, i) => {
          const program = nowOn(epg, ch.tvgId, nowMs).current;
          return (
            <button
              key={ch.id}
              type="button"
              data-tv-nav-cell=""
              style={staggerStyle(i)}
              onClick={() => onWatch(ch)}
              className="flex w-[260px] shrink-0 items-center gap-3 rounded-[var(--studio-radius-lg)] bg-surface p-2.5 text-start transition-colors duration-150 hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
            >
              <ChannelTile channel={ch} size="sm" />
              <span className="min-w-0 flex-1">
                <span dir="auto" className="block truncate text-[13px] font-medium text-ink">
                  {numbers.get(ch.id) ? `${numbers.get(ch.id)}  ` : ""}
                  {ch.name}
                </span>
                <span dir="auto" className="block truncate text-[12px] text-ink-subtle">
                  {program?.title || t("No program information")}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function GroupChips({
  groups,
  value,
  onChange,
  favoritesCount,
}: {
  groups: string[];
  value: string | null;
  onChange: (g: string | null) => void;
  favoritesCount: number;
}) {
  const t = useT();
  const moreRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const head = groups.slice(0, MAX_CHIPS);
  const rest = groups.slice(MAX_CHIPS);
  const restSelected = value !== null && value !== FAVORITES_GROUP_KEY && rest.includes(value);
  return (
    <div
      role="group"
      aria-label={t("Categories")}
      data-tv-nav-zone=""
      className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto [scrollbar-width:none]"
    >
      <Chip
        label={t("Favorites")}
        icon={
          <Star
            size={13}
            aria-hidden
            fill={value === FAVORITES_GROUP_KEY ? "currentColor" : "none"}
          />
        }
        selected={value === FAVORITES_GROUP_KEY}
        onClick={() => onChange(value === FAVORITES_GROUP_KEY ? null : FAVORITES_GROUP_KEY)}
        className={favoritesCount === 0 ? "opacity-70" : ""}
      />
      <Chip label={t("All")} selected={value === null} onClick={() => onChange(null)} />
      {head.map((g) => (
        <Chip
          key={g}
          label={<span dir="auto">{g}</span>}
          selected={value === g}
          onClick={() => onChange(g)}
        />
      ))}
      {rest.length > 0 && (
        <>
          <button
            ref={moreRef}
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
              restSelected
                ? "bg-[var(--studio-primary-bg)] text-[var(--studio-primary-ink)]"
                : "bg-elevated text-ink-muted hover:bg-raised hover:text-ink"
            }`}
          >
            {restSelected ? value : t("More")}
            <ChevronDown size={14} aria-hidden className="opacity-70" />
          </button>
          <Popover
            anchorRef={moreRef}
            open={open}
            onClose={() => setOpen(false)}
            width={260}
            className="max-h-[360px]"
          >
            {rest.map((g) => (
              <MenuItem
                key={g}
                label={<span dir="auto">{g}</span>}
                checked={value === g}
                onSelect={() => {
                  setOpen(false);
                  onChange(g);
                }}
              />
            ))}
          </Popover>
        </>
      )}
    </div>
  );
}

function EmptyChannels({ onClear }: { onClear: () => void }) {
  const t = useT();
  return (
    <div className="studio-anim-fade-in flex flex-col items-center gap-3 py-16 text-center">
      <p className="text-[15px] font-medium text-ink">{t("No channels match")}</p>
      <button
        type="button"
        onClick={onClear}
        className="h-8 rounded-full bg-raised px-3.5 text-[13px] font-medium text-ink transition-colors hover:bg-[var(--studio-hover)]"
      >
        {t("Clear filters")}
      </button>
    </div>
  );
}

function StudioLiveSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-6">
      <div className="flex gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="studio-skeleton h-8 w-24 rounded-full" />
        ))}
      </div>
      <div className="flex gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="studio-skeleton h-[146px] w-[320px] shrink-0 rounded-[var(--studio-radius-lg)]"
          />
        ))}
      </div>
      <div className="flex flex-col gap-2">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex h-[50px] items-center gap-3">
            <div className="studio-skeleton h-[34px] w-[46px] rounded-[8px]" />
            <div className="studio-skeleton h-3 w-32 rounded" />
            <div className="studio-skeleton ms-12 h-[50px] flex-1 rounded-[var(--studio-radius-sm)]" />
          </div>
        ))}
      </div>
    </div>
  );
}
