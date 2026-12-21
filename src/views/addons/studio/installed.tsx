import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Languages, Settings2, Trash2 } from "lucide-react";
import { AddonLogo, resolveAddonLogo } from "@/components/addon-logo";
import { EmptyState, Toggle } from "@/components/studio";
import { isAddonEnabled, setAddonEnabled } from "@/lib/addon-store";
import {
  coversOfManifest,
  coversOfPlugin,
  familyOfFormat,
  type AddonCover,
  type AddonFamily,
} from "@/lib/addons-store/link-kind";
import type { ResolvedAddon } from "@/lib/addons-store/store";
import { useT, useUiLanguage } from "@/lib/i18n";
import {
  knownMangaSources,
  listMangaSources,
  removeMangaSource,
  sourceHolds,
  sourceIconUrl,
  subscribeMangaSources,
  type MangaSource,
} from "@/lib/manga/sources";
import { useInstalledSites } from "@/lib/video-sites/sites";
import { removeSite, setSiteOn, type InstalledSite } from "@/lib/video-sites/store";
import { Spinner, useArm, useRunner, type PluginItem } from "@/views/plugins/studio/shared";
import { CARD_GRID, CHIP, CardShell, GLASS, LogoTile } from "./browse-card";
import { languageNames } from "@/views/settings/plugins-panel/bits";
import { stateCopy } from "@/views/settings/plugins-panel/copy";
import { SiteIcon } from "@/views/video-sites/video-sites-view";
import { addonKey, idOf, nameOf } from "../addons-utils";
import { coverLabel, coversText, familyLabel, type T } from "./words";

/** One installed add-on of any type. A missing action is one that type doesn't have. */
export type AddonRow = {
  key: string;
  name: string;
  icon: ReactNode;
  /** A wide picture for the top of the card, and the logo's address for a wash of its colours. */
  art?: string;
  glow?: string;
  covers: AddonCover[];
  family: AddonFamily;
  /** Who made it, when the add-on says. */
  by?: string;
  /** What it does, in the add-on's own words. */
  about?: string;
  /** The languages it says it is for. "all" and "multi" mean any. */
  langs?: string[];
  on: boolean;
  /** Can't be turned on, and the note says why. */
  locked?: boolean;
  note?: string | null;
  setOn?: (on: boolean) => unknown;
  open?: () => void;
  settings?: () => void;
  update?: () => Promise<unknown>;
  remove: () => Promise<unknown>;
};

type Actions = {
  onOpenAddon: (id: string) => void;
  onManageAddon: (r: ResolvedAddon) => void;
  onRemoveAddon: (r: ResolvedAddon) => Promise<void>;
  onOpenPlugin: (item: PluginItem) => void;
  onPluginSettings: (item: PluginItem) => void;
  onSiteSettings: (site: InstalledSite) => void;
  onUpdateSite: (site: InstalledSite) => Promise<void>;
};

const readingCovers = (source: MangaSource): AddonCover[] => {
  const holds = sourceHolds(source);
  return holds === "both" ? ["manga", "comics"] : [holds];
};

