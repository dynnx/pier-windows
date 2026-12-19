import assert from "node:assert/strict";
import test from "node:test";
import type { InstalledAddon } from "../src/lib/addon-store";
import { homeLines } from "../src/lib/cloud/home-extra";
import type { HomeCarry } from "../src/lib/cloud/home-layout";
import { settingsLine } from "../src/lib/cloud/settings-lines";
import type { SourceRow } from "../src/lib/custom-sources";
import type { HomeTile } from "../src/lib/home-tiles";
import { DEFAULT } from "../src/lib/settings/defaults";
import type { Settings } from "../src/lib/settings/types";
import { emptyBook, look, merge, type Json, type SyncItems } from "../src/lib/tv-link/sync";

// The keys and their values are written down in parity/shared/KEYS.md; the iPhone, the Apple TV and
// Google TV read the same ones.

const KITSU = {
  id: "org.example.kitsu",
  transportUrl: "https://anime-kitsu.strem.fun/manifest.json",
  installedAt: 1,
  manifest: {
    id: "org.example.kitsu",
    name: "Kitsu",
    version: "1.0.0",
    catalogs: [{ type: "anime", id: "trending", name: "Trending" }],
  },
} as unknown as InstalledAddon;
const LOCAL = "org.example.kitsu-anime-trending";
const SHARED = "addon:org.example.kitsu:anime:trending";

const SOURCE: SourceRow = {
  id: "mine",
  title: "Mine",
  folders: [
    {
      id: "f1",
      title: "Space",
      coverImageUrl: "https://example.org/a.jpg",
      focusGifUrl: null,
      tileShape: "POSTER",
      catalogSources: [{ addonId: "org.example.kitsu", type: "anime", catalogId: "trending" }],
    },
  ],
};

function device(rows: Partial<Settings["homeRows"]> = {}, addons: InstalledAddon[] | null = [KITSU]) {
  let settings: Settings = { ...DEFAULT, homeRows: { ...DEFAULT.homeRows, ...rows } };
  let carry: HomeCarry = { known: [], plain: [] };
  const held = { addons };
  const update = (patch: Partial<Settings>) => (settings = { ...settings, ...patch });
  const lines = homeLines({
    settings: () => settings,
    update,
    addons: () => held.addons,
    carry: () => carry,
    saveCarry: (next) => (carry = next),
  });
  const book = emptyBook();
  return {
    held,
    book,
    rows: () => settings.homeRows,
    settings: () => settings,
    update,
    set: (patch: Partial<Settings["homeRows"]>) =>
      update({ homeRows: { ...settings.homeRows, ...patch } }),
    look: (now: number) => look(book, lines, now),
    take: (items: SyncItems, now = 1_000_000) => merge(book, lines, items, now),
    sent: (): Record<string, Json> =>
      Object.fromEntries(Object.entries(book.items).map(([key, item]) => [key, item.v])),
    web: settingsLine(() => settings, update),
  };
}

const TILES: HomeTile[] = [
  { id: "a", kind: "banner", size: "full", source: "mix" },
  { id: "b", kind: "row", size: "half", source: LOCAL, name: "Now" },
  { id: "c", kind: "banner", size: "full", look: "slim", source: LOCAL },
  { id: "d", kind: "page", size: "third", source: "anime" },
];

test("a Home nobody changed sends none of the new keys", () => {
  const mac = device();
  mac.look(1000);
  assert.deepEqual(mac.sent(), {});
});

test("tiles leave under the rows' shared names, and only there", () => {
  const mac = device({ tiles: TILES, tilesOn: true, heroSource: LOCAL });
  mac.look(1000);
  const sent = mac.sent();
  assert.deepEqual(
    (sent["key|home|tiles"] as { source?: string }[]).map((tile) => tile.source),
    ["mix", SHARED, SHARED, "anime"],
  );
  assert.equal(sent["key|home|tilesOn"], true);
  assert.equal(sent["key|home|banner"], SHARED);
  const plain = JSON.stringify(mac.web.read());
  assert.ok(!plain.includes("tiles"), plain);
});

test("the iPhone's tiles arrive under this device's own names", () => {
  const mac = device();
  mac.look(1000);
  mac.take({
    "key|home|tiles": {
      at: 2000,
      v: [
        { id: "x", kind: "row", size: "full", source: SHARED },
        { id: "y", kind: "row", size: "full", source: "addon:other:movie:top" },
        { id: "z", kind: "clock", size: "full", face: "round" },
      ],
    },
    "key|home|tilesOn": { at: 2000, v: true },
    "key|home|feed": { at: 2000, v: "classic" },
    "key|home|banner": { at: 2000, v: SHARED },
  });
  const rows = mac.rows();
  assert.deepEqual(
    rows.tiles?.map((tile) => tile.source),
    [LOCAL, "addon:other:movie:top", undefined],
  );
  assert.equal(rows.tilesOn, true);
  assert.equal(rows.heroSource, LOCAL);
  assert.equal(mac.settings().heroFeed, "classic");
  // Nothing is sent back as a change of this device's own, and an unknown tile isn't lost.
  mac.look(3000);
  assert.equal(mac.book.items["key|home|tiles"].at, 2000);
  assert.deepEqual((mac.sent()["key|home|tiles"] as Json[])[2], {
    id: "z",
    kind: "clock",
    size: "full",
    face: "round",
  });
});

