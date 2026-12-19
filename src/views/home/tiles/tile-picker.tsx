import { useMemo, useState } from "react";
import { Dialog, MenuLabel, SearchField, UnderlineTabs } from "@/components/studio";
import type { HomeRowCustomization } from "@/lib/home-customization";
import {
  MIX_BANNER,
  PICKS_BANNER,
  type HomeTile,
  type HomeTileKind,
  type TileChoice,
} from "@/lib/home-tiles";
import { inHomeOrder } from "@/lib/home-new-rows";
import { useT } from "@/lib/i18n";
import { sizeImageUrl } from "@/lib/img-size";
import type { HomeRow } from "../home-types";
import { rowName, useTilePages } from "./tile-names";
import type { TilePick } from "./use-tile-edits";

type Tab = "row" | "banner" | "page";
type Entry = { choice: TileChoice; name: string; from?: string; posters?: string[] };
type Group = { name?: string; entries: Entry[] };

const TABS: { id: Tab; label: string }[] = [
  { id: "row", label: "Rows" },
  { id: "banner", label: "Banners" },
  { id: "page", label: "Pages" },
];

/** Rows that are about the user rather than a catalog. */
const YOURS =
  /^(home-|new-episodes$|coming-up$|because-|library-groups|harbor-|trakt-|simkl-|pinned)/;
const ADDED = /^(list-|source-|collection-)/;

const tabOf = (kind: HomeTileKind | undefined): Tab =>
  kind === "banner" || kind === "page" ? kind : "row";
const sameChoice = (a: TileChoice, b: TileChoice) => a.kind === b.kind && a.source === b.source;

/** Everything a tile can hold. With `pick.swap` the choice takes that tile's place. */
export function TilePicker({
  pick,
  tiles,
  rows,
  fresh,
  order,
  customization,
  hasStreaming,
  hasCollections,
  onChoose,
  onClose,
}: {
  pick: TilePick;
  tiles: HomeTile[];
  rows: ReadonlyMap<string, HomeRow>;
  /** Rows that came since the last edit, such as those of an addon from another device. */
  fresh: ReadonlySet<string>;
  /** The order of the normal Home. */
  order: readonly string[];
  customization: HomeRowCustomization;
  hasStreaming: boolean;
  hasCollections: boolean;
  onChoose: (choice: TileChoice) => void;
  onClose: () => void;
}) {
  const t = useT();
  const pages = useTilePages();
  const [tab, setTab] = useState<Tab>(tabOf(pick.swap?.kind));
  const [query, setQuery] = useState("");

  const groups = useMemo<Record<Tab, Group[]>>(() => {
    const entry = (kind: "row" | "banner", row: HomeRow): Entry => ({
      choice: { kind, source: row.key },
      name: rowName(row, customization, t),
      from: row.addonName,
      posters: row.metas.flatMap((meta) => (meta.poster ? [meta.poster] : [])).slice(0, 3),
    });
    const all = inHomeOrder([...rows.values()], order);
    const came = all.filter((row) => fresh.has(row.key));
    const seen = all.filter((row) => !fresh.has(row.key));
    const yours = seen.filter((row) => YOURS.test(row.key));
    const added = seen.filter((row) => ADDED.test(row.key));
    const others = seen.filter((row) => !YOURS.test(row.key) && !ADDED.test(row.key));
    return {
      row: [
        { name: t("New rows"), entries: came.map((row) => entry("row", row)) },
        {
          entries: [
            { choice: { kind: "continue" }, name: t("Continue Watching") },
            ...yours.map((row) => entry("row", row)),
            ...(hasStreaming
              ? [{ choice: { kind: "streaming" as const }, name: t("Streaming services") }]
              : []),
            ...(hasCollections
              ? [{ choice: { kind: "collections" as const }, name: t("Collections") }]
              : []),
          ],
        },
        { name: t("Added by you"), entries: added.map((row) => entry("row", row)) },
        { name: t("Catalogs"), entries: others.map((row) => entry("row", row)) },
      ],
      banner: [
        {
          entries: [
            { choice: { kind: "banner", source: PICKS_BANNER }, name: t("Featured picks") },
            {
              choice: { kind: "banner", source: MIX_BANNER },
              name: t("What you're watching, then picks"),
            },
          ],
        },
        {
          name: t("From a row"),
          entries: all.filter((row) => row.metas.length > 0).map((row) => entry("banner", row)),
        },
      ],
      page: [
        {
          entries: pages.map((page) => ({
            choice: { kind: "page", source: page.id },
            name: t(page.label),
          })),
        },
      ],
    };
  }, [rows, fresh, order, customization, hasStreaming, hasCollections, pages, t]);

  const words = query.trim().toLocaleLowerCase();
  // A search looks under every tab, the open one first.
  const found = [...TABS].sort((a, b) => Number(b.id === tab) - Number(a.id === tab));
  const shown: Group[] = (
    words
      ? found.map(({ id, label }) => ({
          name: t(label),
          entries: groups[id]
            .flatMap((group) => group.entries)
            .filter(({ name, from }) =>
              `${name} ${from ?? ""}`.toLocaleLowerCase().includes(words),
            ),
        }))
      : groups[tab]
  ).filter((group) => group.entries.length > 0);

  return (
    <Dialog
      onClose={onClose}
      title={pick.swap ? t("Change this tile") : t("Add a tile")}
      width={600}
    >
      <div className="flex h-[min(58vh,560px)] flex-col">
        <UnderlineTabs<Tab>
          label={t("Kind of tile")}
          tabs={TABS.map(({ id, label }) => ({ id, label: t(label) }))}
          value={tab}
          onChange={setTab}
          trailing={
            <SearchField size="sm" value={query} onChange={setQuery} className="mb-1.5 w-[190px]" />
          }
        />
        <div className="-mx-3 min-h-0 flex-1 overflow-y-auto pt-2" key={tab}>
          {shown.length === 0 && (
            <p className="px-3 py-6 text-[14px] text-ink-muted">{t("Nothing found")}</p>
          )}
          {shown.map((group, i) => (
            <section key={group.name ?? i} className="pb-2">
              {group.name && <MenuLabel>{group.name}</MenuLabel>}
              <ul>
                {group.entries.map((entry) => {
                  const here = pick.swap ? sameChoice(entry.choice, pick.swap) : false;
                  const used = tiles.some((tile) => sameChoice(entry.choice, tile));
                  return (
                    <li key={`${entry.choice.kind}:${entry.choice.source ?? ""}`}>
                      <button
                        type="button"
                        disabled={here}
                        onClick={() => onChoose(entry.choice)}
                        className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-1.5 text-start transition-colors hover:bg-[var(--studio-hover,var(--color-raised))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/70 disabled:pointer-events-none disabled:opacity-45"
                      >
                        <span className="min-w-0 flex-1 truncate text-[14px] text-ink">
                          {entry.name}
                          {entry.from && (
                            <span className="ms-2 text-[12.5px] text-ink-subtle">{entry.from}</span>
                          )}
                        </span>
                        {used && (
                          <span className="shrink-0 text-[12.5px] text-ink-subtle">
                            {here ? t("This tile") : t("On your Home")}
                          </span>
                        )}
                        <span aria-hidden className="flex w-[78px] shrink-0 justify-end gap-1">
                          {entry.posters?.map((url, n) => (
                            <img
                              key={`${url}-${n}`}
                              src={sizeImageUrl(url, 92)}
                              alt=""
                              loading="lazy"
                              decoding="async"
                              className="h-[34px] w-[23px] rounded-[3px] bg-elevated object-cover"
                            />
                          ))}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
