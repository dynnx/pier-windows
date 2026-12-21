import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (rel: string) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

// Tauri parity round: score alerts were Google TV only; Mac and Windows now send them as notifications.
test("desktop runs the score alert loop", () => {
  assert.match(read("App.tsx"), /<SportsReminderLoop scores \/>/);
});

test("desktop sports setup has a switch for score alerts, saved with the others", () => {
  const setup = read("views/sports/hub-personalize.tsx");
  assert.match(setup, /useState\(settings\.sportsScoreAlerts\)/);
  assert.match(setup, /sportsScoreAlerts: scoreAlerts,/);
  assert.match(setup, /title=\{t\("Scores of games I follow"\)\}/);
});
