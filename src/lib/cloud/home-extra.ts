import { isValidSourceRow, type SourceRow } from "@/lib/custom-sources";
import { MAX_TILES, MIX_BANNER, PICKS_BANNER, type HomeTile } from "@/lib/home-tiles";
import type { Settings } from "@/lib/settings/types";
import { one, type Json, type SyncLine } from "@/lib/tv-link/sync";
import { HOME_FAMILY, homeLine, homeNames, type HomeHost } from "./home-layout";

// The parts of Home that came after the rows: what fills the banner, the rows somebody added and
// the Home made of tiles. They are keys of the same family, each with a line of its own, so an app
// from before them keeps what it is handed without reading it. Rows go by their shared names.

export const HOME_BANNER = `${HOME_FAMILY}banner`;
export const HOME_FEED = `${HOME_FAMILY}feed`;
export const HOME_SOURCES = `${HOME_FAMILY}source|`;
export const HOME_TILES = `${HOME_FAMILY}tiles`;
export const HOME_TILES_ON = `${HOME_FAMILY}tilesOn`;

type Rows = Settings["homeRows"];
type Feed = Settings["heroFeed"];
type Name = (id: string) => string;

const FEEDS: readonly Feed[] = ["trending", "trakt", "simkl", "classic"];
const MAX_SOURCE = 300;

const hasAddress = (value: unknown): boolean => /:\/\//.test(JSON.stringify(value) ?? "");

/**
 * The tiles with their rows under other names. Tiles and fields from a newer app stay as they are;
 * one that holds an address, which could hold a key, is left out.
 */
function renameTiles(saved: unknown, name: Name): HomeTile[] {
  if (!Array.isArray(saved)) return [];
  return saved
    .filter((tile) => tile && typeof tile === "object" && !hasAddress(tile))
    .slice(0, MAX_TILES)
    .map((tile: HomeTile) => {
      const row =
        tile.kind === "row" ||
        (tile.kind === "banner" && tile.source !== MIX_BANNER && tile.source !== PICKS_BANNER);
      return row && typeof tile.source === "string" ? { ...tile, source: name(tile.source) } : tile;
    });
}

/** Everything under `key|home|` for the web apps. */
export function homeLines(host: HomeHost): SyncLine[] {
  const rows = (): Rows => host.settings().homeRows;
  const put = (patch: Partial<Rows>): void => host.update({ homeRows: { ...rows(), ...patch } });
  const names = (): { out: Name; back: Name } | null => {
    const addons = host.addons();
    if (!addons) return null;
    const { out, back } = homeNames(addons);
    return { out: (id) => out.get(id) ?? id, back: (id) => back.get(id) ?? id };
  };

  const banner = one(
    HOME_BANNER,
    null,
    () => {
      const name = names();
      if (!name) return undefined;
      const row = rows().heroSource;
      return row && !hasAddress(row) ? name.out(row) : null;
    },
    (value) => {
      const name = names();
      if (!name) return;
      if (value === null) put({ heroSource: null });
      else if (typeof value === "string" && value.length > 0 && value.length <= MAX_SOURCE)
        put({ heroSource: name.back(value) });
    },
  );

  const feed = one(
    HOME_FEED,
    "trending",
    () => host.settings().heroFeed ?? "trending",
    (value) => {
      const next = value ?? "trending";
      if (FEEDS.includes(next as Feed)) host.update({ heroFeed: next as Feed });
    },
  );

  const tiles = one(
    HOME_TILES,
    null,
    () => {
      const name = names();
      if (!name) return undefined;
      const saved = rows().tiles;
      return saved ? (renameTiles(saved, name.out) as unknown as Json) : null;
    },
    (value) => {
      const name = names();
      if (name && (value === null || Array.isArray(value)))
        put({ tiles: renameTiles(value, name.back) });
    },
  );

  const tilesOn = one(
    HOME_TILES_ON,
    false,
    () => !!rows().tilesOn,
    (value) => {
      if (value === null || typeof value === "boolean") put({ tilesOn: value === true });
    },
  );

  const sources: SyncLine = {
    key: HOME_SOURCES,
    read: () =>
      Object.fromEntries(
        (rows().customSources ?? [])
          .filter((row) => row.id && !row.id.includes("://"))
          .map((row) => [HOME_SOURCES + row.id, row as unknown as Json]),
      ),
    write: (changes) => {
      let next = rows().customSources ?? [];
      for (const [key, value] of Object.entries(changes)) {
        const id = key.slice(HOME_SOURCES.length);
        if (value === null) next = next.filter((row) => row.id !== id);
        else if (isValidSourceRow(value) && value.id === id) {
          const row = value as SourceRow;
          next = next.some((held) => held.id === id)
            ? next.map((held) => (held.id === id ? row : held))
            : [...next, row];
        }
      }
      put({ customSources: next });
    },
  };

  return [homeLine(host), banner, feed, sources, tiles, tilesOn];
}
