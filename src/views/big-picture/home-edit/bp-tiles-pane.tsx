import { useState, type ReactNode } from "react";
import { Plus, Undo2 } from "lucide-react";
import { useCustomLists } from "@/lib/custom-lists";
import { addListRow } from "@/lib/home-customization";
import {
  canRenameTile,
  MIX_BANNER,
  PICKS_BANNER,
  tileLooks,
  type HomeTile,
  type HomeTileLook,
  type HomeTileSize,
  type TileChoice,
} from "@/lib/home-tiles";
import { useSettings } from "@/lib/settings";
import { useBpT } from "../bp-i18n";
import { BpsButton, BpsDialog, BpsMenuItem, BpsSettingsGroup, BpsSettingsRow } from "../studio";
import { BpArrangeList, bpLineKey } from "./bp-arrange-list";
import { BpHomePane, BpOver } from "./bp-home-pane";
import { useBpTilePages } from "./bp-pages";
import { useBpAddRow } from "./use-bp-add-row";
import { useBpHomeEdit } from "./use-bp-home-edit";
import { useBpTileEdits } from "./use-bp-tile-edits";
import { useBpTyping } from "./use-bp-typing";

const LIST = "tiles";
const ADD_KEY = "tiles:add";
const OWN_LIST = "list-";
const ADDED = /^(list-|source-|collection-)/;
const YOURS = /^(because-|library-groups|harbor-|trakt-|simkl-|pinned)/;

const SIZES: { id: HomeTileSize; label: string }[] = [
  { id: "full", label: "Full width" },
  { id: "half", label: "Half width" },
  { id: "third", label: "A third of the width" },
];
const LOOKS: Record<HomeTileLook, string> = {
  auto: "Usual look",
  slim: "Slim",
  posters: "Posters",
  wide: "Wide pictures",
  top10: "Top 10",
};

type RowGroup = "yours" | "added" | "catalogs";
type Open =
  | { at: "tile" | "size" | "look"; id: string }
  | { at: "kinds" | "banner" | "pages"; swap: string | null }
  | { at: "rows"; swap: string | null; group: RowGroup }
  | { at: "clear" };

