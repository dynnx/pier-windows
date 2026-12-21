import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowUpDown, MoreHorizontal, Plus, RefreshCw, Settings2, EyeOff } from "lucide-react";
import { useEscape } from "@/components/modal-shell";
import {
  Button,
  Chip,
  IconButton,
  MenuItem,
  PageHeader,
  Popover,
  SearchField,
  Select,
  UnderlineTabs,
} from "@/components/studio";
import type { AddonCover } from "@/lib/addons-store/link-kind";
import type { ResolvedAddon } from "@/lib/addons-store/store";
import { useT, useUiLanguage } from "@/lib/i18n";
import { loadPluginKinds, pluginKinds } from "@/lib/plugins";
import { schedulePluginAutoCheck } from "@/lib/plugins/auto-check";
import { useSessionState } from "@/lib/session-state";
import { useSettings } from "@/lib/settings";
import { readLink, siteFromOffer, type SiteOffer } from "@/lib/video-sites/install";
import { nativeSiteFetch } from "@/lib/video-sites/native-fetch";
import { checkSiteVersions } from "@/lib/video-sites/sites";
import { loadSites, saveSite, sitesSync, type InstalledSite } from "@/lib/video-sites/store";
import { useView } from "@/lib/view";
import { useContentDrag } from "@/lib/window-drag";
import { PluginDetail } from "@/views/plugins/studio/plugin-detail";
import {
  Spinner,
  canRunPlugins,
  usePluginData,
  type PluginItem,
} from "@/views/plugins/studio/shared";
import { PluginSettingsModal } from "@/views/settings/plugins-panel/plugin-settings-modal";
import { installErrorText } from "@/views/video-sites/copy";
import { OfferModal, SiteSettingsModal } from "@/views/video-sites/settings-tab";
import type { Tab } from "../addons-types";
import { AddLinkDialog } from "./add-link";
import { BROWSABLE, FindMore, type BrowseSource } from "./find-more";
import {
  InstalledList,
  installedLanguages,
  useInstalledRows,
  type InstalledStatus,
} from "./installed";
import { ReposSection } from "./repos-section";
import { StremioSection } from "./stremio-section";
import { COVERS, coverLabel } from "./words";

/** Always offered, installed or not: the four things Harbor is for. */
const MAIN: AddonCover[] = ["video", "anime", "manga", "books"];

const keyOf = (item: PluginItem) => `${item.adapter.kind}|${item.plugin.id}`;

/** The tabs along the top. The page's own tab says which a request from elsewhere meant. */
type Section = "installed" | "stremio" | "find" | "repos";
const sectionOf = (tab: Tab): Section =>
  tab === "installed" ? "installed" : tab === "discover" ? "stremio" : "find";
const tabOf = (section: Section): Tab =>
  section === "installed" ? "installed" : section === "find" ? "browse" : "discover";