/** Everything the user has installed, from each part of Harbor that keeps its own list. */
export function useInstalledRows(
  addons: ResolvedAddon[],
  plugins: PluginItem[],
  actions: Actions,
): AddonRow[] {
  const t = useT();
  const sites = useInstalledSites();
  const [, redraw] = useState(0);
  useEffect(() => {
    const bump = () => redraw((n) => n + 1);
    window.addEventListener("harbor:addons-changed", bump);
    const stop = subscribeMangaSources(bump);
    return () => {
      window.removeEventListener("harbor:addons-changed", bump);
      stop();
    };
  }, []);

  const reads = new Map(
    knownMangaSources()
      .filter((source) => !source.builtin)
      .map((source) => [source.id, readingCovers(source)]),
  );

  return [
    ...addons.map((r): AddonRow => {
      const hints = r.manifest?.behaviorHints;
      const id = idOf(r);
      const logo = resolveAddonLogo(r.manifest?.logo, r.transportUrl);
      return {
        key: `stremio|${addonKey(r)}`,
        name: nameOf(r),
        icon: <AddonLogo addonId={id} addonName={nameOf(r)} manifestLogo={logo} size="xl" />,
        art: r.manifest?.background || undefined,
        glow: logo ?? undefined,
        covers: coversOfManifest(r.manifest),
        family: "stremio",
        about: r.manifest?.description || undefined,
        on: isAddonEnabled(r.transportUrl),
        setOn: (on) => {
          setAddonEnabled(r.transportUrl, on);
          window.dispatchEvent(
            new CustomEvent("harbor:addons-changed", {
              detail: { id, enabled: on },
            }),
          );
        },
        open: () => actions.onOpenAddon(id),
        settings:
          hints?.configurable || hints?.configurationRequired
            ? () => actions.onManageAddon(r)
            : undefined,
        remove: () => actions.onRemoveAddon(r),
      };
    }),
    ...plugins.map((item): AddonRow => {
      const { plugin, adapter } = item;
      const copy = stateCopy(t, plugin);
      return {
        key: `${adapter.kind}|${plugin.id}`,
        name: plugin.name,
        icon: (
          <AddonLogo
            addonId={plugin.id}
            addonName={plugin.name}
            manifestLogo={plugin.icon}
            size="xl"
          />
        ),
        glow: plugin.icon,
        covers: reads.get(plugin.id) ?? coversOfPlugin(adapter.kind, plugin.format, plugin.types),
        family: familyOfFormat(plugin.format),
        by: plugin.author || undefined,
        about: plugin.description || undefined,
        langs: plugin.lang,
        on: plugin.enabled && !copy.lock,
        locked: !!copy.lock,
        note: copy.lock ?? copy.warn,
        setOn: (on) => adapter.setEnabled(plugin.id, on),
        open: () => actions.onOpenPlugin(item),
        settings:
          plugin.hasSettings && adapter.settingsFields
            ? () => actions.onPluginSettings(item)
            : undefined,
        update:
          plugin.updateVersion && adapter.update ? () => adapter.update!(plugin.id) : undefined,
        remove: () => adapter.uninstall(plugin.id),
      };
    }),
    // Sources Harbor reads by itself, added from its own list or by address. They have no switch
    // anywhere in Harbor: having one is what turns it on.
    ...listMangaSources()
      .filter((source) => source.kind === "mangadex" || source.kind === "html")
      .map((source): AddonRow => ({
        key: `source|${source.id}`,
        name: source.name,
        icon: (
          <AddonLogo
            addonId={source.id}
            addonName={source.name}
            manifestLogo={sourceIconUrl(source)}
            size="xl"
          />
        ),
        glow: sourceIconUrl(source),
        covers: readingCovers(source),
        family: "harbor",
        on: true,
        remove: async () => removeMangaSource(source.id),
      })),
    ...sites.map((site): AddonRow => ({
      key: `site|${site.id}`,
      name: site.config.name,
      icon: <SiteIcon site={site} size={36} />,
      covers: ["sites"],
      family: "grayjay",
      on: !site.off,
      setOn: (on) => setSiteOn(site.id, on),
      settings: site.config.settings.some((s) => s.kind !== "heading")
        ? () => actions.onSiteSettings(site)
        : undefined,
      update: site.newVersion === null ? undefined : () => actions.onUpdateSite(site),
      remove: () => removeSite(site.id),
    })),
  ];
}

/** The sections of the Installed page, in order. An add-on stands in the first one it fits. */
const SECTIONS: { id: string; covers: AddonCover[] }[] = [
  { id: "watch", covers: ["video", "anime", "live", "sports"] },
  { id: "read", covers: ["manga", "comics", "books"] },
  { id: "subtitles", covers: ["subtitles"] },
  { id: "sites", covers: ["sites"] },
];

function sectionLabel(t: T, id: string): string {
  switch (id) {
    case "watch":
      return t("Watch");
    case "read":
      return t("Read");
    case "subtitles":
      return t("Subtitles");
    case "sites":
      return t("Video sites");
    default:
      return t("Other");
  }
}

