import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fitCount, splitTopBar } from "../src/chrome/studio/top-nav-model.ts";
import { NAV_ITEMS } from "../src/chrome/nav-items.tsx";
import { parseStoredSettings, sanitizeTheme } from "../src/lib/settings/load.ts";
import {
  activeLayout,
  DEFAULT_THEME,
  studioMenuPosition,
  studioTopStyle,
  topBarStyleOf,
  type ThemeSettings,
} from "../src/lib/theme.ts";

const BUILT_IN = NAV_ITEMS.map((item) => item.id);

type Entry = { item: { id: string }; section: string };
const entry = (id: string, section = "browse"): Entry => ({ item: { id }, section });
const ids = (entries: Entry[]) => entries.map((e) => e.item.id);

/** Runs `check` as the browser version (Pier Server) does. */
function onServer(check: () => void) {
  const had = globalThis.window;
  const server = { __HARBOR_SERVER__: { page: "p", version: "1", ffmpeg: false } };
  globalThis.window = Object.assign(Object.create(had ?? null), server) as never;
  try {
    check();
  } finally {
    globalThis.window = had;
  }
}

test("somebody who never chose gets the menu at the left", () => {
  const { theme } = parseStoredSettings("{}").settings;
  assert.equal(studioMenuPosition(theme), "left");
  assert.equal(activeLayout(theme), "studio");
  assert.equal(studioTopStyle(theme), null);
  assert.equal("menuPosition" in theme, false, "the default is not written down");
  assert.equal("topBarStyle" in theme, false);
});

test("a saved side stays", () => {
  const saved = (menuPosition: "left" | "top") =>
    parseStoredSettings(JSON.stringify({ theme: { ...DEFAULT_THEME, menuPosition } })).settings
      .theme;
  assert.equal(studioTopStyle(saved("left")), null);
  assert.equal(activeLayout(saved("left")), "studio");
  assert.equal(studioTopStyle(saved("top")), "icons");
});

test("Pier Server starts with the menu at the left", () => {
  onServer(() => {
    assert.equal(studioMenuPosition(DEFAULT_THEME), "left");
    assert.equal(activeLayout(DEFAULT_THEME), "studio");
    assert.equal(studioTopStyle(DEFAULT_THEME), null);
    assert.equal(studioTopStyle({ ...DEFAULT_THEME, topBarStyle: "full" }), null);
    assert.equal(studioTopStyle({ ...DEFAULT_THEME, menuPosition: "top" }), "icons");
  });
});

test("an unknown style is icons, and only known styles are kept", () => {
  for (const junk of [undefined, null, "", "wavy", 3])
    assert.equal(topBarStyleOf({ topBarStyle: junk }), "icons");
  const load = (topBarStyle: unknown) =>
    sanitizeTheme({ ...DEFAULT_THEME, topBarStyle } as ThemeSettings).topBarStyle;
  assert.equal(load("slide"), "slide");
  assert.equal(load("wavy"), undefined);
});

test("Full is the older top menu, and needs the top to be picked", () => {
  const full = { ...DEFAULT_THEME, menuPosition: "top" as const, topBarStyle: "full" as const };
  assert.equal(activeLayout({ ...DEFAULT_THEME, topBarStyle: "full" }), "studio");
  assert.equal(activeLayout(full), "topdock");
  assert.equal(studioTopStyle(full), null);
  assert.equal(activeLayout({ ...full, menuPosition: "left" }), "studio");
  const classic = { ...DEFAULT_THEME, preset: "cool-grey" as const };
  assert.equal(activeLayout(classic), "sidebar");
  assert.equal(activeLayout({ ...classic, menuPosition: "top" }), "topdock");
  assert.equal(studioTopStyle({ ...classic, menuPosition: "top" }), null);
  const aero = { ...DEFAULT_THEME, preset: "studio-aero" as const };
  assert.equal(studioTopStyle(aero), null, "Aero keeps its dock until a side is picked");
  assert.equal(studioTopStyle({ ...aero, menuPosition: "top" }), "icons");
});

test("every page is either on the bar or under More", () => {
  const all = NAV_ITEMS.map((item) => entry(item.id, "one"));
  const { rooms, more } = splitTopBar(all, BUILT_IN);
  assert.deepEqual(
    ids(rooms),
    ["home", "movies", "shows", "anime", "manga", "sports", "live", "library"].filter((id) =>
      BUILT_IN.includes(id as never),
    ),
  );
  assert.deepEqual([...ids(rooms), ...ids(more)].sort(), [...BUILT_IN].sort());
  assert.equal(ids(more).at(-1), "settings");
});

test("a hidden or locked page is in neither, and the others close up", () => {
  const { rooms, more } = splitTopBar(
    [entry("home"), entry("library"), entry("settings")],
    BUILT_IN,
  );
  assert.deepEqual(ids(rooms), ["home", "library"]);
  assert.deepEqual(ids(more), ["settings"]);
});

test("pages the owner moved keep their order", () => {
  const at = (id: string) => BUILT_IN.indexOf(id as never);
  const [first, second] = ["home", "movies"].sort((a, b) => at(a) - at(b));
  const { rooms } = splitTopBar([entry(second), entry(first), entry("library", "you")], BUILT_IN);
  assert.deepEqual(ids(rooms), [second, first, "library"]);
});

test("rooms that do not fit are counted from the end", () => {
  assert.equal(fitCount([46, 46, 46], 138), 3);
  assert.equal(fitCount([46, 46, 46], 137), 2);
  assert.equal(fitCount([46], 0), 0);
  assert.equal(fitCount([], 0), 0);
});

test("the style never leaves this device", () => {
  const shared = readFileSync(
    new URL("../src/lib/cloud/settings-lines.ts", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(shared, /topBarStyle|menuPosition/);
});

test("the classic menu is the first choice, and either can be picked", async () => {
  const { studioMenuStyle } = await import("../src/chrome/studio/rail-open.tsx");
  assert.equal(studioMenuStyle(null), "classic");
  onServer(() => assert.equal(studioMenuStyle(null), "classic"));
  assert.equal(studioMenuStyle("floating"), "floating");
  assert.equal(studioMenuStyle("classic"), "classic");
});
