import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import "./_localstorage-stub.ts";
import type { InstalledAddon } from "../src/lib/addon-store";
import type { SourceRow } from "../src/lib/custom-sources";
import type { HomeTile } from "../src/lib/home-tiles";
import type { Settings } from "../src/lib/settings/types";
import type { Json, SyncLine } from "../src/lib/tv-link/sync";

// The contract: every cloud-sync key in the shared spec (fixtures/sync-keys.md, a copy of
// lucio/parity/shared/KEYS.md) is written by the merged web code and read back, on each platform.
// The lines are put together as src/views/big-picture/phone/use-link-sync.ts does it:
// Google TV `[homeLine]`, Mac/Windows `homeLines`, plus `settingsLine` everywhere.

// ---- the spec ----------------------------------------------------------------------------------

const SPEC = readFileSync(new URL("./fixtures/sync-keys.md", import.meta.url), "utf8");

/** The first column of every markdown table, `\|` unescaped. */
function tableKeys(markdown: string): string[] {
  const keys: string[] = [];
  for (const line of markdown.split("\n")) {
    if (!line.startsWith("|") || /^\|\s*-/.test(line)) continue;
    const first = line.slice(1).split(/(?<!\\)\|/)[0].trim();
    const key = first.replace(/^`|`$/g, "").replace(/\\\|/g, "|");
    if (key && key !== "key" && key !== "setting") keys.push(key);
  }
  return keys;
}

const TABLE_KEYS = tableKeys(SPEC);

test("the spec copy names the keys this test checks", () => {
  for (const key of [
    "key|home|hidden|hero",
    "key|home|banner",
    "key|home|feed",
    "key|home|source|<id>",
    "key|home|tiles",
    "key|home|tilesOn",
    "streams.torrentEngine",
    "streams.torrentCacheMB",
    "streams.torrentNoticeShown",
    "streams.torrentWifiOnly",
  ])
    assert.ok(TABLE_KEYS.includes(key), `${key} in a table`);
  assert.ok(TABLE_KEYS.some((key) => key.includes("neverWithoutDebrid")));
  for (const prose of [
    "key|home|shown|list-<list id>",
    "set|web|sportsScoreAlerts",
    "set|web|homeRows",
    "`christmasBanner`",
    "`navCustomization`",
  ])
    assert.ok(SPEC.includes(prose), `${prose} in the text`);
});

// ---- one module graph per platform -------------------------------------------------------------

// Platform answers are cached per module (and settings-lines picks its names on import), so each
// platform gets its own copy of everything under src/, told apart by `?pt=<platform>`.
const SRC = new URL("../src/", import.meta.url).href;
const HOOKS = `
const SRC = ${JSON.stringify(SRC)};
export async function resolve(specifier, context, next) {
  const result = await next(specifier, context);
  const tag = context.parentURL?.startsWith("file:") ? new URL(context.parentURL).searchParams.get("pt") : null;
  if (tag && result.url.startsWith(SRC) && !result.url.includes("?") && /\\.(?:tsx?|m?js)$/.test(result.url))
    return { ...result, url: result.url + "?pt=" + tag };
  return result;
}
export async function load(url, context, next) {
  if (!url.startsWith(SRC) || !url.includes("?pt=")) return next(url, context);
  const plain = new URL(url);
  plain.search = "";
  return { ...(await next(plain.href, context)), shortCircuit: true };
}`;
register(`data:text/javascript,${encodeURIComponent(HOOKS)}`);

type Platform = "mac" | "windows" | "googletv";
const USER_AGENTS: Record<Platform, string> = {
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
  windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
  googletv: "Mozilla/5.0 (Linux; Android 12; onn. 4K Streaming Box; wv) AppleWebKit/537.36 Google TV",
};
const OS: Record<Platform, string> = { mac: "macos", windows: "windows", googletv: "android" };

type HomeHost = import("../src/lib/cloud/home-layout").HomeHost;
type Graph = {
  platform: Platform;
  tv: boolean;
  mac: boolean;
  windows: boolean;
  DEFAULT: Settings;
  SHARED: readonly (keyof Settings)[];
  lines: (host: HomeHost, settings: () => Settings, update: (p: Partial<Settings>) => void) => SyncLine[];
  ownerOf: (lines: readonly SyncLine[], key: string) => SyncLine | undefined;
};

