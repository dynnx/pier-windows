import type { HomeRow } from "@/views/home/home-types";
import type { Slide } from "@/components/hero-carousel";
import type { HomeRowCustomization } from "./home-customization";
import { HOME_ROWS_OFF_AT_FIRST } from "./home-customization";
import { BECAUSE_ROW, HIDDEN_GEMS_ROW, SEASON_ANIME_ROW } from "./home-defaults";

// A Home somebody put together from tiles. It is kept beside the order and the hidden rows, which
// stay as they were, so the normal Home is always one press away.

export type HomeTileKind = "banner" | "continue" | "row" | "streaming" | "collections" | "page";
export type HomeTileSize = "full" | "half" | "third";
export type HomeTileLook = "auto" | "slim" | "posters" | "wide" | "top10";

export type HomeTile = {
  id: string;
  kind: HomeTileKind;
  size: HomeTileSize;
  /** A row's key, a page's id, or what a banner shows: MIX_BANNER, PICKS_BANNER or a row's key. */
  source?: string;
  look?: HomeTileLook;
  name?: string;
};

/** What somebody picks for a tile. Its place and its size belong to the tile itself. */
export type TileChoice = Pick<HomeTile, "kind" | "source">;

export const MAX_TILES = 150;
/** What is being watched, then the featured picks, as on the normal Home. */
export const MIX_BANNER = "mix";
export const PICKS_BANNER = "picks";

const KINDS: readonly string[] = ["banner", "continue", "row", "streaming", "collections", "page"];
const SIZES: readonly string[] = ["full", "half", "third"];
const NEEDS_SOURCE = new Set<HomeTileKind>(["banner", "row", "page"]);
const LOOKS: Partial<Record<HomeTileKind, readonly HomeTileLook[]>> = {
  banner: ["auto", "slim"],
  row: ["auto", "posters", "wide", "top10"],
};
const MAX_SOURCE = 300;
const MAX_NAME = 80;

export function tileLooks(kind: HomeTileKind): readonly HomeTileLook[] {
  return LOOKS[kind] ?? [];
}

/** Rows and pages carry a name of their own. A banner shows the titles' names instead. */
export function canRenameTile(kind: HomeTileKind): boolean {
  return kind === "row" || kind === "page";
}

/**
 * The saved tiles that make sense. They also arrive from other devices, and an address could hold
 * a key, so a tile that names one is left out.
 */
export function readTiles(saved: unknown): HomeTile[] {
  if (!Array.isArray(saved)) return [];
  const out: HomeTile[] = [];
  const ids = new Set<string>();
  for (const raw of saved) {
    if (out.length >= MAX_TILES) break;
    if (!raw || typeof raw !== "object") continue;
    const { id, kind, size, source, look, name } = raw as Record<string, unknown>;
    if (typeof id !== "string" || !id || ids.has(id)) continue;
    if (typeof kind !== "string" || !KINDS.includes(kind)) continue;
    const tile: HomeTile = {
      id,
      kind: kind as HomeTileKind,
      size: SIZES.includes(size as string) ? (size as HomeTileSize) : "full",
    };
    if (NEEDS_SOURCE.has(tile.kind)) {
      if (typeof source !== "string" || !source || source.length > MAX_SOURCE) continue;
      if (source.includes("://")) continue;
      tile.source = source;
    }
    if (look !== "auto" && tileLooks(tile.kind).includes(look as HomeTileLook))
      tile.look = look as HomeTileLook;
    const words = typeof name === "string" ? name.trim().slice(0, MAX_NAME) : "";
    if (words && canRenameTile(tile.kind) && !words.includes("://")) tile.name = words;
    ids.add(id);
    out.push(tile);
  }
  return out;
}

export function newTileId(tiles: readonly HomeTile[]): string {
  const used = new Set(tiles.map((tile) => tile.id));
  for (;;) {
    const id = `t${Math.random().toString(36).slice(2, 9)}`;
    if (!used.has(id)) return id;
  }
}

/** The banner that opens the page: first, as wide as the page, and tall. */
export function leadBanner(tiles: readonly HomeTile[]): HomeTile | null {
  const first = tiles[0];
  return first?.kind === "banner" && first.size === "full" && first.look !== "slim" ? first : null;
}

/** A new tile goes to the top, right under the banner that opens the page. */
export function addTile(
  tiles: readonly HomeTile[],
  choice: TileChoice,
): { tiles: HomeTile[]; id: string | null } {
  if (tiles.length >= MAX_TILES) return { tiles: [...tiles], id: null };
  const tile: HomeTile = {
    id: newTileId(tiles),
    size: choice.kind === "page" ? "third" : "full",
    ...choice,
  };
  const at = leadBanner(tiles) ? 1 : 0;
  return { tiles: [...tiles.slice(0, at), tile, ...tiles.slice(at)], id: tile.id };
}

