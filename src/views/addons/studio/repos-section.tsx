import { useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  Copy,
  Languages,
  Layers,
  Link2,
  Package,
  Plus,
  Puzzle,
  RefreshCw,
  Settings2,
  Trash2,
} from "lucide-react";
import { AddonLogo } from "@/components/addon-logo";
import {
  Button,
  Chip,
  EmptyState,
  IconButton,
  SearchField,
  SettingsGroup,
  SettingsRow,
  Toggle,
  Tooltip,
} from "@/components/studio";
import { COMMUNITY_LISTS } from "@/lib/addons-store/community-lists";
import { coversOfPlugin, familyOfFormat, type AddonFamily } from "@/lib/addons-store/link-kind";
import { relativeTime } from "@/lib/dates";
import { useT, useUiLanguage } from "@/lib/i18n";
import type { EntryView } from "@/lib/plugins";
import { useSettings } from "@/lib/settings";
import { normalizeRepoUrl, repoUrlCandidates } from "@/lib/streams/plugins/manifest";
import { checkSiteVersions, useInstalledSites } from "@/lib/video-sites/sites";
import { removeSite, type InstalledSite } from "@/lib/video-sites/store";
import {
  Spinner,
  canRunPlugins,
  useArm,
  useRunner,
  type RepoItem,
} from "@/views/plugins/studio/shared";
import { languageNames } from "@/views/settings/plugins-panel/bits";
import { SiteIcon } from "@/views/video-sites/video-sites-view";
import { CARD_GRID, CHIP, CardShell, GLASS, LogoTile, SectionTitle, tint } from "./browse-card";
import { coversText, familyLabel } from "./words";

/** The families, in the order their lists stand on the page. */
const FAMILIES: AddonFamily[] = [
  "stremio",
  "script",
  "seanime",
  "sora",
  "android",
  "aidoku",
  "mangayomi",
  "lnreader",
  "grayjay",
  "harbor",
];

/** A list's family is its own format's, else that of what is in it. */
const familyOfRepo = (repo: RepoItem["repo"]): AddonFamily => {
  const own = familyOfFormat(repo.format);
  if (own !== "harbor" || !repo.entries.length) return own;
  return familyOfFormat(repo.entries[0].format);
};

const knownList = (url: string) =>
  COMMUNITY_LISTS.find(
    (list) => list.url === url || repoUrlCandidates(normalizeRepoUrl(list.url)).includes(url),
  );

/**
 * Every list of add-ons the user added, from every family Pier can run, grouped by family: what is
 * in each, and adding, updating and removing from it. Video sites come one link each, so they are
 * listed as they are. Stremio add-ons have no lists, so they only point to their own tab.
 */
