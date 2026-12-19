import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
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
import { useT } from "@/lib/i18n";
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
import { stateCopy } from "@/views/settings/plugins-panel/copy";
import { SiteIcon } from "@/views/video-sites/video-sites-view";
import { addonKey, idOf, nameOf } from "../addons-utils";
import { coversText, familyLabel } from "./words";

/** One installed add-on of any type. A missing action is one that type doesn't have. */
export type AddonRow = {
  key: string;
  name: string;
  icon: ReactNode;
  covers: AddonCover[];
  family: AddonFamily;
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

const ICON = 40;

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
      return {
        key: `stremio|${addonKey(r)}`,
        name: nameOf(r),
        icon: (
          <AddonLogo
            addonId={id}
            addonName={nameOf(r)}
            manifestLogo={resolveAddonLogo(r.manifest?.logo, r.transportUrl)}
            size="xl"
          />
        ),
        covers: coversOfManifest(r.manifest),
        family: "stremio",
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
        covers: reads.get(plugin.id) ?? coversOfPlugin(adapter.kind, plugin.format, plugin.types),
        family: familyOfFormat(plugin.format),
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

export function InstalledList({
  rows,
  filter,
  search,
  onFindMore,
}: {
  rows: AddonRow[];
  filter: AddonCover | null;
  search: string;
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
          (!query ||
            `${row.name} ${familyLabel(t, row.family)} ${coversText(t, row.covers)}`
              .toLowerCase()
              .includes(query)),
      ),
    [rows, filter, query, t],
  );
  const remove = useCallback(
    (row: AddonRow) => arm(row.key, () => void run(row.key, row.remove)),
    [arm, run],
  );

  if (!shown.length)
    return (
      <EmptyState
        className="py-20"
        title={query ? t("No add-ons match") : t("Nothing here yet")}
        action={query ? undefined : onFindMore}
      />
    );

  return (
    <ul className="divide-y divide-edge-soft">
      {shown.map((row) => (
        <InstalledRow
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
  );
}

const QUIET =
  "h-9 shrink-0 rounded-full px-3 text-[14px] font-medium text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 disabled:opacity-50";

function InstalledRow({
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
  const note = error ?? row.note;
  const words = (
    <>
      <span
        className={`grid shrink-0 place-items-center transition-opacity ${row.on ? "" : "opacity-45"}`}
        style={{ width: ICON, height: ICON }}
      >
        {row.icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-baseline gap-2.5">
          <span
            className={`truncate text-[16px] font-medium leading-6 ${row.on ? "text-ink" : "text-ink-muted"}`}
          >
            {row.name}
          </span>
          <span className="shrink-0 text-[13px] text-ink-subtle">{familyLabel(t, row.family)}</span>
        </span>
        {row.covers.length > 0 && (
          <span className="truncate text-[15px] leading-[22px] text-ink-muted">
            {coversText(t, row.covers)}
          </span>
        )}
        {note && (
          <span
            role={error ? "alert" : undefined}
            className={`text-[14px] leading-5 ${row.locked && !error ? "text-ink-subtle" : "text-danger"}`}
          >
            {note}
          </span>
        )}
      </span>
    </>
  );
  return (
    <li className="flex items-center gap-1 py-3" aria-busy={busy || undefined}>
      {row.open ? (
        <button
          type="button"
          onClick={row.open}
          className="flex min-w-0 flex-1 items-center gap-4 rounded-[var(--studio-radius-md)] text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
        >
          {words}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-4">{words}</div>
      )}
      {busy && (
        <span className="px-2 text-ink-muted">
          <Spinner size={16} />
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
          onClick={row.settings}
        >
          {t("Settings")}
        </button>
      )}
      <button
        type="button"
        className={`${QUIET} ${armed ? "bg-danger/15 text-danger! hover:bg-danger/20" : ""}`}
        disabled={busy}
        aria-label={armed ? undefined : t("Remove {name}", { name: row.name })}
        onClick={onRemove}
      >
        {armed ? t("Press again to remove") : t("Remove")}
      </button>
      <span className="ms-2 flex w-[38px] shrink-0 justify-end">
        {row.setOn && (
          <Toggle
            checked={row.on}
            disabled={busy || row.locked}
            label={t(row.on ? "Turn {name} off" : "Turn {name} on", {
              name: row.name,
            })}
            onChange={(on) => onRun(async () => row.setOn!(on))}
          />
        )}
      </span>
    </li>
  );
}