test("a row gets its place when its addon arrives after the tiles", () => {
  const mac = device({}, []);
  mac.look(1000);
  mac.take({
    "key|home|tiles": { at: 2000, v: [{ id: "x", kind: "row", size: "full", source: SHARED }] },
    "key|home|order": { at: 2000, v: { order: [SHARED, "tmdb-now-playing"], known: [SHARED] } },
  });
  assert.equal(mac.rows().tiles?.[0].source, SHARED);
  mac.held.addons = [KITSU];
  mac.look(3000);
  assert.equal(mac.rows().tiles?.[0].source, LOCAL);
  assert.deepEqual(mac.rows().order, [LOCAL, "tmdb-now-playing"]);
  assert.equal(mac.book.items["key|home|tiles"].at, 2000);
  assert.equal(mac.book.items["key|home|order"].at, 2000);
});

test("the normal Home switches the tiles off and keeps them", () => {
  const mac = device({ tiles: TILES, tilesOn: true });
  mac.look(1000);
  mac.take({ "key|home|tilesOn": { at: 2000, v: null } });
  assert.equal(mac.rows().tilesOn, false);
  assert.equal(mac.rows().tiles?.length, 4);
});

test("added rows travel one by one, and a broken one is left alone", () => {
  const mac = device({ customSources: [SOURCE] });
  mac.look(1000);
  assert.deepEqual(mac.sent()["key|home|source|mine"], SOURCE as unknown as Json);
  const two = { ...SOURCE, id: "two", title: "Two", note: "kept" };
  mac.take({
    "key|home|source|two": { at: 2000, v: two as unknown as Json },
    "key|home|source|bad": { at: 2000, v: { id: "bad", title: "Bad", folders: [] } },
  });
  assert.deepEqual(
    mac.rows().customSources.map((row) => row.id),
    ["mine", "two"],
  );
  assert.equal((mac.rows().customSources[1] as unknown as { note: string }).note, "kept");
  mac.take({ "key|home|source|mine": { at: 3000, v: null } });
  mac.look(4000);
  assert.deepEqual(
    mac.rows().customSources.map((row) => row.id),
    ["two"],
  );
  // What this app can't read isn't reported as taken off.
  assert.notEqual(mac.book.items["key|home|source|bad"].v, null);
});

test("an older web app's settings leave the tiles and the added rows be", () => {
  const mac = device({ tiles: TILES, tilesOn: true, customSources: [SOURCE] });
  const { customSources: _a, ...older } = DEFAULT.homeRows;
  mac.web.write({ "set|web|homeRows": { ...older, hidden: ["cw"] } as unknown as Json });
  assert.deepEqual(mac.rows().hidden, ["cw"]);
  assert.equal(mac.rows().tiles?.length, 4);
  assert.equal(mac.rows().tilesOn, true);
  assert.equal(mac.rows().customSources.length, 1);
});

test("nothing leaves while another provider's profile is open", () => {
  const mac = device({ tiles: TILES, heroSource: LOCAL }, null);
  mac.look(1000);
  assert.equal(mac.sent()["key|home|tiles"], undefined);
  assert.equal(mac.sent()["key|home|banner"], undefined);
});

test("a tile with an address in it stays here", () => {
  const mac = device({
    tiles: [...TILES, { id: "e", kind: "row", size: "full", source: "https://x.example/secret" }],
  });
  mac.look(1000);
  assert.equal((mac.sent()["key|home|tiles"] as Json[]).length, 4);
});

test("the banner switch is the row switch every app already reads", () => {
  const mac = device({ hidden: ["hero"] });
  mac.look(1000);
  assert.equal(mac.sent()["key|home|hidden|hero"], true);
  mac.take({ "key|home|hidden|hero": { at: 2000, v: null } });
  assert.deepEqual(mac.rows().hidden, []);
});

test("own lists as rows travel in `shown`, and one that isn't here is kept", () => {
  const mac = device({ listRows: ["mine"], shown: ["tmdb-airing-today"] });
  mac.look(1000);
  assert.equal(mac.sent()["key|home|shown|list-mine"], true);
  assert.equal(mac.sent()["key|home|shown|tmdb-airing-today"], true);
  mac.take({ "key|home|shown|list-phone": { at: 2000, v: true } });
  assert.deepEqual(mac.rows().listRows, ["mine", "phone"]);
  assert.deepEqual(mac.rows().shown, ["tmdb-airing-today"]);
  mac.take({ "key|home|shown|list-mine": { at: 3000, v: null } });
  assert.deepEqual(mac.rows().listRows, ["phone"]);
});
