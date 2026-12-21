import type { HomeTile, HomeTileSize } from "@/lib/home-tiles";

const SPAN: Record<HomeTileSize, number> = { full: 12, half: 6, third: 4 };
const WIDE = 12;

export const bpTileSpan = (tile: HomeTile): number => SPAN[tile.size];

/** The tiles in rows of the page: side by side while they fit, in the order they were put. */
export function packBpTiles(tiles: readonly HomeTile[]): HomeTile[][] {
  const rows: HomeTile[][] = [];
  let left = 0;
  for (const tile of tiles) {
    const span = bpTileSpan(tile);
    if (span > left) {
      rows.push([]);
      left = WIDE;
    }
    rows[rows.length - 1].push(tile);
    left -= span;
  }
  return rows;
}
