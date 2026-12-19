import assert from "node:assert/strict";
import { test } from "node:test";
import { exactIds } from "../src/lib/manga/import/lookups.ts";
import { matchTitles, type Match, type MatchLookups } from "../src/lib/manga/import/match.ts";
import type { ImportedManga } from "../src/lib/manga/import/types.ts";

const manga = (title: string, more: Partial<ImportedManga> = {}): ImportedManga => ({
  title,
  altTitles: [],
  chapter: null,
  readAt: 0,
  addedAt: 0,
  categories: [],
  saved: true,
  ...more,
});
const entry = (id: number, title: string, more: Partial<Match> = {}): Match => ({
  id,
  title,
  altTitles: [],
  popularity: id,
  adult: false,
  novel: false,
  ...more,
});

const shelf = [
  entry(1, "Tracked"),
  entry(2, "By MyAnimeList", { malId: 20 }),
  entry(3, "Monster", { popularity: 900 }),
  entry(4, "Monster", { popularity: 5 }),
  entry(5, "Only AniList", { altTitles: ["Its other name"] }),
  entry(6, "Grown up", { adult: true }),
  entry(7, "Monster", { popularity: 9000, novel: true }),
];

function lookups(asked: string[] = []): MatchLookups {
  return {
    byId: async (kind, ids) => {
      asked.push(`${kind}:${ids.length}`);
      return shelf.filter((one) => ids.includes(kind === "al" ? one.id : (one.malId ?? -1)));
    },
    idsByName: async (name) =>
      name === "Monster" ? [4, 3, 7] : name === "Grown up" ? [6] : [],
    search: async (name) => {
      asked.push(`search:${name}`);
      return shelf.filter((one) => one.title.startsWith("Only"));
    },
  };
}

test("tracked ids come first, then names, and the rest is told", async () => {
  const asked: string[] = [];
  const steps: [number, number][] = [];
  const result = await matchTitles(
    [
      manga("Called something else", { al: 1 }),
      manga("x", { mal: 20 }),
      manga("Monster"),
      manga("its OTHER name!"),
      manga("Grown up"),
      manga("Unheard of"),
    ],
    lookups(asked),
    (done, total) => steps.push([done, total]),
  );
  assert.deepEqual(
    result.matched.map(({ from, to }) => [from.title, to.id]),
    [
      ["Called something else", 1],
      ["x", 2],
      ["Monster", 3],
      ["its OTHER name!", 5],
    ],
  );
  assert.deepEqual(
    result.missing.map((one) => one.title),
    ["Unheard of"],
  );
  assert.deepEqual(
    result.hidden.map((one) => one.title),
    ["Grown up"],
  );
  assert.deepEqual(steps.at(-1), [6, 6]);
  assert.deepEqual(
    asked.filter((one) => one.startsWith("search")),
    ["search:its OTHER name!", "search:Unheard of"],
  );
});

test("ids are asked for fifty at a time", async () => {
  const asked: string[] = [];
  await matchTitles(
    Array.from({ length: 120 }, (_, i) => manga(`t${i}`, { al: 1000 + i })),
    { ...lookups(asked), search: async () => [] },
  );
  assert.deepEqual(asked.slice(0, 3), ["al:50", "al:50", "al:20"]);
});

test("stopping an import stops it", async () => {
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(matchTitles([manga("Monster")], lookups(), undefined, stop.signal));
});

test("MangaDex only counts with exactly that name and an AniList entry", () => {
  const one = (en: string, al?: string, alt = "") => ({
    attributes: { title: { en }, altTitles: [{ ja: alt }], links: al ? { al } : null },
  });
  assert.deepEqual(
    exactIds("Solo Leveling", {
      data: [one("Solo Leveling", "1"), one("Solo Leveling: Ragnarok", "2"), one("Na Honjaman", "3", "SOLO LEVELING"), one("Solo Leveling")],
    }),
    [1, 3],
  );
});
