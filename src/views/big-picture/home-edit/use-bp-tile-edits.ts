import { useState } from "react";
import type { SourceRow } from "@/lib/custom-sources";
import { addCustomSources, isRowHidden, isRowRanked } from "@/lib/home-customization";
import {
  addTile,
  MIX_BANNER,
  moveTile,
  patchTile,
  readTiles,
  swapTile,
  tilesFromHome,
  type HomeTile,
  type TileChoice,
} from "@/lib/home-tiles";
import { useSettings } from "@/lib/settings";
import { bpListedRows } from "../bp-home-rows";
import type { BpHomeEdit } from "./use-bp-home-edit";

const UNDO_STEPS = 40;

/** The edits of a Home made from tiles, each saved at once. */
export function useBpTileEdits(edit: BpHomeEdit) {
  const { settings } = useSettings();
  const { custom, save } = edit;
  const [past, setPast] = useState<HomeTile[][]>([]);
  const tiles = readTiles(custom.tiles);

  const change = (next: HomeTile[], patch: Parameters<typeof save>[0] = {}) => {
    setPast((steps) => [...steps.slice(1 - UNDO_STEPS), tiles]);
    save({ ...patch, tiles: next });
  };

  /** The normal Home as tiles, to start from what is there already. */
  const fromHome = (): HomeTile[] => {
    const keys = edit.all.map((row) => row.key);
    const shown = bpListedRows(custom, keys, false).filter(
      (key) => !isRowHidden(custom, key) && (edit.rows.has(key) || edit.own.includes(key)),
    );
    const seed = (key: string) => {
      const row = edit.rows.get(key);
      return { key, rank: row?.rank, ranked: row ? isRowRanked(custom, row) : false };
    };
    const first = shown.findIndex((key) => edit.rows.has(key));
    const at = first < 0 ? shown.length : first;
    const lead = edit.rows.get(shown[at]);
    const numbered = !!lead && lead.metas.length >= 10 && !edit.plain.includes(lead.key);
    const tmdb = Boolean(settings.tmdbKey);
    return tilesFromHome({
      banner: custom.hidden.includes("hero") ? null : (custom.heroSource ?? MIX_BANNER),
      continueWatching: !custom.hidden.includes("cw"),
      continueFirst: false,
      top: shown.slice(0, at).map(seed),
      streaming: tmdb && Object.values(settings.streaming).some(Boolean),
      middle: [],
      top10: numbered ? lead.key : null,
      collections: tmdb && !custom.hidden.includes("collections"),
      rest: shown.slice(numbered ? at + 1 : at).map(seed),
    });
  };

  return {
    tiles,
    on: custom.tilesOn === true,
    canUndo: past.length > 0,
    setOn: (on: boolean) => {
      if (on && tiles.length === 0) save({ tiles: fromHome(), tilesOn: true });
      else save({ tilesOn: on });
    },
    /** The id of the tile that was added or changed, or null when there is no room for another. */
    choose: (choice: TileChoice, swap: string | null): string | null => {
      if (swap) {
        change(swapTile(tiles, swap, choice));
        return swap;
      }
      const added = addTile(tiles, choice);
      if (added.id) change(added.tiles);
      return added.id;
    },
    addSources: (sources: SourceRow[], swap: string | null): string | null => {
      let next: HomeTile[] = tiles;
      let id: string | null = null;
      sources.forEach((source, i) => {
        const choice: TileChoice = { kind: "row", source: `source-${source.id}` };
        if (swap && i === 0) {
          next = swapTile(next, swap, choice);
          id = swap;
          return;
        }
        if (next.some((tile) => tile.source === choice.source)) return;
        const added = addTile(next, choice);
        next = added.tiles;
        id ??= added.id;
      });
      change(next, { customSources: addCustomSources(custom, sources).customSources });
      return id;
    },
    move: (id: string, to: number) => change(moveTile(tiles, id, to)),
    patch: (id: string, patch: Parameters<typeof patchTile>[2]) =>
      change(patchTile(tiles, id, patch)),
    remove: (id: string) => change(tiles.filter((tile) => tile.id !== id)),
    clear: () => change([]),
    undo: () => {
      const before = past.at(-1);
      if (!before) return;
      setPast(past.slice(0, -1));
      save({ tiles: before });
    },
  };
}
