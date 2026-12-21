// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import assert from "node:assert/strict";
// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import test from "node:test";
import { chapterItems, gameItems, kindOf, mergeComingUp } from "../src/lib/calendar-coming-up";
import type { CalendarItem } from "../src/lib/calendar-core";

const item = (over: Partial<CalendarItem>): CalendarItem => ({
  id: "x",
  type: "tv",
  name: "x",
  poster: null,
  background: null,
  releaseDate: "2026-12-20",
  isAnime: false,
  overview: "",
  voteAverage: 0,
  ...over,
});

test("the same episode from two lists shows once, different episodes both stay", () => {
  const rows = mergeComingUp([
    [item({ id: "tt1:1:2", name: "Pluribus S01E02: Pirate Lady" })],
    [
      item({ id: "trakt:9", name: "PLURIBUS S01E02" }),
      item({ id: "trakt:10", name: "Pluribus S01E03", releaseDate: "2026-12-19" }),
    ],
  ]);
  assert.deepEqual(
    rows.map((r) => r.id),
    ["trakt:10", "tt1:1:2"],
  );
});

test("a game out on two consoles the same day is one line", () => {
  const game = { id: "g1", name: "Fable", capsule: "c.jpg", platforms: [] } as never;
  const entry = (platform: string) =>
    ({ key: platform, game, release: { platform, label: "" } }) as never;
  const rows = gameItems(new Map([["2026-12-21", [entry("PC"), entry("Xbox")]]]));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].detail, "PC, Xbox");
  assert.equal(kindOf(rows[0]), "game");
});

test("chapters sit on the day they were found, read ones are left out", () => {
  const at = new Date(2026, 11, 18, 23, 30).getTime();
  const rows = chapterItems(
    [
      { id: "m1", title: "Berserk", foundAt: at, numbers: [381, 382] },
      { id: "m2", title: "Read", foundAt: at, numbers: [] },
    ],
    (n) => n.join("-"),
  );
  assert.deepEqual(
    rows.map((r) => [r.refId, r.releaseDate, r.detail]),
    [["m1", "2026-12-18", "381-382"]],
  );
});
