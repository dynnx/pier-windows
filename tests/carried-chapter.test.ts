import assert from "node:assert/strict";
import test from "node:test";
import {
  carriedChapter,
  carriedStart,
  carryChapter,
  dropCarriedChapter,
  subscribeCarriedChapter,
} from "../src/lib/manga/carried-chapter";
import type { MangaChapter } from "../src/lib/manga/model";
import type { MangaProgressEntry } from "../src/lib/manga-progress";

const chapter = (id: string, number: string | null, more: Partial<MangaChapter> = {}) =>
  ({ id, chapter: number, title: null, language: "en", pages: 0, ...more }) as MangaChapter;

const place = (patch: Partial<MangaProgressEntry> = {}): MangaProgressEntry => ({
  id: "sx-comix::one",
  title: "One",
  chapterId: "",
  chapterNumber: "2",
  chapterLabel: "Chapter 2",
  page: 5,
  totalPages: 20,
  updatedAt: 5_000,
  ...patch,
});

const comix = ["1", "2", "3"].map((n) => chapter(`sx-comix::c${n}`, n));
const other = ["1", "2", "3", "4"].map((n) => chapter(`sx-other::o${n}`, n));
const opened = (start: ReturnType<typeof carriedStart>) => start && start.chapters[start.index].id;

test("the chapter is opened by its number in the source the page is on", () => {
  const start = carriedStart(place(), comix, [...other, ...comix]);
  assert.equal(opened(start), "sx-comix::c2");
  assert.deepEqual([start?.same, start?.next], [false, false]);
});

test("the very copy it was read in comes first", () => {
  const start = carriedStart(place({ chapterId: "sx-other::o2" }), comix, [...comix, ...other]);
  assert.equal(opened(start), "sx-other::o2");
  assert.equal(start?.same, true);
  assert.deepEqual(
    start?.chapters.map((c) => c.id),
    other.map((c) => c.id),
  );
  // Some screens leave the source out of the id.
  assert.equal(opened(carriedStart(place({ chapterId: "c3" }), comix, comix)), "sx-comix::c3");
});

test("the copy that was asked for stays in, where the list keeps another one", () => {
  const twice = [...comix, chapter("sx-comix::c2-b", "2", { group: "B" } as Partial<MangaChapter>)];
  const start = carriedStart(place({ chapterId: "sx-comix::c2-b" }), comix, twice);
  assert.equal(opened(start), "sx-comix::c2-b");
  assert.equal(start?.chapters.length, 3);
});

test("a one-shot has no number, only itself", () => {
  const shot = chapter("sx-comix::shot", null, { title: "One-shot" });
  const at = place({ chapterId: "sx-comix::shot", chapterNumber: null });
  assert.equal(opened(carriedStart(at, [shot], [shot])), "sx-comix::shot");
  assert.equal(carriedStart(place({ chapterNumber: null }), [shot], [shot]), null);
});

test("another source is used where the one on the page skips the chapter", () => {
  const start = carriedStart(place({ chapterNumber: "4" }), comix, [...comix, ...other]);
  assert.equal(opened(start), "sx-other::o4");
  const french = [chapter("sx-fr::f4", "4", { language: "fr" })];
  assert.equal(carriedStart(place({ chapterNumber: "4" }), comix, [...comix, ...french]), null);
  assert.equal(carriedStart(place({ chapterNumber: "9" }), comix, [...comix, ...other]), null);
});

test("after a finished chapter the next one is opened", () => {
  const start = carriedStart(place({ completed: true }), comix, comix);
  assert.deepEqual([opened(start), start?.next], ["sx-comix::c3", true]);
  const last = carriedStart(place({ completed: true, chapterNumber: "3" }), comix, comix);
  assert.deepEqual([opened(last), last?.next], ["sx-comix::c3", false]);
});

test("a chapter waits for its own title, and not for ever", () => {
  const heard: string[] = [];
  const stop = subscribeCarriedChapter((id) => void heard.push(id));
  carryChapter({ mangaId: "a", place: place() }, 1_000);
  assert.equal(carriedChapter("b", 2_000), null);
  assert.equal(carriedChapter("a", 2_000)?.place.chapterNumber, "2");
  assert.equal(carriedChapter("a", 60_000), null);
  carryChapter({ mangaId: "a", place: place() }, 1_000);
  dropCarriedChapter();
  assert.equal(carriedChapter("a", 2_000), null);
  stop();
  carryChapter({ mangaId: "c", place: place() });
  assert.deepEqual(heard, ["a", "a"]);
  dropCarriedChapter();
});
