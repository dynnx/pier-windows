import assert from "node:assert/strict";
import test from "node:test";
import {
  activeLayout,
  activePreset,
  DEFAULT_THEME,
  drawnPreset,
  getThemeById,
  menuPositionOf,
  withMenuPosition,
} from "../src/lib/theme.ts";
import { parseStoredSettings, sanitizeTheme } from "../src/lib/settings/load.ts";
import { pinGoogleTv } from "./helpers/google-tv-platform.ts";

test("the default theme is Studio, and its rail still counts as a left menu", () => {
  assert.equal(activeLayout(DEFAULT_THEME), "studio");
  assert.equal(menuPositionOf("studio"), "left");
});

test("Top swaps a left menu for the top dock, Left swaps a top menu for the sidebar", () => {
  assert.equal(withMenuPosition("sidebar", "top"), "topdock");
  assert.equal(withMenuPosition("dracula", "top"), "topdock");
  assert.equal(withMenuPosition("minui", "top"), "topdock");
  assert.equal(withMenuPosition("royal", "top"), "royal");
  assert.equal(withMenuPosition("topdock", "left"), "sidebar");
  assert.equal(withMenuPosition("midnight", "left"), "sidebar");
  assert.equal(withMenuPosition("nord", "left"), "nord");
  assert.equal(withMenuPosition("topdock", undefined), "topdock");
  assert.equal(activeLayout({ ...DEFAULT_THEME, menuPosition: "top" }), "studio");
  assert.equal(
    activeLayout({ ...DEFAULT_THEME, menuPosition: "top", topBarStyle: "full" }),
    "topdock",
  );
});

test("the saved menu choice survives loading, and junk is dropped", () => {
  assert.equal(sanitizeTheme({ ...DEFAULT_THEME, menuPosition: "top" }).menuPosition, "top");
  assert.equal(
    sanitizeTheme({ ...DEFAULT_THEME, menuPosition: "side" as never }).menuPosition,
    undefined,
  );
});

test("Studio keeps its rail with Left and gives way to the top dock with Top", () => {
  assert.equal(withMenuPosition("studio", "left"), "studio");
  assert.equal(withMenuPosition("studio", "top"), "topdock");
  assert.equal(withMenuPosition("studio", undefined), "studio");
});

test("profiles on the old default move to Studio once, and a later Pier classic choice stays", () => {
  const moved = parseStoredSettings(
    JSON.stringify({
      theme: { ...DEFAULT_THEME, preset: "cool-grey", fontPair: "sentient-switzer" },
    }),
  ).settings.theme;
  assert.equal(moved.preset, "studio");
  assert.equal(moved.fontPair, DEFAULT_THEME.fontPair);
  const kept = parseStoredSettings(
    JSON.stringify({ _studioDefaultV1: true, theme: { ...DEFAULT_THEME, preset: "cool-grey" } }),
  ).settings.theme;
  assert.equal(kept.preset, "cool-grey");
  const other = parseStoredSettings(
    JSON.stringify({ theme: { ...DEFAULT_THEME, preset: "nord", menuPosition: "top" } }),
  ).settings.theme;
  assert.equal(other.preset, "nord");
  assert.equal(other.menuPosition, "top");
});

const BUILT_IN = ["nord", "stremio", "crunch", "tokyo-night", "dracula", "forest", "noir"];
const CODED = ["midnight", "elegantfin", "kawaii", "aurora", "minui", "minui-dark", "velvet"];

test("every built-in theme recolours Studio instead of bringing its old layout back", () => {
  for (const preset of [...BUILT_IN, ...CODED, "studio"]) {
    const theme = { ...DEFAULT_THEME, preset: preset as never };
    const own = getThemeById(preset);
    assert.ok(own, preset);
    assert.equal(activeLayout(theme), "studio", preset);
    const drawn = activePreset(theme);
    assert.deepEqual(drawn?.tokens, own.tokens, preset);
    assert.notEqual(drawn?.background?.image, "none", preset);
    assert.equal(drawn?.css ?? drawn?.html ?? drawn?.js, undefined, preset);
  }
  assert.equal(activeLayout({ ...DEFAULT_THEME, preset: "custom" }), "studio");
});

test("Pier classic keeps the old design, and the switch gives every theme its own back", () => {
  assert.equal(activeLayout({ ...DEFAULT_THEME, preset: "cool-grey" }), "sidebar");
  for (const preset of [...BUILT_IN, ...CODED]) {
    const theme = { ...DEFAULT_THEME, preset: preset as never, ownLayouts: true };
    assert.equal(activeLayout(theme), getThemeById(preset)?.layout ?? "sidebar", preset);
    assert.equal(activePreset(theme), getThemeById(preset), preset);
  }
  assert.equal(sanitizeTheme({ ...DEFAULT_THEME, ownLayouts: true }).ownLayouts, true);
  assert.equal("ownLayouts" in sanitizeTheme({ ...DEFAULT_THEME }), false);
});

test("a theme the owner made keeps the layout or code it was built around", () => {
  const own = { ...getThemeById("nord")!, id: "user:a" as never };
  assert.equal(drawnPreset({ ...own, layout: "sidebar" }, undefined).layout, "studio");
  for (const kept of [
    { ...own, layout: "topdock" as const },
    { ...own, layout: "sidebar" as const, css: "main{}" },
    { ...own, layout: "sidebar" as const, ownLayout: true },
  ])
    assert.equal(drawnPreset(kept, undefined), kept);
});

test("live TV stays in Continue Watching until it is switched off", () => {
  assert.equal(parseStoredSettings("{}").settings.cwLiveTv, true);
  assert.equal(parseStoredSettings('{"cwLiveTv":false}').settings.cwLiveTv, false);
});

// Last in the file: from here on this file runs as the Google TV app, which has no Studio layout.
test("the default theme keeps the left sidebar", () => {
  pinGoogleTv();
  assert.equal(activeLayout(DEFAULT_THEME), "sidebar");
  assert.equal(menuPositionOf(activeLayout(DEFAULT_THEME)), "left");
  assert.equal(activeLayout({ ...DEFAULT_THEME, menuPosition: "top" }), "topdock");
});