async function loadGraph(platform: Platform): Promise<Graph> {
  const g = globalThis as Record<string, unknown>;
  g.window = globalThis;
  g.__TAURI_INTERNALS__ = {
    invoke: async () => {
      throw new Error("no native side in tests");
    },
    transformCallback: () => 0,
  };
  g.__TAURI_OS_PLUGIN_INTERNALS__ = { platform: OS[platform] };
  Object.defineProperty(navigator, "userAgent", {
    value: USER_AGENTS[platform],
    configurable: true,
  });
  const q = `?pt=${platform}`;
  const where = (path: string): string => new URL(`../src/${path}${q}`, import.meta.url).href;
  const os = await import(where("lib/platform.ts"));
  const { DEFAULT } = await import(where("lib/settings/defaults.ts"));
  const { settingsLine, SHARED_SETTINGS } = await import(where("lib/cloud/settings-lines.ts"));
  const { homeLine } = await import(where("lib/cloud/home-layout.ts"));
  const { homeLines } = await import(where("lib/cloud/home-extra.ts"));
  const { ownerOf } = await import(where("lib/tv-link/sync.ts"));
  // Fix every cached answer now, while this platform's globals are in place.
  const tv: boolean = os.isAndroidTv();
  return {
    platform,
    tv,
    mac: os.isMacDesktop(),
    windows: os.isWindowsDesktop(),
    DEFAULT,
    SHARED: SHARED_SETTINGS,
    lines: (host, settings, update) => [
      ...(tv ? [homeLine(host)] : homeLines(host)),
      settingsLine(settings, update),
    ],
    ownerOf,
  };
}

const GRAPHS: Graph[] = [];
for (const platform of ["mac", "windows", "googletv"] as const)
  GRAPHS.push(await loadGraph(platform));

test("each platform copy answers as that platform", () => {
  const [mac, windows, tv] = GRAPHS;
  assert.deepEqual([mac.mac, mac.windows, mac.tv], [true, false, false]);
  assert.deepEqual([windows.mac, windows.windows, windows.tv], [false, true, false]);
  assert.deepEqual([tv.mac, tv.windows, tv.tv], [false, false, true]);
});

// ---- the data ----------------------------------------------------------------------------------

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
/** The web's own key for Kitsu's row, and the name every app knows it by. */
const KITSU_OWN = "org.example.kitsu-anime-kitsu-anime-trending";
const KITSU_SHARED = "addon:org.example.kitsu:anime:kitsu-anime-trending";

const SOURCE: SourceRow = {
  id: "src1",
  title: "Weekend picks",
  folders: [
    {
      id: "f1",
      title: "Kitsu",
      coverImageUrl: null,
      focusGifUrl: null,
      tileShape: "POSTER",
      catalogSources: [{ addonId: "org.example.kitsu", type: "anime", catalogId: "kitsu-anime-trending" }],
    } as SourceRow["folders"][number],
  ],
};

const tilesNamed = (row: string): HomeTile[] => [
  { id: "t1", kind: "banner", size: "full", source: "picks" },
  { id: "t2", kind: "row", size: "half", source: row },
  { id: "t3", kind: "page", size: "third", source: "anime" },
];
/** "unknown fields and unknown tiles kept" */
const NEWER_TILES = [
  { id: "t4", kind: "row", size: "full", source: "source-src1", glow: true },
  { id: "t5", kind: "clock", size: "third" },
] as unknown as HomeTile[];

const NAV = { order: ["anime", "more-audiobooks"], hidden: ["manga"], renamed: {} };

/** A device with every spec'd value set, in its own names. */
function fullSettings(DEFAULT: Settings): Settings {
  return {
    ...DEFAULT,
    homeRows: {
      ...DEFAULT.homeRows,
      hidden: ["hero"],
      heroSource: KITSU_OWN,
      customSources: [SOURCE],
      tiles: tilesNamed(KITSU_OWN),
      tilesOn: true,
      listRows: ["fav"],
    },
    heroFeed: "trakt",
    sportsScoreAlerts: false,
    cwLiveTv: false,
    festiveSnow: true,
    festiveCountdown: true,
    festivePalette: true,
    christmasBanner: "small",
    navCustomization: NAV,
    // Kept on the device, never synced.
    neverWithoutDebrid: true,
    torrentsDisabled: true,
    torrentFullDownload: true,
    deferTorrentEngine: true,
    directTorrentStream: !DEFAULT.directTorrentStream,
    p2pAutoConsent: true,
  } as Settings;
}

