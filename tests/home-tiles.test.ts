import assert from "node:assert/strict";
import test from "node:test";
import {
  addTile,
  bannerSlidesOf,
  leadBanner,
  MAX_TILES,
  MIX_BANNER,
  moveTile,
  patchTile,
  PICKS_BANNER,
  readTiles,
  swapTile,
  tileCustomization,
  tilesFromHome,
  type HomeParts,
  type HomeTile,
} from "../src/lib/home-tiles.ts";
import type { HomeRowCustomization } from "../src/lib/home-customization.ts";

const banner: HomeTile = { id: "b", kind: "banner", size: "full", source: PICKS_BANNER };
const watching: HomeTile = { id: "c", kind: "continue", size: "full" };
const row: HomeTile = { id: "r", kind: "row", size: "half", source: "tmdb-popular-movies" };
const ids = (tiles: HomeTile[]) => tiles.map((tile) => tile.id);

test("only tiles that make sense are read back", () => {
  const read = readTiles([
    banner,
    { ...row, look: "top10", name: "  Mine  " },
    { id: "r", kind: "continue", size: "full" },
    { id: "x1", kind: "poster", size: "full" },
    { id: "x2", kind: "row", size: "full" },
    { id: "x3", kind: "row", size: "full", source: "https://example.com/key/manifest.json" },
    { id: "w", kind: "continue", size: "huge", look: "top10", name: "No" },
    null,
    "row",
  ]);
  assert.deepEqual(read, [
    banner,
    { ...row, look: "top10", name: "Mine" },
    { ...watching, id: "w" },
  ]);
  assert.deepEqual(readTiles(undefined), []);
  assert.deepEqual(readTiles({ 0: banner }), []);
});

test("reading stops at the most tiles a Home can hold", () => {
  const many = Array.from({ length: MAX_TILES + 5 }, (_, i) => ({ ...watching, id: `t${i}` }));
  assert.equal(readTiles(many).length, MAX_TILES);
  const full = addTile(readTiles(many), { kind: "continue" });
  assert.equal(full.id, null);
  assert.equal(full.tiles.length, MAX_TILES);
});

test("a new tile goes on top, but under the banner that opens the page", () => {
  const under = addTile([banner, row], { kind: "continue" });
  assert.deepEqual(ids(under.tiles), ["b", under.id, "r"]);
  const low = addTile([{ ...banner, look: "slim" }, row], { kind: "continue" });
  assert.deepEqual(ids(low.tiles), [low.id, "b", "r"]);
  const page = addTile([], { kind: "page", source: "manga" });
  assert.equal(page.tiles[0].size, "third");
});

test("swapping Continue Watching for a banner keeps its place and width", () => {
  const before = [{ ...watching, size: "half" as const }, row];
  const after = swapTile(before, "c", { kind: "banner", source: MIX_BANNER });
  assert.deepEqual(after, [{ id: "c", kind: "banner", size: "half", source: MIX_BANNER }, row]);
});

test("a swapped row loses its old name, and its look only when the kind changes", () => {
  const named: HomeTile = { ...row, look: "top10", name: "Mine" };
  assert.deepEqual(swapTile([named], "r", { kind: "row", source: "other" }), [
    { ...row, source: "other", look: "top10" },
  ]);
  assert.deepEqual(swapTile([named], "r", { kind: "continue" }), [
    { id: "r", kind: "continue", size: "half" },
  ]);
  assert.deepEqual(swapTile([named], "r", { kind: "row", source: row.source }), [named]);
});

test("tiles move to where they are dropped and never off the end", () => {
  const tiles = [banner, watching, row];
  assert.deepEqual(ids(moveTile(tiles, "r", 0)), ["r", "b", "c"]);
  assert.deepEqual(ids(moveTile(tiles, "b", 99)), ["c", "r", "b"]);
  assert.deepEqual(ids(moveTile(tiles, "nobody", 0)), ["b", "c", "r"]);
  assert.deepEqual(ids(tiles), ["b", "c", "r"]);
});

test("an emptied name and the usual look are not kept", () => {
  const named: HomeTile = { ...row, look: "wide", name: "Mine" };
  assert.deepEqual(patchTile([named], "r", { name: " " }), [{ ...row, look: "wide" }]);
  assert.deepEqual(patchTile([named], "r", { look: "auto" }), [{ ...row, name: "Mine" }]);
});

test("only a wide, tall banner at the very top opens the page", () => {
  assert.equal(leadBanner([banner, row])?.id, "b");
  assert.equal(leadBanner([row, banner]), null);
  assert.equal(leadBanner([{ ...banner, size: "half" }]), null);
  assert.equal(leadBanner([{ ...banner, look: "slim" }]), null);
  assert.equal(leadBanner([]), null);
});

test("the first tiles are the normal Home in its own order", () => {
  const plain = (key: string) => ({ key, ranked: false });
  const parts: HomeParts = {
    banner: MIX_BANNER,
    continueWatching: true,
    continueFirst: false,
    top: [plain("home-manga")],
    streaming: true,
    middle: [plain("popular"), { key: "best", ranked: true }],
    top10: "trending",
    collections: true,
    rest: [{ key: "was-ranked", rank: true, ranked: false }],
  };
  const shown = tilesFromHome(parts).map((t) =>
    [t.kind, t.source, t.look].filter(Boolean).join(" "),
  );
  assert.deepEqual(shown, [
    "banner mix",
    "continue",
    "row home-manga",
    "streaming",
    "row popular",
    "row best top10",
    "row trending top10",
    "collections",
    "row was-ranked posters",
  ]);
  const first = tilesFromHome({ ...parts, continueFirst: true, banner: null });
  assert.deepEqual(
    first.slice(0, 2).map((t) => t.kind),
    ["continue", "row"],
  );
  assert.equal(new Set(ids(first)).size, first.length);
});

test("parts of Home that no tile asks for stay off, and the normal Home is kept", () => {
  const saved = {
    order: ["a", "b"],
    hidden: ["coming-up"],
    renamed: { a: "Mine" },
    numerals: ["a"],
    heroSource: "a",
  } as unknown as HomeRowCustomization;
  const tiles: HomeTile[] = [{ id: "u", kind: "row", size: "full", source: "coming-up" }];
  const used = tileCustomization(saved, tiles);
  assert.equal(used.hidden.includes("coming-up"), false);
  assert.equal(used.hidden.includes("new-episodes"), true);
  assert.equal(used.hidden.includes("cw"), true);
  assert.equal(used.hidden.includes("hero"), true);
  assert.deepEqual(used.renamed, { a: "Mine" });
  assert.deepEqual(saved.order, ["a", "b"]);
  const whole = tileCustomization(saved, [banner, watching]);
  assert.equal(whole.hidden.includes("cw"), false);
  assert.equal(whole.hidden.includes("hero"), false);
});

test("a banner shows the titles with a wide picture first and skips ones without any", () => {
  const title = (id: string, poster?: string, background?: string) => ({
    id,
    name: id,
    type: "movie" as const,
    poster,
    background,
  });
  const slides = bannerSlidesOf([
    title("none"),
    title("poster", "p.jpg"),
    title("same", "s.jpg", "s.jpg"),
    title("wide", "w.jpg", "wide.jpg"),
  ]);
  assert.deepEqual(
    slides.map((slide) => slide.meta.id),
    ["wide", "poster", "same"],
  );
});