/** Puts something else in a tile's place. A name or a look only stays while it still fits. */
export function swapTile(tiles: readonly HomeTile[], id: string, choice: TileChoice): HomeTile[] {
  return tiles.map((tile) => {
    if (tile.id !== id) return tile;
    if (tile.kind === choice.kind && tile.source === choice.source) return tile;
    const next: HomeTile = { id, size: tile.size, kind: choice.kind };
    if (choice.source) next.source = choice.source;
    if (tile.look && tile.kind === choice.kind) next.look = tile.look;
    return next;
  });
}

export function moveTile(tiles: readonly HomeTile[], id: string, to: number): HomeTile[] {
  const from = tiles.findIndex((tile) => tile.id === id);
  const at = Math.max(0, Math.min(tiles.length - 1, to));
  if (from < 0 || from === at) return [...tiles];
  const next = [...tiles];
  const [tile] = next.splice(from, 1);
  next.splice(at, 0, tile);
  return next;
}

export function patchTile(
  tiles: readonly HomeTile[],
  id: string,
  patch: Partial<Pick<HomeTile, "size" | "look" | "name">>,
): HomeTile[] {
  return readTiles(tiles.map((tile) => (tile.id === id ? { ...tile, ...patch } : tile)));
}

type SeedRow = Pick<HomeRow, "key" | "rank"> & { ranked: boolean };

/** The normal Home, in the order it shows its parts. */
export type HomeParts = {
  banner: string | null;
  continueWatching: boolean;
  continueFirst: boolean;
  top: SeedRow[];
  streaming: boolean;
  middle: SeedRow[];
  /** The key of the row shown as a Top 10 above the others. */
  top10: string | null;
  collections: boolean;
  rest: SeedRow[];
};

/** The normal Home as tiles, so somebody starts from what they already have. */
export function tilesFromHome(parts: HomeParts): HomeTile[] {
  const out: HomeTile[] = [];
  const put = (kind: HomeTileKind, source?: string, look?: HomeTileLook) => {
    const tile: HomeTile = { id: `t${out.length + 1}`, kind, size: "full" };
    if (source) tile.source = source;
    if (look) tile.look = look;
    out.push(tile);
  };
  const row = ({ key, rank, ranked }: SeedRow) =>
    put("row", key, ranked === !!rank ? undefined : ranked ? "top10" : "posters");
  if (parts.continueWatching && parts.continueFirst) put("continue");
  if (parts.banner) put("banner", parts.banner);
  if (parts.continueWatching && !parts.continueFirst) put("continue");
  parts.top.forEach(row);
  if (parts.streaming) put("streaming");
  parts.middle.forEach(row);
  if (parts.top10) put("row", parts.top10, "top10");
  if (parts.collections) put("collections");
  parts.rest.forEach(row);
  return readTiles(out);
}

/** Parts of Home that load or show something only while they are switched on. */
const SWITCHED = [
  "home-manga",
  "home-sports",
  "new-episodes",
  "coming-up",
  "tmdb-top10-mix",
  BECAUSE_ROW,
  SEASON_ANIME_ROW,
  HIDDEN_GEMS_ROW,
];

/** The saved Home as its tiles need it: what no tile asks for is switched off, and the rest on. */
export function tileCustomization(
  saved: HomeRowCustomization,
  tiles: readonly HomeTile[],
): HomeRowCustomization {
  const rows = new Set(tiles.map((tile) => tile.source).filter((key): key is string => !!key));
  const hidden = SWITCHED.filter((key) => !rows.has(key));
  if (!tiles.some((tile) => tile.kind === "continue")) hidden.push("cw");
  if (!leadBanner(tiles)) hidden.push("hero");
  return {
    ...saved,
    order: [],
    hidden,
    numerals: [],
    heroSource: null,
    cwTop: false,
    shown: [...HOME_ROWS_OFF_AT_FIRST].filter((key) => rows.has(key)),
  };
}

/** A row's titles for a banner, the ones with a wide picture first. */
export function bannerSlidesOf(metas: HomeRow["metas"], most = 4): Slide[] {
  const usable = metas.filter((meta) => typeof meta.id === "string");
  return [
    ...usable.filter((meta) => meta.background && meta.background !== meta.poster),
    ...usable.filter(
      (meta) => meta.poster && (!meta.background || meta.background === meta.poster),
    ),
  ]
    .slice(0, most)
    .map((meta) => ({ meta }));
}