/** Settings, Home, Your Home: the tiles in their order, and everything that can be done to one. */
export function BpTilesPane({ onBack }: { onBack: () => void }) {
  const t = useBpT();
  const { settings } = useSettings();
  const edit = useBpHomeEdit();
  const edits = useBpTileEdits(edit);
  const pages = useBpTilePages();
  const lists = useCustomLists();
  const typing = useBpTyping();
  const [open, setOpen] = useState<Open | null>(null);
  const [swapFor, setSwapFor] = useState<string | null>(null);
  const [land, setLand] = useState<{ key: string; at: number } | null>(null);
  const { tiles } = edits;
  const close = () => setOpen(null);
  // After a closing dialog has handed the ring back.
  const landOn = (id: string | null) => {
    if (id) window.setTimeout(() => setLand({ key: id, at: Date.now() }), 0);
  };

  const addRow = useBpAddRow({
    back: ADD_KEY,
    onSources: (sources) => landOn(edits.addSources(sources, swapFor)),
    onList: (id) => {
      // A list only becomes a row once Home knows it.
      edit.save({ listRows: addListRow(edit.custom, id).listRows });
      landOn(edits.choose({ kind: "row", source: OWN_LIST + id }, swapFor));
    },
  });

  const rowName = (key: string): string => {
    const list = key.startsWith(OWN_LIST)
      ? lists.find(({ id }) => OWN_LIST + id === key)?.name
      : undefined;
    const source = edit.custom.customSources.find(({ id }) => `source-${id}` === key)?.title;
    return edit.custom.renamed[key] ?? list ?? source ?? edit.ownName(key);
  };
  const nameOf = (tile: HomeTile): string => {
    const key = tile.source ?? "";
    switch (tile.kind) {
      case "continue":
        return t("Continue Watching");
      case "streaming":
        return t("Streaming services");
      case "collections":
        return t("Collections");
      case "banner":
        if (key === MIX_BANNER) return t("What you're watching, then picks");
        return key === PICKS_BANNER ? t("Featured picks") : rowName(key);
      case "page": {
        const page = pages.get(key);
        return tile.name ?? (page ? t(page.label) : t("Not available right now"));
      }
      case "row":
        return tile.name ?? rowName(key);
    }
  };
  const kindOf = (tile: HomeTile): string => {
    const kind =
      tile.kind === "banner"
        ? t("Banner")
        : tile.kind === "page"
          ? t("Page")
          : tile.look === "top10"
            ? t("Top 10")
            : t("Row");
    const size = SIZES.find(({ id }) => id === tile.size);
    return tile.size === "full" || !size ? kind : `${kind} · ${t(size.label)}`;
  };

  const dialog = (
    key: string,
    title: string,
    items: ReactNode,
    back: () => void = close,
    extra?: { description?: string; actions?: ReactNode },
  ) => (
    <BpsDialog
      key={key}
      title={title}
      description={extra?.description}
      onClose={back}
      actions={
        <>
          <BpsButton onSelect={back}>{back === close ? t("Cancel") : t("Back")}</BpsButton>
          {extra?.actions}
        </>
      }
    >
      {items}
    </BpsDialog>
  );

  const tileDialog = (at: "tile" | "size" | "look", tile: HomeTile) => {
    const back = () => setOpen({ at: "tile", id: tile.id });
    const patch = (change: Parameters<typeof edits.patch>[1]) => {
      edits.patch(tile.id, change);
      close();
    };
    if (at === "size")
      return dialog(
        "size",
        t("Size"),
        SIZES.map(({ id, label }) => (
          <BpsMenuItem
            key={id}
            label={t(label)}
            picked={tile.size === id}
            autofocus={tile.size === id}
            onSelect={() => patch({ size: id })}
          />
        )),
        back,
      );
    const look = tile.look ?? "auto";
    if (at === "look")
      return dialog(
        "look",
        t("Look"),
        tileLooks(tile.kind).map((id) => (
          <BpsMenuItem
            key={id}
            label={t(LOOKS[id])}
            picked={look === id}
            autofocus={look === id}
            onSelect={() => patch({ look: id })}
          />
        )),
        back,
      );
    const size = SIZES.find(({ id }) => id === tile.size);
    return dialog(
      tile.id,
      nameOf(tile),
      <>
        {tiles[0]?.id !== tile.id && (
          <BpsMenuItem
            label={t("Move to top")}
            onSelect={() => {
              edits.move(tile.id, 0);
              close();
              landOn(tile.id);
            }}
          />
        )}
        <BpsMenuItem
          label={t("Size")}
          hint={size && t(size.label)}
          onSelect={() => setOpen({ at: "size", id: tile.id })}
        />
        {tileLooks(tile.kind).length > 0 && (
          <BpsMenuItem
            label={t("Look")}
            hint={t(LOOKS[look])}
            onSelect={() => setOpen({ at: "look", id: tile.id })}
          />
        )}
        <BpsMenuItem
          label={t("Change this tile")}
          onSelect={() => setOpen({ at: "kinds", swap: tile.id })}
        />
        {canRenameTile(tile.kind) && (
          <BpsMenuItem
            label={t("Rename")}
            onSelect={() => {
              close();
              typing.ask({
                label: t("Rename"),
                start: nameOf(tile),
                back: bpLineKey(LIST, tile.id),
                done: (text) => {
                  const own = nameOf({ ...tile, name: undefined });
                  edits.patch(tile.id, { name: text.trim() === own ? "" : text });
                },
              });
            }}
          />
        )}
        <BpsMenuItem
          danger
          label={t("Remove from Home")}
          onSelect={() => {
            const i = tiles.findIndex(({ id }) => id === tile.id);
            edits.remove(tile.id);
            close();
            landOn((tiles[i + 1] ?? tiles[i - 1])?.id ?? null);
          }}
        />
      </>,
    );
  };

  const picker = (step: Extract<Open, { swap: string | null }>) => {
    const { swap } = step;
    const used = (choice: TileChoice) =>
      tiles.some((tile) => tile.kind === choice.kind && tile.source === choice.source);
    const pick = (choice: TileChoice, label: string) => (
      <BpsMenuItem
        key={choice.source ?? choice.kind}
        label={label}
        hint={used(choice) ? t("On your Home") : undefined}
        onSelect={() => {
          landOn(edits.choose(choice, swap));
          close();
        }}
      />
    );
    const kinds = () => setOpen({ at: "kinds", swap });
    if (step.at === "pages")
      return dialog(
        "pages",
        t("Page"),
        [...pages].map(([id, page]) => pick({ kind: "page", source: id }, t(page.label))),
        kinds,
      );
    const catalogs = edit.all.map((row) => row.key);
    const row = (key: string) => pick({ kind: "row", source: key }, edit.nameOf(key));
    if (step.at === "rows") {
      const groups: Record<RowGroup, string[]> = {
        yours: [...edit.own, ...catalogs.filter((key) => YOURS.test(key))],
        added: catalogs.filter((key) => ADDED.test(key)),
        catalogs: catalogs.filter((key) => !YOURS.test(key) && !ADDED.test(key)),
      };
      const titles = { yours: "Your rows", added: "Added by you", catalogs: "Catalogs" };
      return dialog(step.group, t(titles[step.group]), groups[step.group].map(row), kinds);
    }
    if (step.at === "banner")
      return dialog(
        "banner",
        t("Banner"),
        <>
          {pick({ kind: "banner", source: MIX_BANNER }, t("What you're watching, then picks"))}
          {pick({ kind: "banner", source: PICKS_BANNER }, t("Featured picks"))}
          {catalogs.map((key) => pick({ kind: "banner", source: key }, edit.nameOf(key)))}
        </>,
        kinds,
      );
    const rows = (group: RowGroup) => () => setOpen({ at: "rows", swap, group });
    return dialog(
      "kinds",
      swap ? t("Change this tile") : t("Add a tile"),
      <>
        <BpsMenuItem label={t("Banner")} onSelect={() => setOpen({ at: "banner", swap })} />
        {pick({ kind: "continue" }, t("Continue Watching"))}
        <BpsMenuItem label={t("Your rows")} onSelect={rows("yours")} />
        {catalogs.some((key) => ADDED.test(key)) && (
          <BpsMenuItem label={t("Added by you")} onSelect={rows("added")} />
        )}
        <BpsMenuItem label={t("Catalogs")} onSelect={rows("catalogs")} />
        <BpsMenuItem
          label={t("Add a row")}
          onSelect={() => {
            setSwapFor(swap);
            close();
            addRow.open();
          }}
        />
        {settings.tmdbKey ? pick({ kind: "streaming" }, t("Streaming services")) : null}
        {settings.tmdbKey ? pick({ kind: "collections" }, t("Collections")) : null}
        <BpsMenuItem label={t("Page")} onSelect={() => setOpen({ at: "pages", swap })} />
      </>,
    );
  };

  const opened = open && "id" in open ? tiles.find(({ id }) => id === open.id) : undefined;
  return (
    <BpHomePane
      title={t("Your Home")}
      onBack={onBack}
      actions={
        edits.on ? (
          <>
            <BpsButton
              icon={<Plus aria-hidden size={18} strokeWidth={2} />}
              restoreKey={ADD_KEY}
              onSelect={() => setOpen({ at: "kinds", swap: null })}
            >
              {t("Add a tile")}
            </BpsButton>
            <BpsButton
              icon={<Undo2 aria-hidden size={18} strokeWidth={2} />}
              restoreKey="tiles:undo"
              disabled={!edits.canUndo}
              onSelect={edits.undo}
            >
              {t("Undo")}
            </BpsButton>
            <BpsButton
              restoreKey="tiles:clear"
              disabled={tiles.length === 0}
              onSelect={() => setOpen({ at: "clear" })}
            >
              {t("Clear all")}
            </BpsButton>
          </>
        ) : undefined
      }
    >
      <BpsSettingsGroup>
        <BpsSettingsRow
          autofocus
          title={t("Use your own Home")}
          description={t("Off shows the normal Home. Your tiles stay saved.")}
          on={edits.on}
          restoreKey="tiles:on"
          onSelect={() => edits.setOn(!edits.on)}
        />
      </BpsSettingsGroup>
      {edits.on && (
        <BpsSettingsGroup
          description={
            tiles.length === 0 ? t("Nothing here yet. Add your first tile.") : undefined
          }
        >
          <BpArrangeList
            list={LIST}
            land={land}
            items={tiles.map((tile) => ({
              key: tile.id,
              title: nameOf(tile),
              value: kindOf(tile),
            }))}
            onPress={(id) => setOpen({ at: "tile", id })}
            onMove={(id, delta) =>
              edits.move(id, tiles.findIndex((tile) => tile.id === id) + delta)
            }
          />
        </BpsSettingsGroup>
      )}
      <BpOver>
        {open && "id" in open && opened && tileDialog(open.at, opened)}
        {open && "swap" in open && picker(open)}
        {open?.at === "clear" &&
          dialog("clear", t("Clear all"), null, close, {
            description: t("Every tile is taken off your Home. Undo brings them back."),
            actions: (
              <BpsButton
                onSelect={() => {
                  edits.clear();
                  close();
                }}
              >
                {t("Clear all")}
              </BpsButton>
            ),
          })}
      </BpOver>
      {addRow.node}
      {typing.field}
    </BpHomePane>
  );
}
