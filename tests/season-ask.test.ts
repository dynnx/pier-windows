import assert from "node:assert/strict";
import { test } from "node:test";
import { seasonKey, seasonToOffer, seasonTurnOn } from "../src/lib/season-ask.ts";

const dec20 = new Date(2026, 11, 20);
const jan3 = new Date(2027, 0, 3);

test("winter that runs into January is one season", () => {
  assert.equal(seasonKey("winter", dec20), "winter-2026");
  assert.equal(seasonKey("winter", jan3), "winter-2026");
});

test("a season is offered once, only while its look is off", () => {
  assert.equal(seasonToOffer({ festiveSnow: false }, [], dec20), "winter");
  assert.equal(seasonToOffer({ festiveSnow: true }, [], dec20), null);
  assert.equal(seasonToOffer({ festiveSnow: false }, ["winter-2026"], jan3), null);
  assert.equal(seasonToOffer({ festiveSnow: false }, [], new Date(2026, 3, 10)), null);
});

test("turning winter on brings back the snow, countdown and Midwinter card", () => {
  assert.deepEqual(seasonTurnOn("winter"), {
    festiveSnow: true,
    seasonPick: "auto",
    festiveCountdown: true,
    christmasBanner: "small",
  });
});
