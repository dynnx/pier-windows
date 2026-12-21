import assert from "node:assert/strict";
import test from "node:test";
import type { InstalledAddon } from "../src/lib/addon-store";
import {
  addonRow,
  HOME_ORDER,
  homeLine,
  shareHome,
  takeItems,
  type HomeCarry,
} from "../src/lib/cloud/home-layout";
import { settingsLine } from "../src/lib/cloud/settings-lines";
import { DEFAULT } from "../src/lib/settings/defaults";
import type { Settings } from "../src/lib/settings/types";
import { canonical, emptyBook, look, merge, type Json } from "../src/lib/tv-link/sync";

// PHONE_SENDS and WEB_SENDS are also checked by CloudSelfTest.swift (`home()`): the first is what
// the iPhone makes of its Home, the second what the web answers. Change one only with the other.
const PHONE_SENDS =
  '{"key|home|hidden|tmdb-top-rated-tv":true,"key|home|name|addon:org.example.kitsu:anime:kitsu-anime-trending":"Kitsu now","key|home|name|tmdb-trending-movies":"Hot movies","key|home|order":{"known":["addon:org.example.kitsu:anime:kitsu-anime-trending","cm-drama-tv","svc-netflix-tvmovie","tmdb-anime-crunchyroll","tmdb-top-rated-tv","tmdb-trending-movies","top10"],"order":["top10","addon:org.example.kitsu:anime:kitsu-anime-trending","svc-netflix-tvmovie","tmdb-trending-movies","cm-drama-tv"]},"key|home|top|tmdb-anime-crunchyroll":true,"key|home|top|top10":false}';
const WEB_SENDS =
  '{"key|home|hidden|cm-horror":true,"key|home|hidden|tmdb-top-rated-tv":true,"key|home|name|addon:org.example.kitsu:anime:kitsu-anime-trending":"Kitsu now","key|home|name|tmdb-trending-movies":"Hot movies","key|home|order":{"known":["addon:org.example.kitsu:anime:kitsu-anime-trending","anime-airing","cm-drama-tv","svc-netflix-tvmovie","tmdb-anime-crunchyroll","tmdb-now-playing","tmdb-top-rated-tv","tmdb-trending-movies","top10"],"order":["tmdb-now-playing","anime-airing","top10","addon:org.example.kitsu:anime:kitsu-anime-trending","svc-netflix-tvmovie","tmdb-trending-movies","cm-drama-tv"]},"key|home|shown|tmdb-airing-today":true,"key|home|top|tmdb-anime-crunchyroll":true,"key|home|top|top10":false}';

/** Harbor's own rows, switched off on one device. The same text is in CloudSelfTest.swift. */
const OWN_HIDDEN =
  '{"key|home|hidden|coming-up":true,"key|home|hidden|home-manga":true,"key|home|hidden|new-episodes":true}';

const KITSU: InstalledAddon = {
  id: "org.example.kitsu",
  transportUrl: "https://anime-kitsu.strem.fun/manifest.json",
  installedAt: 1,
  manifest: {
    id: "org.example.kitsu",
    name: "Kitsu",
    version: "1.0.0",
    catalogs: [{ type: "anime", id: "kitsu-anime-trending", name: "Trending" }],
  } as unknown as InstalledAddon["manifest"],
};

// tvApp: the Google TV app's line, which carries the banner, added rows and tiles itself.
function webDevice(rows: Partial<Settings["homeRows"]> = {}, addons = [KITSU], tvApp = false) {
  let settings: Settings = { ...DEFAULT, homeRows: { ...DEFAULT.homeRows, ...rows } };
  let carry: HomeCarry = { known: [], plain: [] };
  let updates = 0;
  const line = homeLine({
    settings: () => settings,
    update: (patch) => {
      updates += 1;
      settings = { ...settings, ...patch };
    },
    addons: () => addons,
    carry: () => carry,
    saveCarry: (next) => (carry = next),
  }, { tvApp });
  return {
    line,
    rows: () => settings.homeRows,
    settings: () => settings,
    change: (patch: Partial<Settings>) => (settings = { ...settings, ...patch }),
    set: (patch: Partial<Settings["homeRows"]>) =>
      (settings = { ...settings, homeRows: { ...settings.homeRows, ...patch } }),
    read: () => canonical(line.read()!),
    write: (text: string) => line.write(JSON.parse(text) as Record<string, Json>),
    updates: () => updates,
  };
}