export function ReposSection({
  repos,
  query,
  onQuery,
  stremioCount,
  onAdd,
  onStremio,
  onSiteSettings,
  onUpdateSite,
  showToast,
}: {
  repos: RepoItem[];
  query: string;
  onQuery: (query: string) => void;
  stremioCount: number;
  /** Opens the link box, filled in when a link is given. */
  onAdd: (link?: string) => void;
  onStremio: () => void;
  onSiteSettings: (site: InstalledSite) => void;
  onUpdateSite: (site: InstalledSite) => Promise<void>;
  showToast: (kind: "ok" | "error", text: string) => void;
}) {
  const t = useT();
  const { settings, update } = useSettings();
  const runtime = canRunPlugins();
  const sites = useInstalledSites();
  const [family, setFamily] = useState<AddonFamily | null>(null);
  const [link, setLink] = useState("");
  const { busy, run } = useRunner();
  const search = query.trim().toLowerCase();

  const groups = useMemo(() => {
    const byFamily = new Map<AddonFamily, RepoItem[]>();
    for (const item of repos) {
      const at = familyOfRepo(item.repo);
      byFamily.set(at, [...(byFamily.get(at) ?? []), item]);
    }
    return byFamily;
  }, [repos]);
  const present = FAMILIES.filter(
    (f) =>
      (f === "stremio" && stremioCount > 0) ||
      (f === "grayjay" && sites.length > 0) ||
      groups.has(f),
  );
  const shownFamily = family && present.includes(family) ? family : null;

  const matches = (item: RepoItem) =>
    !search ||
    `${item.repo.name} ${item.repo.url}`.toLowerCase().includes(search) ||
    item.repo.entries.some((entry) => entry.name.toLowerCase().includes(search));
  const sitesShown = sites.filter(
    (site) => !search || `${site.config.name} ${site.configUrl}`.toLowerCase().includes(search),
  );

  const entries = repos.reduce((n, item) => n + item.repo.entries.length, 0);
  const installed = repos.reduce((n, item) => n + item.repo.installedCount, 0) + sites.length;
  const updates =
    repos.reduce((n, item) => n + item.repo.updates, 0) +
    sites.filter((site) => site.newVersion !== null).length;
  const suggested = COMMUNITY_LISTS.filter(
    (list) => !repos.some((item) => knownList(item.repo.url)?.id === list.id),
  );

  const checkAll = () =>
    run("check", async () => {
      await Promise.allSettled([
        ...repos.map(({ repo, adapter }) => adapter.refreshRepo(repo.url)),
        checkSiteVersions({ force: true }),
      ]);
      showToast("ok", t("Checked {count} lists", { count: repos.length + sites.length }));
    });

  const updateEverything = () =>
    run("update", async () => {
      for (const { repo, adapter } of repos)
        for (const entry of repo.entries)
          if (entry.updateAvailable && entry.installedId && adapter.update)
            await adapter.update(entry.installedId);
      for (const site of sites) if (site.newVersion !== null) await onUpdateSite(site);
    });

  const families = FAMILIES.filter((f) => f !== "stremio");
  const add = () => {
    onAdd(link.trim() || undefined);
    setLink("");
  };

  return (
    <div className="flex flex-col gap-12">
      <section className="relative isolate overflow-hidden rounded-[22px] bg-surface p-6 ring-1 ring-inset ring-edge-soft min-[1100px]:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 opacity-80 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
          style={{ background: tint("Repositories") }}
        />
        <div className="flex max-w-[760px] flex-col gap-5">
          <span className="flex items-center gap-3.5">
            <span
              aria-hidden
              className="grid h-12 w-12 shrink-0 place-items-center rounded-[16px] bg-[color-mix(in_srgb,var(--color-elevated)_85%,transparent)] text-ink shadow-[0_10px_24px_-10px_rgba(0,0,0,0.7)] ring-1 ring-inset ring-white/10 backdrop-blur-md"
            >
              <Link2 size={20} />
            </span>
            <span className="flex flex-col">
              <h2 className="text-[22px] font-semibold leading-7 text-ink">{t("Add a list")}</h2>
              <span className="text-[14px] leading-5 text-ink-muted">
                {t(
                  "Paste the link of a list or repository from any add-on family below. Nothing installs until you pick from it.",
                )}
              </span>
            </span>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <input
              dir="ltr"
              value={link}
              data-tv-text-field=""
              aria-label={t("Link")}
              onChange={(e) => setLink(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                add();
              }}
              placeholder="https://example.com/index.json"
              inputMode="url"
              autoCapitalize="off"
              autoComplete="off"
              spellCheck={false}
              className="h-12 min-w-[240px] flex-1 rounded-[14px] border border-edge bg-canvas/70 px-4 text-[15px] text-ink outline-none backdrop-blur-md transition-colors placeholder:text-ink-subtle focus:border-ink/40"
            />
            <Button variant="primary" size="lg" icon={<Plus size={16} />} onClick={add}>
              {t("Add")}
            </Button>
          </div>
          <p className="flex flex-wrap gap-1.5">
            {families.map((f) => (
              <span key={f} className={CHIP}>
                {familyLabel(t, f)}
              </span>
            ))}
          </p>
        </div>
      </section>

      {!runtime ? (
        <EmptyState
          className="py-12"
          icon={<Package size={22} strokeWidth={1.8} />}
          title={t("Lists need the Pier app or Pier Server")}
          description={t(
            "Add-ons from these lists run on your own device. Stremio add-ons work everywhere.",
          )}
          action={<Button onClick={onStremio}>{t("Stremio add-ons")}</Button>}
        />
      ) : (
        <>
          <section className="flex flex-col gap-6">
            <SectionTitle
              icon={<Layers />}
              title={t("Your lists")}
              count={repos.length + (sites.length ? 1 : 0)}
              subtitle={[
                t(entries === 1 ? "{count} add-on" : "{count} add-ons", { count: entries }),
                t("{count} installed", { count: installed }),
                updates > 0
                  ? t(updates === 1 ? "{count} update available" : "{count} updates available", {
                      count: updates,
                    })
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
              action={
                <span className="flex flex-wrap items-center gap-2">
                  {present.length > 1 && (
                    <SearchField
                      value={query}
                      onChange={onQuery}
                      placeholder={t("Search lists and add-ons")}
                      className="w-[220px] min-[1100px]:w-[260px]"
                    />
                  )}
                  <Button
                    icon={busy === "check" ? <Spinner size={15} /> : <RefreshCw size={15} />}
                    disabled={!!busy}
                    onClick={() => void checkAll()}
                  >
                    {t("Check every list")}
                  </Button>
                  {updates > 0 && (
                    <Button
                      variant="primary"
                      icon={busy === "update" ? <Spinner size={15} /> : undefined}
                      disabled={!!busy}
                      onClick={() => void updateEverything()}
                    >
                      {t("Update everything")}
                    </Button>
                  )}
                </span>
              }
            />
            {present.length > 1 && (
              <div
                role="group"
                aria-label={t("Filters")}
                data-tv-nav-zone=""
                className="flex flex-wrap gap-2"
              >
                {[null, ...present].map((f) => (
                  <Chip
                    key={f ?? "all"}
                    label={f ? familyLabel(t, f) : t("All")}
                    selected={shownFamily === f}
                    onClick={() => setFamily(f)}
                    className="text-[14px]!"
                  />
                ))}
              </div>
            )}

            {present.length === 0 && (
              <EmptyState
                className="py-12"
                icon={<Package size={22} strokeWidth={1.8} />}
                title={t("No lists yet")}
                description={t("Add one above, or start from a list below.")}
              />
            )}

            {FAMILIES.filter((f) => !shownFamily || shownFamily === f).map((f) => {
              if (f === "stremio")
                return stremioCount > 0 ? (
                  <FamilySection key={f} title={familyLabel(t, f)} count={stremioCount}>
                    <CardShell seed="Stremio">
                      <LogoTile>
                        <Puzzle size={24} className="text-ink" aria-hidden />
                      </LogoTile>
                      <h3 className="mt-3 truncate text-[16px] font-semibold leading-6 text-ink">
                        {t("Stremio add-ons")}
                      </h3>
                      <p className="mt-1 line-clamp-3 text-[13.5px] leading-5 text-ink-muted">
                        {t(
                          "Stremio add-ons come one link each, not in lists. You have {count}, in the order Stremio asks them.",
                          { count: stremioCount },
                        )}
                      </p>
                      <div className="mt-auto flex items-center justify-end pt-4">
                        <Button size="sm" icon={<ArrowRight size={14} />} onClick={onStremio}>
                          {familyLabel(t, f)}
                        </Button>
                      </div>
                    </CardShell>
                  </FamilySection>
                ) : null;
              if (f === "grayjay")
                return sitesShown.length ? (
                  <FamilySection key={f} title={t("Video sites")} count={sitesShown.length}>
                    {sitesShown.map((site) => (
                      <SiteCard
                        key={site.id}
                        site={site}
                        onSettings={() => onSiteSettings(site)}
                        onUpdate={() => onUpdateSite(site)}
                      />
                    ))}
                  </FamilySection>
                ) : null;
              const lists = (groups.get(f) ?? []).filter(matches);
              if (!lists.length) return null;
              return (
                <FamilySection key={f} title={familyLabel(t, f)} count={lists.length}>
                  {lists.map((item) => (
                    <RepoCard
                      key={`${item.repo.kind}|${item.repo.url}`}
                      item={item}
                      search={search}
                      onCopied={() => showToast("ok", t("Copied"))}
                    />
                  ))}
                </FamilySection>
              );
            })}
          </section>

          {suggested.length > 0 && !shownFamily && !search && (
            <section className="flex flex-col gap-6">
              <SectionTitle
                icon={<Package />}
                title={t("Lists to start from")}
                count={suggested.length}
                subtitle={t(
                  "Lists other people keep. Pier did not make them and has not checked them, so only add one you trust.",
                )}
              />
              <ul className={CARD_GRID}>
                {suggested.map((list) => (
                  <CardShell key={list.id} seed={list.name}>
                    <LogoTile>
                      <span aria-hidden className="text-[22px] font-semibold text-ink">
                        {list.name.slice(0, 1).toUpperCase()}
                      </span>
                    </LogoTile>
                    <h3 className="mt-3 truncate text-[16px] font-semibold leading-6 text-ink">
                      {list.name}
                    </h3>
                    <p
                      dir="ltr"
                      className="truncate text-start text-[13px] leading-5 text-ink-subtle"
                    >
                      {hostOf(list.url)}
                    </p>
                    <div className="mt-auto flex items-center gap-2 pt-4">
                      <span className="me-auto truncate text-[13px] text-ink-subtle">
                        {list.family}
                      </span>
                      <Button
                        size="sm"
                        icon={<Plus size={14} />}
                        className="group-hover:bg-[var(--studio-primary-bg)] group-hover:text-[var(--studio-primary-ink)] group-focus-within:bg-[var(--studio-primary-bg)] group-focus-within:text-[var(--studio-primary-ink)]"
                        onClick={() => onAdd(list.url)}
                      >
                        {t("Add")}
                      </Button>
                    </div>
                  </CardShell>
                ))}
              </ul>
            </section>
          )}

          <SettingsGroup>
            <SettingsRow
              title={t("Check repositories daily")}
              description={t(
                "Once a day, look for newer versions and show an Update button here. Pier never installs an update by itself.",
              )}
              control={
                <Toggle
                  checked={settings.pluginsAutoCheck}
                  label={t("Check repositories daily")}
                  onChange={(v) => update({ pluginsAutoCheck: v })}
                />
              }
            />
          </SettingsGroup>
        </>
      )}
    </div>
  );
}

const hostOf = (url: string): string => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

function FamilySection({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3.5">
      <h3 className="flex items-baseline gap-2 text-[15px] font-semibold leading-6 text-ink-muted">
        {title}
        <span className="text-[13px] font-normal tabular-nums text-ink-subtle">{count}</span>
      </h3>
      <ul className={CARD_GRID}>{children}</ul>
    </section>
  );
}

/** Up to four of a list's logos, like a folder of apps. */
function Mosaic({ entries }: { entries: EntryView[] }) {
  const shown = entries.filter((entry) => entry.icon).slice(0, 4);
  if (shown.length < 2)
    return shown[0] ? (
      <AddonLogo
        addonId={shown[0].id}
        addonName={shown[0].name}
        manifestLogo={shown[0].icon}
        size="xl"
      />
    ) : (
      <Package size={24} aria-hidden className="text-ink" />
    );
  return (
    <span aria-hidden className="grid grid-cols-2 gap-1">
      {shown.map((entry) => (
        <AddonLogo
          key={entry.id}
          addonId={entry.id}
          addonName={entry.name}
          manifestLogo={entry.icon}
          size="sm"
        />
      ))}
    </span>
  );
}

/** A list opens short; a big one grows when asked. */
const FIRST = 24;
const STEP = 60;

function RepoCard({
  item,
  search,
  onCopied,
}: {
  item: RepoItem;
  search: string;
  onCopied: () => void;
}) {
  const t = useT();
  const { repo, adapter } = item;
  const { busy, errors, run } = useRunner();
  const { armed, arm } = useArm();
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(FIRST);
  const hits = search
    ? repo.entries.filter((entry) => entry.name.toLowerCase().includes(search))
    : repo.entries;
  // A search that finds add-ons inside a list opens it on them.
  const shown = open || (!!search && hits.length > 0 && hits.length < repo.entries.length);
  const pending = repo.entries.filter((e) => !e.installed && !e.repoDisabled);
  const updatable = repo.entries.filter((e) => e.updateAvailable && e.installedId);
  const error = Object.entries(errors).find(([key]) => !key.startsWith("entry|"))?.[1];
  const glow = repo.entries.find((entry) => entry.icon)?.icon;

  const installAll = () =>
    run("install-all", async () => {
      if (adapter.installAll) {
        await adapter.installAll(repo.url);
        return;
      }
      for (const e of pending) await adapter.install(repo.url, e.id);
    });

  return (
    <CardShell
      seed={repo.name}
      glow={glow}
      still={shown}
      busy={repo.loading || !!busy}
      className={shown ? "col-span-full" : ""}
      badges={
        repo.updates > 0 ? (
          <span className={GLASS}>
            {t(repo.updates === 1 ? "{count} update available" : "{count} updates available", {
              count: repo.updates,
            })}
          </span>
        ) : undefined
      }
    >
      <LogoTile>
        <Mosaic entries={repo.entries} />
      </LogoTile>
      <button
        type="button"
        aria-expanded={shown}
        onClick={() => setOpen(!shown)}
        className="-mx-1 mt-2 flex min-w-0 flex-col rounded-[10px] px-1 py-1 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
      >
        <span className="truncate text-[16px] font-semibold leading-6 text-ink">{repo.name}</span>
        <span dir="ltr" className="truncate text-start text-[13px] leading-5 text-ink-subtle">
          {repo.host}
        </span>
      </button>
      <span className="mt-2 flex flex-wrap gap-1.5">
        <span className={CHIP}>
          {t(repo.entries.length === 1 ? "{count} add-on" : "{count} add-ons", {
            count: repo.entries.length,
          })}
        </span>
        {repo.installedCount > 0 && (
          <span className={CHIP}>{t("{count} installed", { count: repo.installedCount })}</span>
        )}
      </span>
      {(armed || error || repo.error) && (
        <p className="studio-anim-fade-in mt-2 text-[13px] leading-5 text-danger">
          {armed === "remove"
            ? `${t("Remove and uninstall {count}?", { count: repo.installedCount })} ${t("Press again to confirm.")}`
            : (error ?? t("Could not reach this repository. Installed plugins keep working."))}
        </p>
      )}
      <div className="mt-auto flex items-center gap-1 pt-4">
        <span className="me-auto truncate text-[12.5px] text-ink-subtle">
          {repo.loading ? (
            <Spinner />
          ) : repo.checkedAt ? (
            t("checked {when}", { when: relativeTime(repo.checkedAt) })
          ) : null}
        </span>
        <Tooltip label={t("Copy link")}>
          <IconButton
            label={t("Copy link")}
            icon={<Copy size={15} />}
            onClick={() => void navigator.clipboard?.writeText(repo.url).then(onCopied)}
          />
        </Tooltip>
        <Tooltip label={repo.error ? t("Retry") : t("Refresh")}>
          <IconButton
            label={repo.error ? t("Retry") : t("Refresh")}
            icon={busy === "refresh" ? <Spinner /> : <RefreshCw size={15} />}
            disabled={!!busy}
            onClick={() => void run("refresh", () => adapter.refreshRepo(repo.url))}
          />
        </Tooltip>
        <Tooltip label={t("Remove")}>
          <IconButton
            label={
              armed === "remove"
                ? t("Remove and uninstall {count}?", { count: repo.installedCount })
                : t("Remove")
            }
            icon={busy === "remove" ? <Spinner /> : <Trash2 size={15} />}
            disabled={!!busy}
            onClick={() =>
              arm("remove", () => void run("remove", () => adapter.removeRepo(repo.url)))
            }
          />
        </Tooltip>
        <Button
          size="sm"
          aria-expanded={shown}
          icon={
            <ChevronDown
              size={14}
              aria-hidden
              className={`transition-transform duration-200 motion-reduce:transition-none ${shown ? "rotate-180" : ""}`}
            />
          }
          className="ms-1"
          onClick={() => setOpen(!shown)}
        >
          {shown ? t("Hide add-ons") : t("Show add-ons")}
        </Button>
      </div>
      {shown && (
        <div className="studio-anim-fade-in mt-4 flex flex-col gap-3 border-t border-edge-soft pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <p
              dir="ltr"
              className="me-auto min-w-0 flex-1 truncate text-start font-mono text-[12px] text-ink-subtle"
            >
              {repo.url}
            </p>
            {updatable.length > 0 && adapter.update && (
              <Button
                size="sm"
                variant="primary"
                disabled={!!busy}
                icon={busy === "update-all" ? <Spinner /> : undefined}
                onClick={() =>
                  void run("update-all", async () => {
                    for (const e of updatable) await adapter.update!(e.installedId!);
                  })
                }
              >
                {t("Update all")}
              </Button>
            )}
            {pending.length > 1 && (
              <Button
                size="sm"
                disabled={!!busy}
                icon={busy === "install-all" ? <Spinner /> : undefined}
                onClick={() => void installAll()}
              >
                {t("Install all")}
              </Button>
            )}
          </div>
          {hits.length === 0 ? (
            <p className="py-4 text-[14px] text-ink-muted">
              {t("There is nothing in this list to add")}
            </p>
          ) : (
            <ul className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]">
              {hits.slice(0, limit).map((entry) => (
                <EntryRow
                  key={entry.id}
                  entry={entry}
                  covers={coversText(t, coversOfPlugin(adapter.kind, entry.format))}
                  busy={busy === `entry|${entry.id}`}
                  blocked={!!busy}
                  error={errors[`entry|${entry.id}`]}
                  onInstall={() =>
                    void run(`entry|${entry.id}`, () => adapter.install(repo.url, entry.id))
                  }
                  onUpdate={
                    entry.updateAvailable && entry.installedId && adapter.update
                      ? () =>
                          void run(`entry|${entry.id}`, () => adapter.update!(entry.installedId!))
                      : undefined
                  }
                  onRemove={
                    entry.installedId
                      ? () =>
                          void run(`entry|${entry.id}`, () => adapter.uninstall(entry.installedId!))
                      : undefined
                  }
                />
              ))}
            </ul>
          )}
          {hits.length > limit && (
            <div>
              <Button size="sm" onClick={() => setLimit((n) => n + STEP)}>
                {t("Show {count} more", { count: Math.min(STEP, hits.length - limit) })}
              </Button>
            </div>
          )}
        </div>
      )}
    </CardShell>
  );
}

function EntryRow({
  entry,
  covers,
  busy,
  blocked,
  error,
  onInstall,
  onUpdate,
  onRemove,
}: {
  entry: EntryView;
  covers: string;
  busy: boolean;
  blocked: boolean;
  error?: string;
  onInstall: () => void;
  onUpdate?: () => void;
  onRemove?: () => void;
}) {
  const t = useT();
  const ui = useUiLanguage();
  const { armed, arm } = useArm();
  const spoken =
    entry.lang.length > 3 ? t("Many languages") : languageNames(entry.lang, ui, t("All languages"));
  const note = error ?? (entry.repoDisabled ? t("Turned off by its repository.") : entry.note);
  return (
    <li className="flex items-center gap-3 rounded-[12px] bg-[color-mix(in_srgb,var(--color-raised)_45%,transparent)] px-3 py-2.5 ring-1 ring-inset ring-edge-soft transition-colors hover:bg-raised/70">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-canvas/60">
        <AddonLogo addonId={entry.id} addonName={entry.name} manifestLogo={entry.icon} size="lg" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-[15px] font-medium leading-5 text-ink">{entry.name}</span>
          <span className="shrink-0 text-[12.5px] tabular-nums text-ink-subtle">
            {entry.installedVersion && entry.updateAvailable
              ? `${entry.installedVersion} → ${entry.version}`
              : entry.version}
            {entry.nsfw && " · 18+"}
          </span>
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-[13px] leading-5 text-ink-muted">
          {spoken && (
            <>
              <Languages size={12} aria-hidden className="shrink-0" />
              <span className="truncate">{spoken}</span>
              <span aria-hidden>·</span>
            </>
          )}
          <span className="truncate">{covers}</span>
        </span>
        {note && (
          <span
            role={error ? "alert" : undefined}
            className={`text-[13px] leading-5 ${error ? "text-danger" : "text-ink-subtle"}`}
          >
            {note}
          </span>
        )}
      </span>
      {busy && <Spinner />}
      {onUpdate && (
        <Button size="sm" variant="primary" disabled={blocked} onClick={onUpdate}>
          {t("Update")}
        </Button>
      )}
      {entry.installed ? (
        onRemove ? (
          <Button
            size="sm"
            variant="ghost"
            disabled={blocked}
            onClick={() => arm("remove", onRemove)}
          >
            {armed === "remove" ? t("Press again to remove") : t("Remove")}
          </Button>
        ) : (
          <span className="px-3 text-[13px] text-ink-subtle">{t("Added")}</span>
        )
      ) : (
        <Button size="sm" disabled={blocked || entry.repoDisabled} onClick={onInstall}>
          {t("Install")}
        </Button>
      )}
    </li>
  );
}

function SiteCard({
  site,
  onSettings,
  onUpdate,
}: {
  site: InstalledSite;
  onSettings: () => void;
  onUpdate: () => Promise<void>;
}) {
  const t = useT();
  const { busy, errors, run } = useRunner();
  const { armed, arm } = useArm();
  const error = Object.values(errors)[0];
  return (
    <CardShell
      seed={site.config.name}
      busy={!!busy}
      badges={site.newVersion !== null ? <span className={GLASS}>{t("Update")}</span> : undefined}
    >
      <LogoTile>
        <SiteIcon site={site} size={32} />
      </LogoTile>
      <h3 className="mt-3 truncate text-[16px] font-semibold leading-6 text-ink">
        {site.config.name}
      </h3>
      <p dir="ltr" className="truncate text-start text-[13px] leading-5 text-ink-subtle">
        {hostOf(site.configUrl)}
      </p>
      <span className="mt-2 flex flex-wrap gap-1.5">
        <span className={CHIP}>{t("Version {version}", { version: site.config.version })}</span>
      </span>
      {(armed || error) && (
        <p className="studio-anim-fade-in mt-2 text-[13px] leading-5 text-danger">
          {armed === "remove" ? t("Press again to remove") : error}
        </p>
      )}
      <div className="mt-auto flex items-center gap-1 pt-4">
        <span className="me-auto truncate text-[12.5px] text-ink-subtle">
          {busy ? (
            <Spinner />
          ) : site.checkedAt ? (
            t("checked {when}", { when: relativeTime(site.checkedAt) })
          ) : null}
        </span>
        {site.config.settings.some((s) => s.kind !== "heading") && (
          <Tooltip label={t("Settings")}>
            <IconButton label={t("Settings")} icon={<Settings2 size={15} />} onClick={onSettings} />
          </Tooltip>
        )}
        <Tooltip label={t("Remove")}>
          <IconButton
            label={armed === "remove" ? t("Press again to remove") : t("Remove")}
            icon={<Trash2 size={15} />}
            disabled={!!busy}
            onClick={() => arm("remove", () => void run("remove", () => removeSite(site.id)))}
          />
        </Tooltip>
        {site.newVersion !== null && (
          <Button
            size="sm"
            variant="primary"
            disabled={!!busy}
            className="ms-1"
            onClick={() => void run("update", onUpdate)}
          >
            {t("Update")}
          </Button>
        )}
      </div>
    </CardShell>
  );
}
