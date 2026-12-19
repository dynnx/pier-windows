import { useCallback, useEffect, useRef, useState } from "react";
import type { SourceRow } from "@/lib/custom-sources";
import { addCustomSources, type HomeRowCustomization } from "@/lib/home-customization";
import {
  addTile,
  moveTile,
  patchTile,
  readTiles,
  swapTile,
  type HomeTile,
  type TileChoice,
} from "@/lib/home-tiles";
import { useSettings } from "@/lib/settings";

const UNDO_STEPS = 40;

/** What the picker is open for: a new tile, or something else in the place of one. */
export type TilePick = { swap: HomeTile | null };

/** The edits of a Home made from tiles. `fromHome` gives the normal Home as tiles. */
export function useTileEdits(fromHome: () => HomeTile[]) {
  const { settings, update } = useSettings();
  const saved = useRef<HomeRowCustomization>(settings.homeRows);
  useEffect(() => {
    saved.current = settings.homeRows;
  }, [settings.homeRows]);
  const [past, setPast] = useState<HomeTile[][]>([]);
  const [pick, setPick] = useState<TilePick | null>(null);
  /** The tile to bring into sight, because it was just added or changed. */
  const [fresh, setFresh] = useState<string | null>(null);
  // The normal Home as it was copied. Leaving it untouched goes back to the normal Home.
  const copied = useRef<string | null>(null);

  const save = useCallback(
    (patch: Partial<HomeRowCustomization>) => {
      // Two edits can come before the settings are handed back.
      saved.current = { ...saved.current, ...patch };
      update({ homeRows: saved.current });
    },
    [update],
  );
  const current = useCallback(() => readTiles(saved.current.tiles), []);
  const change = useCallback(
    (tiles: HomeTile[], patch: Partial<HomeRowCustomization> = {}) => {
      const before = current();
      setPast((steps) => [...steps.slice(1 - UNDO_STEPS), before]);
      save({ ...patch, tiles, tilesOn: true });
    },
    [current, save],
  );

  const start = useCallback(() => {
    let tiles = current();
    if (tiles.length === 0) {
      tiles = fromHome();
      copied.current = JSON.stringify(tiles);
    }
    setPast([]);
    save({ tiles, tilesOn: true });
    setPick({ swap: null });
  }, [current, fromHome, save]);

  const choose = useCallback(
    (choice: TileChoice) => {
      if (pick?.swap) {
        change(swapTile(current(), pick.swap.id, choice));
        setFresh(pick.swap.id);
      } else {
        const added = addTile(current(), choice);
        if (added.id) change(added.tiles);
        setFresh(added.id);
      }
      setPick(null);
    },
    [pick, change, current],
  );

  const addSources = useCallback(
    (sources: SourceRow[]) => {
      let tiles = current();
      for (const source of sources) {
        const key = `source-${source.id}`;
        if (tiles.some((tile) => tile.source === key)) continue;
        const added = addTile(tiles, { kind: "row", source: key });
        tiles = added.tiles;
        if (added.id) setFresh(added.id);
      }
      change(tiles, { customSources: addCustomSources(saved.current, sources).customSources });
    },
    [change, current],
  );

  const undo = useCallback(() => {
    const before = past.at(-1);
    if (!before) return;
    setPast(past.slice(0, -1));
    save({ tiles: before });
  }, [past, save]);

  const finish = useCallback(() => {
    if (copied.current && JSON.stringify(current()) === copied.current) {
      save({ tiles: [], tilesOn: false });
    }
    copied.current = null;
    setPast([]);
    setFresh(null);
  }, [current, save]);

  return {
    pick,
    fresh,
    canUndo: past.length > 0,
    start,
    choose,
    addSources,
    undo,
    finish,
    openPicker: useCallback((swap: HomeTile | null) => setPick({ swap }), []),
    closePicker: useCallback(() => setPick(null), []),
    move: useCallback(
      (id: string, to: number) => change(moveTile(current(), id, to)),
      [change, current],
    ),
    patch: useCallback(
      (id: string, patch: Parameters<typeof patchTile>[2]) =>
        change(patchTile(current(), id, patch)),
      [change, current],
    ),
    remove: useCallback(
      (id: string) => change(current().filter((tile) => tile.id !== id)),
      [change, current],
    ),
    clear: useCallback(() => change([]), [change]),
    /** Back to the normal Home. The tiles stay saved. */
    leave: useCallback(() => {
      copied.current = null;
      save({ tilesOn: false });
    }, [save]),
  };
}

export type TileEdits = ReturnType<typeof useTileEdits>;