/** Which add-ons the "All" menu beside the filters keeps. */
export type InstalledStatus = "all" | "on" | "off" | "updates";

const ANY_LANGUAGE = new Set(["all", "multi", "*", "any"]);
const codesOf = (row: AddonRow): string[] => (row.langs ?? []).map((code) => code.toLowerCase());
/** "pt-BR" and "pt" are one choice. */
const baseCode = (code: string): string => code.split(/[-_]/)[0]!;

/** The languages the installed add-ons name, for the language menu. */
export function installedLanguages(rows: AddonRow[]): string[] {
  const found = new Set<string>();
  for (const row of rows)
    for (const code of codesOf(row)) if (code && !ANY_LANGUAGE.has(code)) found.add(baseCode(code));
  return [...found];
}

/** An add-on that names no language, or says it is for any, stays in whichever is picked. */
const speaks = (row: AddonRow, language: string): boolean => {
  const codes = codesOf(row);
  return (
    !language ||
    !codes.length ||
    codes.some((code) => ANY_LANGUAGE.has(code) || baseCode(code) === language)
  );
};

const keeps = (row: AddonRow, status: InstalledStatus): boolean =>
  status === "all" ||
  (status === "on" && row.on) ||
  (status === "off" && !row.on) ||
  (status === "updates" && !!row.update);

const sectionOf = (row: AddonRow): string =>
  SECTIONS.find((section) => section.covers.some((cover) => row.covers.includes(cover)))?.id ??
  "other";