/** The same, as the spec has them travel (what an iPhone or Apple TV sends). */
const SPEC_ITEMS: Record<string, Json> = {
  "key|home|hidden|hero": true,
  "key|home|banner": KITSU_SHARED,
  "key|home|feed": "trakt",
  "key|home|source|src1": SOURCE as unknown as Json,
  "key|home|tiles": tilesNamed(KITSU_SHARED) as unknown as Json,
  "key|home|tilesOn": true,
  "key|home|shown|list-fav": true,
  "set|web|sportsScoreAlerts": false,
  "set|web|cwLiveTv": false,
  "set|web|festiveSnow": true,
  "set|web|festiveCountdown": true,
  "set|web|festivePalette": true,
  "set|web|christmasBanner": "small",
  "set|web|navCustomization": NAV as unknown as Json,
};

/** Device settings that must never leave: the spec's names and the web's. */
const DEVICE_ONLY = /neverWithoutDebrid|torrent|p2pAutoConsent/i;

// ---- known drift (todo, not failure) -----------------------------------------------------------

function drift(g: Graph, key: string): string | undefined {
  if (key === "set|web|christmasBanner")
    return "parity round: christmasBanner is one of the spec's Christmas switches but is in no platform's SHARED_SETTINGS";
  return undefined;
}

const NEWER_TILE_DRIFT: Partial<Record<Platform, string>> = {
  googletv:
    "parity round: Google TV's homeLine reads tiles through readTiles, which drops unknown fields and tiles the spec says are kept",
};

// ---- a device ----------------------------------------------------------------------------------

function device(g: Graph, start: Settings) {
  let settings = start;
  let carry = { known: [] as string[], plain: [] as string[] };
  const update = (patch: Partial<Settings>): void => {
    settings = { ...settings, ...patch };
  };
  const host: HomeHost = {
    settings: () => settings,
    update,
    addons: () => [KITSU],
    carry: () => carry,
    saveCarry: (next) => (carry = next),
  };
  const lines = g.lines(host, () => settings, update);
  return {
    settings: () => settings,
    /** Outward: every line's keys. */
    read(): Record<string, Json> {
      const out: Record<string, Json> = {};
      for (const line of lines) Object.assign(out, line.read() ?? {});
      return out;
    },
    /** Inward: each key to the line that owns it, as the sync does. */
    write(items: Record<string, Json>): void {
      const byLine = new Map<SyncLine, Record<string, Json>>();
      for (const [key, value] of Object.entries(items)) {
        const line = g.ownerOf(lines, key);
        if (!line) continue;
        byLine.set(line, { ...byLine.get(line), [key]: value });
      }
      for (const [line, changes] of byLine) line.write(changes);
    },
  };
}

// ---- the tests ---------------------------------------------------------------------------------