test("an addon's row is named by what it is, with ':' and '%' escaped", () => {
  assert.equal(addonRow("a:b%c", "movie", "top"), "addon:a%3Ab%25c:movie:top");
});

test("a fresh web Home sends nothing until it is arranged", () => {
  assert.equal(webDevice().read(), "{}");
});

test("the iPhone's Home arrives on the web, and the web's own rows keep their place", () => {
  const web = webDevice({
    order: ["tmdb-now-playing", "anime-airing"],
    hidden: ["cm-horror"],
    shown: ["tmdb-airing-today"],
  });
  web.write(PHONE_SENDS);
  const rows = web.rows();
  assert.deepEqual(rows.order, [
    "tmdb-now-playing",
    "anime-airing",
    "top10",
    "org.example.kitsu-anime-kitsu-anime-trending",
    "svc-netflix-tvmovie",
    "tmdb-trending-movies",
    "cm-drama-tv",
  ]);
  assert.deepEqual(rows.hidden, ["cm-horror", "tmdb-top-rated-tv"]);
  assert.deepEqual(rows.renamed, {
    "org.example.kitsu-anime-kitsu-anime-trending": "Kitsu now",
    "tmdb-trending-movies": "Hot movies",
  });
  assert.deepEqual(rows.numerals, ["tmdb-anime-crunchyroll"]);
  assert.deepEqual(rows.shown, ["tmdb-airing-today"]);
  // What it answers carries both, and the iPhone reads it back unchanged (CloudSelfTest.swift).
  assert.equal(web.read(), WEB_SENDS);
  // Its own answer changes nothing more.
  const before = web.updates();
  web.write(WEB_SENDS);
  assert.equal(web.updates(), before);
  assert.equal(web.read(), WEB_SENDS);
});

/** Two devices with their own books, swapping what they hold the way a sync round does. */
function pair(a: ReturnType<typeof webDevice>, b: ReturnType<typeof webDevice>) {
  const books = [emptyBook(), emptyBook()];
  return (now: number, late = now) => {
    look(books[0], [a.line], now);
    look(books[1], [b.line], late);
    merge(books[0], [a.line], books[1].items, late);
    merge(books[1], [b.line], books[0].items, late);
  };
}

test("two devices that change different rows at once both keep their change", () => {
  const a = webDevice({ renamed: { "cm-action": "Big Fights" }, hidden: ["cm-horror"] });
  const b = webDevice();
  const round = pair(a, b);
  round(1000);
  round(2000);
  assert.deepEqual(b.rows().renamed, { "cm-action": "Big Fights" });
  assert.deepEqual(b.rows().hidden, ["cm-horror"]);
  // A clears the name; B, which hasn't heard yet, shows the hidden row again a little later.
  a.set({ renamed: {} });
  b.set({ hidden: [] });
  round(3000, 33_000);
  round(4000);
  for (const device of [a, b]) {
    assert.deepEqual(device.rows().renamed, {});
    assert.deepEqual(device.rows().hidden, []);
  }
  assert.equal(a.read(), b.read());
});