export function InstalledList({
  rows,
  filter,
  search,
  language = "",
  status = "all",
  onFindMore,
}: {
  rows: AddonRow[];
  filter: AddonCover | null;
  search: string;
  /** A base language code, or "" for any. */
  language?: string;
  status?: InstalledStatus;
  onFindMore: ReactNode;
}) {
  const t = useT();
  const { busy, errors, run } = useRunner();
  const { armed, arm } = useArm();
  const query = search.trim().toLowerCase();
  const shown = useMemo(
    () =>
      rows.filter(
        (row) =>
          (!filter || row.covers.includes(filter)) &&
          speaks(row, language) &&
          keeps(row, status) &&
          (!query ||
            `${row.name} ${familyLabel(t, row.family)} ${coversText(t, row.covers)}`
              .toLowerCase()
              .includes(query)),
      ),
    [rows, filter, query, language, status, t],
  );
  const sections = useMemo(
    () =>
      [...SECTIONS.map((section) => section.id), "other"]
        .map((id) => ({ id, rows: shown.filter((row) => sectionOf(row) === id) }))
        .filter((section) => section.rows.length),
    [shown],
  );
  const remove = useCallback(
    (row: AddonRow) => arm(row.key, () => void run(row.key, row.remove)),
    [arm, run],
  );

  if (!shown.length)
    return (
      <EmptyState
        className="py-20"
        title={
          query || language || status !== "all" ? t("No add-ons match") : t("Nothing here yet")
        }
        action={query || language || status !== "all" ? undefined : onFindMore}
      />
    );

  return (
    <div className="flex flex-col gap-9">
      {sections.map((section) => (
        <section key={section.id} aria-labelledby={`addons-${section.id}`}>
          <h2
            id={`addons-${section.id}`}
            className="mb-3.5 flex items-baseline gap-2 text-[17px] font-semibold leading-6 text-ink"
          >
            {sectionLabel(t, section.id)}
            <span className="text-[14px] font-normal text-ink-subtle">{section.rows.length}</span>
          </h2>
          <ul className={CARD_GRID}>
            {section.rows.map((row) => (
              <InstalledCard
                key={row.key}
                row={row}
                busy={busy === row.key}
                error={errors[row.key]}
                armed={armed === row.key}
                onRemove={() => remove(row)}
                onRun={(work) => void run(row.key, work)}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const QUIET =
  "grid h-8 min-w-8 shrink-0 place-items-center rounded-full px-2 text-[13px] font-medium text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 disabled:opacity-50";

function InstalledCard({
  row,
  busy,
  error,
  armed,
  onRemove,
  onRun,
}: {
  row: AddonRow;
  busy: boolean;
  error?: string;
  armed: boolean;
  onRemove: () => void;
  onRun: (work: () => Promise<unknown>) => void;
}) {
  const t = useT();
  const ui = useUiLanguage();
  const note = error ?? row.note;
  const langs = row.langs ?? [];
  const spoken =
    langs.length > 3 ? t("Many languages") : languageNames(langs, ui, t("All languages"));
  const head = (
    <>
      <LogoTile dim={!row.on}>{row.icon}</LogoTile>
      <span
        className={`mt-3 truncate text-[16px] font-semibold leading-6 ${row.on ? "text-ink" : "text-ink-muted"}`}
      >
        {row.name}
      </span>
      {row.by && <span className="truncate text-[13px] leading-5 text-ink-subtle">{row.by}</span>}
    </>
  );
  return (
    <CardShell
      seed={row.name}
      art={row.art}
      glow={row.glow}
      dim={!row.on}
      busy={busy}
      badges={row.update ? <span className={GLASS}>{t("Update")}</span> : undefined}
    >
      {row.open ? (
        <button
          type="button"
          onClick={row.open}
          className="-mx-1 flex min-w-0 flex-col items-start rounded-[var(--studio-radius-md)] px-1 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
        >
          {head}
        </button>
      ) : (
        <div className="flex min-w-0 flex-col items-start">{head}</div>
      )}
      {row.about && (
        <p className="mt-2 line-clamp-2 text-[13px] leading-[19px] text-ink-muted">{row.about}</p>
      )}
      {(row.covers.length > 0 || spoken) && (
        <span className="mt-3 flex flex-wrap gap-1.5">
          {spoken && (
            <span className={CHIP}>
              <Languages size={12} aria-hidden className="shrink-0" />
              <span className="truncate">{spoken}</span>
            </span>
          )}
          {row.covers.map((cover) => (
            <span key={cover} className={CHIP}>
              {coverLabel(t, cover)}
            </span>
          ))}
        </span>
      )}
      {note && (
        <span
          role={error ? "alert" : undefined}
          className={`mt-2.5 text-[13px] leading-[18px] ${row.locked && !error ? "text-ink-subtle" : "text-danger"}`}
        >
          {note}
        </span>
      )}
      <span className="mt-auto flex items-center gap-0.5 pt-4">
        <span className="me-auto truncate text-[13px] text-ink-subtle">
          {familyLabel(t, row.family)}
        </span>
        {busy && (
          <span className="px-1.5 text-ink-muted">
            <Spinner size={15} />
          </span>
        )}
        {row.update && (
          <button
            type="button"
            className={`${QUIET} text-ink!`}
            disabled={busy}
            aria-label={t("Update {name}", { name: row.name })}
            onClick={() => onRun(row.update!)}
          >
            {t("Update")}
          </button>
        )}
        {row.settings && (
          <button
            type="button"
            className={QUIET}
            aria-label={t("{name} settings", { name: row.name })}
            title={t("Settings")}
            onClick={row.settings}
          >
            <Settings2 size={15} aria-hidden />
          </button>
        )}
        <button
          type="button"
          className={`${QUIET} ${armed ? "bg-danger/15 text-danger! hover:bg-danger/20" : ""}`}
          disabled={busy}
          aria-label={armed ? undefined : t("Remove {name}", { name: row.name })}
          title={armed ? undefined : t("Remove")}
          onClick={onRemove}
        >
          {armed ? t("Press again to remove") : <Trash2 size={15} aria-hidden />}
        </button>
        {row.setOn && (
          <span className="ms-1.5 flex">
            <Toggle
              checked={row.on}
              disabled={busy || row.locked}
              label={t(row.on ? "Turn {name} off" : "Turn {name} on", {
                name: row.name,
              })}
              onChange={(on) => onRun(async () => row.setOn!(on))}
            />
          </span>
        )}
      </span>
    </CardShell>
  );
}