function languageName(code: string, ui: string): string {
  try {
    return new Intl.DisplayNames([ui], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Every add-on Harbor can use, whatever app it was first made for, on one page. */
export function StudioAddons({
  scrollRef,
  tab,
  onTab,
  query,
  onQuery,
  installed,
  installedIds,
  authKey,
  onOpen,
  onUninstall,
  onManage,
  onReorder,
  onAskAge,
  onAddStremio,
  onRefetch,
  showToast,
}: {
  scrollRef: RefObject<HTMLDivElement | null>;
  tab: Tab;
  onTab: (tab: Tab) => void;
  query: string;
  onQuery: (query: string) => void;
  installed: ResolvedAddon[];
  installedIds: Set<string>;
  authKey: string | null;
  onOpen: (id: string) => void;
  onUninstall: (r: ResolvedAddon) => Promise<void>;
  onManage: (r: ResolvedAddon) => void;
  onReorder: () => void;
  onAskAge: () => void;
  onAddStremio: (url: string) => void;
  onRefetch: () => void;
  showToast: (
    kind: "ok" | "error",
    text: string,
    addon?: { id: string; name: string; logo?: string | null },
  ) => void;
}) {
  const t = useT();
  const { settings, update } = useSettings();
  const { openSettings } = useView();
  const contentDrag = useContentDrag();
  const runtime = canRunPlugins();
  const { plugins, repos } = usePluginData();
  const [filter, setFilter] = useSessionState<AddonCover | null>("addons.studio.filter", null);
  const [source, setSource] = useSessionState<BrowseSource>("addons.studio.source", "all");
  const [detailKey, setDetailKey] = useSessionState<string | null>("addons.studio.detail", null);
  const [onlyRepo, setOnlyRepo] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ link?: string } | null>(null);
  const [section, setSection] = useState<Section>(() => sectionOf(tab));
  const [language, setLanguage] = useSessionState("addons.studio.language", "");
  const [status, setStatus] = useSessionState<InstalledStatus>("addons.studio.status", "all");
  const ui = useUiLanguage();
  const [pluginSettings, setPluginSettings] = useState<string | null>(null);
  const [siteSettings, setSiteSettings] = useState<string | null>(null);
  const [siteOffer, setSiteOffer] = useState<SiteOffer | null>(null);
  const [checking, setChecking] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  // The app's own key handling takes Escape before the shared menu hears it.
  useEscape(() => setMenuOpen(false), menuOpen);
  // Settings opens this page on Installed, whichever tab was last open.
  useEffect(() => {
    if (tab === "installed") setSection("installed");
  }, [tab]);
  const mineTab = section === "installed";

  useEffect(() => {
    if (!runtime) return;
    void loadPluginKinds();
    schedulePluginAutoCheck(settings.pluginsAutoCheck);
    if (settings.pluginsAutoCheck) void checkSiteVersions();
  }, [runtime, settings.pluginsAutoCheck]);

  const acceptSite = async (offer: SiteOffer) => {
    const site = siteFromOffer(offer, Date.now());
    await saveSite(site);
    showToast("ok", t("Updated"), { id: site.id, name: site.config.name });
  };

  const updateSite = async (site: InstalledSite) => {
    try {
      const got = await readLink(site.configUrl, await loadSites(), nativeSiteFetch);
      if (got.kind !== "offer") return;
      // An update that asks for nothing new was already agreed to.
      if (!got.offer.newAddresses.length && got.offer.signature === site.signature)
        await acceptSite(got.offer);
      else setSiteOffer(got.offer);
    } catch (problem) {
      showToast("error", installErrorText(t, problem));
    }
  };

  const rows = useInstalledRows(installed, plugins, {
    onOpenAddon: onOpen,
    onManageAddon: onManage,
    onRemoveAddon: onUninstall,
    onOpenPlugin: (item) => setDetailKey(keyOf(item)),
    onPluginSettings: (item) => setPluginSettings(keyOf(item)),
    onSiteSettings: (site) => setSiteSettings(site.id),
    onUpdateSite: updateSite,
  });

  const detail = detailKey ? plugins.find((item) => keyOf(item) === detailKey) : undefined;
  const itemWithSettings = plugins.find((item) => keyOf(item) === pluginSettings);
  const siteWithSettings = sitesSync().find((site) => site.id === siteSettings);

  const languages = installedLanguages(rows)
    .map((value) => ({ value, label: languageName(value, ui) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  // A language nobody installed any more falls back to any.
  const shownLanguage = languages.some((l) => l.value === language) ? language : "";

  const chips = COVERS.filter(
    (cover) =>
      MAIN.includes(cover) ||
      (mineTab ? rows.some((row) => row.covers.includes(cover)) : BROWSABLE.includes(cover)),
  );
  // A filter with nothing left behind it falls back to everything.
  const shownFilter = filter && chips.includes(filter) ? filter : null;

  const toTop = () => scrollRef.current?.scrollTo({ top: 0 });
  const goTo = (next: Section) => {
    setSection(next);
    onTab(tabOf(next));
    setDetailKey(null);
    setOnlyRepo(null);
    toTop();
  };

  const checkForUpdates = async () => {
    setChecking(true);
    try {
      await Promise.allSettled([
        ...repos.map(({ repo, adapter }) => adapter.refreshRepo(repo.url)),
        checkSiteVersions({ force: true }),
      ]);
      const ready =
        pluginKinds()
          .flatMap((adapter) => adapter.plugins())
          .filter((plugin) => plugin.updateVersion).length +
        sitesSync().filter((site) => site.newVersion !== null).length;
      showToast(
        "ok",
        ready
          ? t(ready === 1 ? "{count} update available" : "{count} updates available", {
              count: ready,
            })
          : t("Everything is up to date."),
      );
    } finally {
      setChecking(false);
    }
  };

  const pick = (action: () => void) => () => {
    setMenuOpen(false);
    action();
  };

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto pb-24">
      <div {...contentDrag} className="mx-auto w-full max-w-[var(--studio-page-max)]">
        <PageHeader
          title={
            <>
              {t("Add-ons")}
              <span className="ms-3 text-[15px] font-normal tracking-normal text-ink-subtle">
                {t("{count} installed", { count: rows.length })}
              </span>
            </>
          }
          actions={
            <>
              {runtime && (
                <Button
                  icon={checking ? <Spinner size={15} /> : <RefreshCw size={15} />}
                  disabled={checking}
                  onClick={() => void checkForUpdates()}
                >
                  {t("Check for updates")}
                </Button>
              )}
              <div ref={menuRef}>
                <IconButton
                  label={t("More")}
                  icon={<MoreHorizontal size={17} />}
                  onClick={() => setMenuOpen((open) => !open)}
                />
              </div>
              <Popover
                anchorRef={menuRef}
                open={menuOpen}
                onClose={() => setMenuOpen(false)}
                width={330}
              >
                {installed.length > 1 && (
                  <MenuItem
                    icon={<ArrowUpDown size={15} />}
                    label={t("Change the order of Stremio add-ons")}
                    onSelect={pick(onReorder)}
                  />
                )}
                <MenuItem
                  icon={<EyeOff size={15} />}
                  label={t("Show adult add-ons")}
                  checked={!!settings.showAdultAddons}
                  onSelect={pick(() =>
                    settings.showAdultAddons ? update({ showAdultAddons: false }) : onAskAge(),
                  )}
                />
                <MenuItem
                  icon={<Settings2 size={15} />}
                  label={t("Open in Settings")}
                  onSelect={pick(() => openSettings("plugins"))}
                />
              </Popover>
              <Button variant="primary" icon={<Plus size={15} />} onClick={() => setAdding({})}>
                {t("Add")}
              </Button>
            </>
          }
        >
          <UnderlineTabs<Section>
            label={t("Add-ons")}
            tabs={[
              { id: "installed", label: t("Installed"), count: rows.length },
              { id: "stremio", label: t("Community add-ons"), count: installed.length },
              { id: "find", label: t("Browse") },
              ...(runtime
                ? [{ id: "repos" as const, label: t("Repositories"), count: repos.length }]
                : []),
            ]}
            value={section}
            onChange={goTo}
          />
        </PageHeader>

        <div className="px-[var(--studio-page-x)] pt-5">
          {section === "stremio" ? (
            <StremioSection
              query={query}
              onQuery={onQuery}
              installed={installed}
              installedIds={installedIds}
              allowAdult={!!settings.showAdultAddons}
              authKey={authKey}
              onOpen={onOpen}
              onUninstall={onUninstall}
              onManage={onManage}
              onReorder={onReorder}
              onRefetch={onRefetch}
            />
          ) : section === "repos" ? (
            <ReposSection
              repos={repos}
              query={query}
              onQuery={onQuery}
              stremioCount={installed.length}
              onAdd={(link) => setAdding({ link })}
              onStremio={() => goTo("stremio")}
              onSiteSettings={(site) => setSiteSettings(site.id)}
              onUpdateSite={updateSite}
              showToast={(kind, text) => showToast(kind, text)}
            />
          ) : detail && mineTab ? (
            <PluginDetail
              key={detailKey}
              item={detail}
              backLabel={t("Add-ons")}
              onBack={() => setDetailKey(null)}
            />
          ) : (
            <>
              <div className="mb-6 flex flex-wrap items-center gap-2">
                <SearchField
                  value={query}
                  onChange={(next) => {
                    onQuery(next);
                    setDetailKey(null);
                  }}
                  placeholder={t("Search add-ons")}
                  className="w-[220px] min-[1100px]:w-[260px]"
                />
                {!onlyRepo && (
                  <div
                    role="group"
                    aria-label={t("Filters")}
                    data-tv-nav-zone=""
                    // Browse has more to filter by, so its chips get a row of their own.
                    className={mineTab ? "contents" : "order-last flex basis-full flex-wrap gap-2"}
                  >
                    {[null, ...chips].map((cover) => (
                      <Chip
                        key={cover ?? "all"}
                        label={cover ? coverLabel(t, cover) : t("All")}
                        selected={shownFilter === cover}
                        onClick={() => setFilter(cover)}
                        className="text-[14px]!"
                      />
                    ))}
                  </div>
                )}
                {mineTab && (
                  <span className="ms-auto flex items-center gap-2">
                    {languages.length > 0 && (
                      <Select
                        label={t("Language")}
                        width={190}
                        value={shownLanguage}
                        options={[{ value: "", label: t("Any language") }, ...languages]}
                        onChange={setLanguage}
                      />
                    )}
                    <Select
                      label={t("Show")}
                      width={150}
                      value={status}
                      options={[
                        { value: "all", label: t("All") },
                        { value: "on", label: t("Turned on") },
                        { value: "off", label: t("Turned off") },
                        { value: "updates", label: t("Updates") },
                      ]}
                      onChange={(next) => setStatus(next as InstalledStatus)}
                    />
                  </span>
                )}
                {!mineTab && !onlyRepo && (
                  <span className="ms-auto flex items-center gap-2">
                    <Select
                      label={t("From")}
                      width={190}
                      value={source}
                      options={[
                        { value: "all", label: t("Everywhere") },
                        { value: "lists", label: t("Lists you added") },
                        ...(runtime ? [{ value: "community", label: t("Community lists") }] : []),
                        { value: "stremio", label: t("Stremio directory") },
                      ]}
                      onChange={(next) => setSource(next as BrowseSource)}
                    />
                  </span>
                )}
              </div>
              {mineTab ? (
                <InstalledList
                  rows={rows}
                  filter={shownFilter}
                  search={query}
                  language={shownLanguage}
                  status={status}
                  onFindMore={
                    <Button
                      variant="primary"
                      onClick={() =>
                        shownFilter === null || BROWSABLE.includes(shownFilter)
                          ? goTo("find")
                          : setAdding({})
                      }
                    >
                      {t("Find more")}
                    </Button>
                  }
                />
              ) : (
                <FindMore
                  filter={shownFilter}
                  search={query}
                  repos={repos}
                  onlyRepo={onlyRepo}
                  onLeaveRepo={() => setOnlyRepo(null)}
                  onAdd={() => setAdding({})}
                  source={source === "community" && !runtime ? "all" : source}
                  community={{
                    installedIds,
                    allowAdult: !!settings.showAdultAddons,
                    authKey,
                    onOpen,
                    onRefetch,
                  }}
                />
              )}
            </>
          )}
        </div>
      </div>

      {adding && (
        <AddLinkDialog
          initialLink={adding.link}
          onClose={() => setAdding(null)}
          onStremio={(url) => {
            setAdding(null);
            onAddStremio(url);
          }}
          onAdded={(text, name) => {
            setAdding(null);
            setFilter(null);
            onQuery("");
            // Adding from the lists tab stays there, where the new list shows up.
            if (section !== "repos") goTo("installed");
            showToast("ok", text, { id: name, name });
          }}
          onList={(url) => {
            setAdding(null);
            onQuery("");
            if (section === "repos") return;
            goTo("find");
            setOnlyRepo(url);
          }}
        />
      )}
      {itemWithSettings && (
        <PluginSettingsModal
          plugin={itemWithSettings.plugin}
          adapter={itemWithSettings.adapter}
          onClose={() => setPluginSettings(null)}
        />
      )}
      {siteWithSettings && (
        <SiteSettingsModal
          key={siteWithSettings.id}
          site={siteWithSettings}
          onClose={() => setSiteSettings(null)}
        />
      )}
      {siteOffer && (
        <OfferModal
          offer={siteOffer}
          onClose={() => setSiteOffer(null)}
          onAccept={() => {
            setSiteOffer(null);
            acceptSite(siteOffer).catch((problem) =>
              showToast("error", installErrorText(t, problem)),
            );
          }}
        />
      )}
    </div>
  );
}