test("two web devices follow each other's edits, and a row of only one keeps its place", () => {
  const a = webDevice({ order: ["tmdb-now-playing"], hidden: ["cm-horror"] });
  const b = webDevice();
  const round = pair(a, b);
  round(1000);
  round(2000);
  assert.deepEqual(b.rows().hidden, ["cm-horror"]);
  // A adds a row while B, a moment later and before hearing of it, adds another.
  a.set({ order: ["tmdb-now-playing", "anime-airing"] });
  b.set({ order: ["tmdb-now-playing", "anime-new"] });
  round(3000, 3500);
  // B's order is the newer, but B never heard of A's row, so it keeps its place on A.
  assert.deepEqual(a.rows().order, ["tmdb-now-playing", "anime-airing", "anime-new"]);
  a.set({ hidden: [] });
  round(4000);
  assert.deepEqual(b.rows().hidden, []);
  a.set({ order: ["anime-airing", "tmdb-now-playing", "anime-new"] });
  round(5000);
  assert.deepEqual(b.rows().order, ["anime-airing", "tmdb-now-playing", "anime-new"]);
  assert.equal(b.read(), a.read());
});

test("hiding one of Pier's own rows reaches the other devices, and so does showing it again", () => {
  const a = webDevice();
  const b = webDevice();
  const round = pair(a, b);
  round(1000);
  a.set({ hidden: ["home-manga", "new-episodes", "coming-up"] });
  assert.equal(a.read(), OWN_HIDDEN);
  round(2000);
  assert.equal(b.read(), OWN_HIDDEN);
  // The other side's own answer changes nothing, so it settles.
  const before = b.updates();
  round(3000);
  assert.equal(b.updates(), before);
  b.set({ hidden: ["new-episodes"] });
  round(4000);
  assert.deepEqual(a.rows().hidden, ["new-episodes"]);
  assert.equal(a.read(), b.read());
});

test("an addon this device lacks keeps its shared name, and its absence takes nothing away", () => {
  const web = webDevice({}, []);
  web.write(PHONE_SENDS);
  const kitsu = "addon:org.example.kitsu:anime:kitsu-anime-trending";
  assert.ok(web.rows().order.includes(kitsu));
  assert.equal(web.line.away?.(`key|home|hidden|${kitsu}`), true);
  assert.equal(web.line.away?.("key|home|hidden|top10"), false);
});