for (const g of GRAPHS) {
  test(`${g.platform}: every spec'd key is written`, async (t) => {
    const sent = device(g, fullSettings(g.DEFAULT)).read();
    for (const [key, value] of Object.entries(SPEC_ITEMS))
      await t.test(key, { todo: drift(g, key) }, () => {
        assert.ok(key in sent, `${key} is written`);
        assert.deepEqual(sent[key], value);
      });
  });

  test(`${g.platform}: every spec'd key is read back`, async (t) => {
    const here = device(g, { ...g.DEFAULT });
    here.write(SPEC_ITEMS);
    const s = here.settings();
    const rows = s.homeRows;
    const check = (key: string, fn: () => void) => t.test(key, { todo: drift(g, key) }, fn);
    await check("key|home|hidden|hero", () => assert.ok(rows.hidden.includes("hero")));
    await check("key|home|banner", () => assert.equal(rows.heroSource, KITSU_OWN));
    await check("key|home|feed", () => assert.equal(s.heroFeed, "trakt"));
    await check("key|home|source|src1", () => assert.deepEqual(rows.customSources, [SOURCE]));
    await check("key|home|tiles", () => assert.deepEqual(rows.tiles, tilesNamed(KITSU_OWN)));
    await check("key|home|tilesOn", () => assert.equal(rows.tilesOn, true));
    await check("key|home|shown|list-fav", () => {
      assert.deepEqual(rows.listRows, ["fav"]);
      assert.ok(!(rows.shown ?? []).some((id) => id.startsWith("list-")));
    });
    await check("set|web|sportsScoreAlerts", () => assert.equal(s.sportsScoreAlerts, false));
    await check("set|web|cwLiveTv", () => assert.equal(s.cwLiveTv, false));
    await check("set|web|festiveSnow", () => assert.equal(s.festiveSnow, true));
    await check("set|web|festiveCountdown", () => assert.equal(s.festiveCountdown, true));
    await check("set|web|festivePalette", () => assert.equal(s.festivePalette, true));
    await check("set|web|christmasBanner", () => assert.equal(s.christmasBanner, "small"));
    await check("set|web|navCustomization", () => assert.deepEqual(s.navCustomization, NAV));
  });

  test(`${g.platform}: a removal (null) brings back the spec's start value`, () => {
    const here = device(g, fullSettings(g.DEFAULT));
    here.write(
      Object.fromEntries(
        ["key|home|banner", "key|home|feed", "key|home|source|src1", "key|home|tilesOn"].map((k) => [
          k,
          null,
        ]),
      ),
    );
    const s = here.settings();
    assert.equal(s.homeRows.heroSource, null);
    assert.equal(s.heroFeed, "trending");
    assert.deepEqual(s.homeRows.customSources, []);
    assert.equal(s.homeRows.tilesOn, false);
  });

  test(`${g.platform}: tiles the spec says are kept travel unchanged`, { todo: NEWER_TILE_DRIFT[g.platform] }, () => {
    const tiles = [...tilesNamed(KITSU_SHARED), ...NEWER_TILES] as unknown as Json;
    const here = device(g, { ...g.DEFAULT });
    here.write({ "key|home|tiles": tiles });
    assert.deepEqual(here.read()["key|home|tiles"], tiles);
  });

  test(`${g.platform}: tiles, tilesOn and added rows travel only under key|home|, never in set|web|homeRows`, () => {
    const sent = device(g, fullSettings(g.DEFAULT)).read();
    const homeRows = sent["set|web|homeRows"] as Record<string, Json> | undefined;
    for (const field of ["tiles", "tilesOn", "customSources"])
      assert.ok(!homeRows || !(field in homeRows), `${field} not in set|web|homeRows`);
    // An app from before tiles writes homeRows without them: the local ones stay.
    const here = device(g, fullSettings(g.DEFAULT));
    here.write({ "set|web|homeRows": { order: [], hidden: [], renamed: {}, numerals: [] } });
    const rows = here.settings().homeRows;
    assert.deepEqual(rows.tiles, tilesNamed(KITSU_OWN));
    assert.equal(rows.tilesOn, true);
    assert.deepEqual(rows.customSources, [SOURCE]);
  });

  test(`${g.platform}: neverWithoutDebrid and the torrent device settings are never synced`, () => {
    for (const name of g.SHARED) assert.doesNotMatch(String(name), DEVICE_ONLY);
    const sent = device(g, fullSettings(g.DEFAULT)).read();
    for (const key of Object.keys(sent)) assert.doesNotMatch(key, DEVICE_ONLY);
    for (const key of TABLE_KEYS.filter((k) => DEVICE_ONLY.test(k)))
      assert.ok(!(key in sent) && !(`set|web|${key}` in sent), `${key} stays on the device`);
    const here = device(g, { ...g.DEFAULT });
    here.write({
      "set|web|neverWithoutDebrid": true,
      "set|web|torrentsDisabled": true,
      "set|web|p2pAutoConsent": true,
    });
    const s = here.settings();
    assert.equal(s.neverWithoutDebrid, false);
    assert.equal(s.torrentsDisabled, false);
    assert.equal(s.p2pAutoConsent, false);
  });
}

// Keep the URL helper honest about where src/ is.
test("the module graphs load from this app's src/", () => {
  assert.ok(fileURLToPath(SRC).endsWith("/app/src/"));
});
