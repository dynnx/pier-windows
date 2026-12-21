import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BP_BAR_TOKENS } from "../src/views/big-picture/bp-bar-css.ts";
import { BP_SIDE_RAIL_TOKENS } from "../src/views/big-picture/bp-menu-side.ts";
import { BP_STUDIO_TOKENS } from "../src/views/big-picture/studio/bp-studio-tokens.ts";

// Google TV, Harbor classic look: a scrolled page keeps its title as one line, the way Studio does.
const rule = (css: string, selector: string): string => {
  const at = css.indexOf(selector);
  assert.ok(at >= 0, `missing ${selector}`);
  return css.slice(at, css.indexOf("}", at));
};

test("the one-line title is rendered in both looks", () => {
  for (const file of ["bp-spotlight.tsx", "bp-anime-hero.tsx"]) {
    const src = readFileSync(new URL(`../src/views/big-picture/${file}`, import.meta.url), "utf8");
    assert.ok(src.includes("data-bp-hero-short"), file);
    assert.ok(!/studio\s*&&[^\n]*\n\s*<p data-bp-hero-short/.test(src), `${file} still hides it outside Studio`);
  }
});

test("hidden by default everywhere, shown in classic's low hero on TV", () => {
  assert.match(rule(BP_STUDIO_TOKENS, "[data-bp-root] [data-bp-hero-short] {"), /display: none/);
  for (const hero of ['[data-bp-hero-mode="slim"]', '[data-bp-anime-hero="slim"]']) {
    const sel = `[data-bp-root][data-bp-tv]:not([data-bp-studio]):not([data-bp-menu="left"]) ${hero} [data-bp-hero-short]`;
    assert.ok(BP_SIDE_RAIL_TOKENS.includes(sel), sel);
  }
  assert.match(BP_SIDE_RAIL_TOKENS, /\[data-bp-anime-hero="slim"\] \[data-bp-hero-short\] \{\s*display: block;\s*flex: none;/);
  // and one line of room for it, in classic only
  const box = rule(
    BP_SIDE_RAIL_TOKENS,
    '[data-bp-root][data-bp-tv]:not([data-bp-studio]):not([data-bp-menu="left"]) [data-bp-hero-mode="slim"] [data-bp-hero-box]',
  );
  assert.match(box, /78px \+ 32px/);
});

test("the top bar gives classic's low hero Studio's room for that line", () => {
  assert.ok(!BP_BAR_TOKENS.includes("min(50px"), "the one-sliver height is gone");
  assert.ok(!BP_BAR_TOKENS.includes('[data-bp-studio][data-bp-bar-style]:not([data-bp-menu="left"]) [data-bp-hero-mode="slim"]'));
  const box = rule(
    BP_BAR_TOKENS,
    '[data-bp-root][data-bp-tv][data-bp-bar-style]:not([data-bp-menu="left"]) [data-bp-hero-mode="slim"] [data-bp-hero-box]',
  );
  assert.match(box, /height: calc\(62px \+ clamp\(14px, 2vh, 32px\)\)/);
});