test("nothing that looks like an address leaves", () => {
  const shared = shareHome(
    {
      order: ["https://x.example/key/manifest.json|movie/top", "top10"],
      hidden: ["addon-https://x.example/manifest.json|movie/top"],
      names: { "addon-https://x.example/manifest.json|movie/top": "Mine" },
      ranked: [],
      plain: [],
      shown: [],
    },
    (id) => id,
  );
  assert.doesNotMatch(JSON.stringify(shared), /:\/\//);
  assert.deepEqual(shared.order, ["top10"]);
});

test("the order keeps rows the sender never heard of, after the ones they followed", () => {
  const held = {
    order: ["x", "a", "mine", "gone", "b"],
    hidden: ["gone"],
    names: {},
    ranked: [],
    plain: [],
    shown: [],
  };
  const next = takeItems(
    {
      [HOME_ORDER]: { order: ["b", "a"], known: ["a", "b", "gone"] },
      "key|home|hidden|gone": null,
    },
    held,
    [],
  );
  assert.deepEqual(next.home.order, ["x", "b", "a", "mine"]);
  assert.deepEqual(next.home.hidden, []);
  assert.deepEqual(next.known, ["a", "b", "mine", "x", "gone"].sort());
});

const KITSU_ROW = "org.example.kitsu-anime-kitsu-anime-trending";
const KITSU_SHARED = "addon:org.example.kitsu:anime:kitsu-anime-trending";

test("the banner, an added row and the tiles travel under the shared names", () => {
  const source = {
    id: "s1",
    title: "Space",
    folders: [
      {
        id: "f",
        title: "Space",
        coverImageUrl: null,
        focusGifUrl: null,
        tileShape: "POSTER" as const,
        sources: [{ title: "Space", provider: "tmdb", mediaType: "MOVIE" }],
      },
    ],
    later: "a field from a newer app",
  };
  const a = webDevice({
    heroSource: KITSU_ROW,
    customSources: [source],
    tiles: [
      { id: "t1", kind: "banner", size: "full", source: "picks" },
      { id: "t2", kind: "row", size: "half", source: KITSU_ROW, look: "wide" },
      { id: "t3", kind: "page", size: "third", source: "manga" },
    ],
    tilesOn: true,
  }, [KITSU], true);
  a.change({ heroFeed: "simkl" });
  const sent = JSON.parse(a.read()) as Record<string, Json>;
  assert.equal(sent["key|home|banner"], KITSU_SHARED);
  assert.equal(sent["key|home|feed"], "simkl");
  assert.equal((sent["key|home|tiles"] as { source: string }[])[1].source, KITSU_SHARED);
  assert.equal(sent["key|home|tilesOn"], true);

  const b = webDevice({}, [KITSU], true);
  const round = pair(a, b);
  round(1000);
  round(2000);
  assert.equal(b.rows().heroSource, KITSU_ROW);
  assert.equal(b.settings().heroFeed, "simkl");
  assert.deepEqual(b.rows().customSources, [source]);
  assert.deepEqual(b.rows().tiles, a.rows().tiles);
  assert.equal(b.rows().tilesOn, true);

  // Back to the normal Home keeps the tiles, and a removed row is gone on both.
  b.set({ tilesOn: false, customSources: [], heroSource: null });
  b.change({ heroFeed: "trending" });
  round(3000);
  round(4000);
  assert.equal(a.rows().tilesOn, false);
  assert.equal(a.rows().tiles?.length, 3);
  assert.deepEqual(a.rows().customSources, []);
  assert.equal(a.rows().heroSource, null);
  assert.equal(a.settings().heroFeed, "trending");
  const before = a.updates();
  round(5000);
  assert.equal(a.updates(), before);
});

test("a tile whose addon is missing here is kept and goes out again unchanged", () => {
  const b = webDevice({}, [], true);
  const tiles = [{ id: "t1", kind: "row", size: "full", source: KITSU_SHARED }];
  b.write(JSON.stringify({ "key|home|tiles": tiles, "key|home|tilesOn": true }));
  assert.deepEqual(b.rows().tiles, tiles);
  assert.deepEqual((JSON.parse(b.read()) as Record<string, Json>)["key|home|tiles"], tiles);
});

test("what came while this app had no place for it is placed afterwards", () => {
  const b = webDevice({}, [KITSU], true);
  const book = emptyBook();
  look(book, [b.line], 1000);
  book.items["key|home|feed"] = { at: 900, v: "trakt" };
  look(book, [b.line], 2000);
  assert.equal(b.settings().heroFeed, "trakt");
});

test("the shared settings leave the tiles alone, also when an older app sends its own", () => {
  const tiles = [{ id: "t1", kind: "continue" as const, size: "full" as const }];
  let settings: Settings = {
    ...DEFAULT,
    homeRows: { ...DEFAULT.homeRows, hidden: ["cw"], tiles, tilesOn: true },
  };
  const line = settingsLine(
    () => settings,
    (patch) => (settings = { ...settings, ...patch }),
  );
  const sent = line.read()!["set|web|homeRows"] as Record<string, Json>;
  assert.equal("tiles" in sent || "tilesOn" in sent, false);
  line.write({ "set|web|homeRows": { ...sent, hidden: [], tiles: [], tilesOn: false } });
  assert.deepEqual(settings.homeRows.hidden, []);
  assert.deepEqual(settings.homeRows.tiles, tiles);
  assert.equal(settings.homeRows.tilesOn, true);
});

test("somebody's own lists on Home travel as rows that are switched on", () => {
  const a = webDevice({}, [KITSU], true);
  const b = webDevice({}, [KITSU], true);
  const round = pair(a, b);
  a.set({ listRows: ["l2", "l1"] });
  assert.equal(
    a.read(),
    canonical({ "key|home|shown|list-l1": true, "key|home|shown|list-l2": true }),
  );
  round(1000);
  assert.deepEqual([...b.rows().listRows!].sort(), ["l1", "l2"]);
  assert.deepEqual(b.rows().shown ?? [], []);
  b.set({ listRows: ["l1"] });
  round(2000);
  assert.deepEqual(a.rows().listRows, ["l1"]);
});
