import assert from "node:assert/strict";
import test from "node:test";
import { mangaShelves } from "../src/lib/manga/anilist-shelves.ts";

const entry = (id: number, progress = 0, chapters: number | null = null) => ({
  id,
  status: "CURRENT" as const,
  progress,
  score: 0,
  media: { id, title: { romaji: `Manga ${id}` }, chapters } as never,
});

test("AniList manga lists come in the order of the status picker, own lists last", () => {
  const shelves = mangaShelves([
    { status: null, name: "Best of 2026", entries: [entry(9)] },
    { status: "COMPLETED", entries: [entry(1, 45, 45)] },
    { status: "REPEATING", entries: [entry(2, 3)] },
    { status: "CURRENT", entries: [entry(3, 12, 45)] },
    { status: "DROPPED", entries: [] },
  ] as never);
  assert.deepEqual(
    shelves.map((shelf) => shelf.id),
    ["CURRENT", "COMPLETED", "own:Best of 2026"],
  );
  assert.deepEqual(
    shelves[0].entries.map(({ read, of }) => [read, of]),
    [
      [12, 45],
      [3, null],
    ],
  );
  assert.equal(shelves[2].name, "Best of 2026");
});
