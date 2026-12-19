import assert from "node:assert/strict";
import test from "node:test";
import {
  hasCarriedChapter,
  markMangaReadThrough,
  readThroughPlan,
  settleCarriedPlace,
} from "../src/lib/manga/read-through";
import {
  listMangaProgress,
  listReadMangaChapters,
  placeMangaProgress,
  recordMangaChaptersRead,
  recordMangaProgress,
  subscribeMangaProgress,
} from "../src/lib/manga-progress";
import type { MangaChapter } from "../src/lib/manga/model";

const chapter = (n: number, source = "a", language = "en", suffix = ""): MangaChapter => ({
  id: source + "::" + n + suffix,
  chapter: String(n),
  language,
  pages: 10,
});
const manga = { id: "a::m", title: "Fixture", sourceId: "a" };
const list = Array.from({ length: 301 }, (_, i) => chapter(i + 1));
const label = (c: MangaChapter) => c.chapter ?? "";
test("range is inclusive, independent of ordering, and excludes other sources and languages", () => {
  const target = chapter(200);
  const chapters = [
    ...list,
    chapter(199, "b"),
    chapter(198, "a", "ja", "-ja"),
    chapter(199, "a", "en", "-alt"),
  ].reverse();
  const result = readThroughPlan(chapters, target);
  assert.equal(result?.ids.length, 201);
  assert.ok(result?.ids.includes(target.id));
  assert.ok(result?.ids.includes("a::199-alt"));
  assert.ok(!result?.ids.includes("a::201"));
  assert.ok(!result?.ids.includes("b::199"));
  assert.ok(!result?.ids.includes("a::198-ja"));
  assert.equal(result?.next?.id, "a::201");
  assert.equal(readThroughPlan(list, chapter(400)), undefined);
});
test("bulk read history is persisted once and advances resume without regressing later progress", () => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map<string, string>();
  let writes = 0,
    notices = 0;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      get length() {
        return values.size;
      },
      getItem: (k: string) => values.get(k) ?? null,
      setItem: (k: string, v: string) => {
        writes++;
        values.set(k, v);
      },
      removeItem: (k: string) => values.delete(k),
      key: (i: number) => [...values.keys()][i] ?? null,
    },
  });
  const unsubscribe = subscribeMangaProgress(() => notices++);
  try {
    assert.equal(
      recordMangaChaptersRead(
        "test",
        manga.id,
        list.slice(0, 100).map((c) => c.id),
      ),
      true,
    );
    assert.equal(writes, 1);
    assert.equal(notices, 1);
    assert.equal(markMangaReadThrough("test", manga, list, chapter(200), label), true);
    assert.equal(listReadMangaChapters("test", manga.id).length, 200);
    assert.equal(listMangaProgress("test")[0]?.chapterId, "a::201");
    assert.equal(listMangaProgress("test")[0]?.upNext, true);
    assert.deepEqual(listReadMangaChapters("other", manga.id), []);
    recordMangaProgress("test", {
      ...manga,
      chapterId: "a::250",
      chapterNumber: "250",
      chapterLabel: "250",
      page: 5,
      totalPages: 10,
      updatedAt: 1,
    });
    assert.equal(markMangaReadThrough("test", manga, list, chapter(220), label), true);
    assert.equal(listMangaProgress("test")[0]?.chapterId, "a::250");
    assert.equal(listMangaProgress("test")[0]?.page, 5);
    assert.equal(markMangaReadThrough("test", manga, list, chapter(301), label), true);
    assert.equal(listMangaProgress("test")[0]?.completed, true);
    assert.equal(listReadMangaChapters("test", manga.id).length, 301);
  } finally {
    unsubscribe();
    if (prior) Object.defineProperty(globalThis, "localStorage", prior);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("a place that came by number marks what was read and puts the next chapter up", () => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      get length() {
        return values.size;
      },
      key: (i: number) => [...values.keys()][i] ?? null,
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
      removeItem: (key: string) => void values.delete(key),
    },
  });
  try {
    const place = {
      ...manga,
      chapterId: "",
      chapterNumber: "12.5",
      page: 0,
      totalPages: 0,
      updatedAt: 1_700_000_000_000,
      completed: true,
    };
    placeMangaProgress("imported", [place]);
    assert.equal(hasCarriedChapter({ ...place, chapterNumber: "12" }, list), true);
    assert.equal(settleCarriedPlace("imported", place, list, list, label), true);
    const [entry] = listMangaProgress("imported");
    // There is no 12.5 here, so 12 was the last one read.
    assert.equal(entry.chapterId, "a::13");
    assert.equal(entry.updatedAt, 1_700_000_000_000);
    assert.equal(listReadMangaChapters("imported", manga.id).length, 12);
    // Settled once, it is a place like any other.
    assert.equal(settleCarriedPlace("imported", entry, list, list, label), false);
  } finally {
    if (prior) Object.defineProperty(globalThis, "localStorage", prior);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
