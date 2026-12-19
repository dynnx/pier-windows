import assert from "node:assert/strict";
import test from "node:test";
import {
  freeChapters,
  freeDetail,
  freePages,
  freePagesAddress,
  freeSearchAddress,
  freeTitles,
  splitFreeChapter,
} from "../src/lib/manga/comics/free-comics.ts";
import { isComicSource } from "../src/lib/manga/comics/is-comic.ts";
import { comicIdOf, comicListing } from "../src/lib/manga/comics/listing.ts";
import { comicLayout } from "../src/lib/manga/title-layout.ts";
import {
  toLocalChapter,
  toLocalId,
  toSharedChapter,
  toSharedId,
} from "../src/lib/tv-link/manga-ids.ts";

const item = (names: string[], more = {}) => ({
  server: "ia600000.us.archive.org",
  dir: "/1/items/PaperMoon",
  metadata: { collection: ["fawcett-comics", "comics"], title: "Paper Moon" },
  files: names.map((name) => ({ name })),
  ...more,
});

test("the free comics are searched by title in the two collections only", () => {
  const address = new URL(freeSearchAddress("Paper: Moon!", 2)!);
  const query = address.searchParams.get("q")!;
  assert.match(query, /^collection:\(fawcett-comics OR ace-comics\) AND mediatype:texts/);
  assert.match(query, /AND title:\(paper moon\)$/);
  assert.equal(address.searchParams.get("page"), "2");
  // No words is everything, the most opened first, and symbols alone find nothing.
  const all = new URL(freeSearchAddress("", 1)!);
  assert.doesNotMatch(all.searchParams.get("q")!, /title:/);
  assert.equal(all.searchParams.get("sort[]"), "downloads desc");
  assert.equal(freeSearchAddress("!?", 1), null);
});

test("a title without a name or a year is still listed", () => {
  const found = freeTitles({
    response: { docs: [{ identifier: "PaperMoon", title: ["Paper Moon"], year: "1948" }, { identifier: "x" }, {}] },
  });
  assert.deepEqual(
    found.map(({ id, title, year }) => [id, title, year]),
    [
      ["PaperMoon", "Paper Moon", 1948],
      ["x", "x", undefined],
    ],
  );
  assert.deepEqual(freeTitles({}), []);
});

test("each issue with scan data or page numbers is one chapter, in number order", () => {
  const chapters = freeChapters(
    "PaperMoon",
    item([
      "Paper_Moon_10_scandata.xml",
      "Paper_Moon_2_scandata.xml",
      "Paper_Moon_2_page_numbers.json",
      "Paper_Moon_1_page_numbers.json",
      "Paper_Moon_3.cbz",
    ]),
  );
  assert.deepEqual(
    chapters.map(({ id, title }) => [id, title]),
    [
      ["PaperMoon~Paper_Moon_1", "Paper Moon 1"],
      ["PaperMoon~Paper_Moon_2", "Paper Moon 2"],
      ["PaperMoon~Paper_Moon_10", "Paper Moon 10"],
    ],
  );
  assert.equal(freeChapters("PaperMoon", item(["a1_scandata.xml"]))[0].title, "Paper Moon");
});

test("an item from another collection gives nothing", () => {
  const other = item(["a_scandata.xml"], { metadata: { collection: ["uploads"], title: "A" } });
  assert.equal(freeDetail("a", other), null);
  assert.deepEqual(freeChapters("a", other), []);
  assert.equal(freePagesAddress("a", "a", other), null);
});

test("the pages are asked from the server the item is on now", () => {
  const address = new URL(freePagesAddress("PaperMoon", "Issue 1 & 2", item([]))!);
  assert.equal(address.host, "ia600000.us.archive.org");
  assert.equal(address.searchParams.get("subPrefix"), "Issue 1 & 2");
  assert.equal(address.searchParams.get("itemPath"), "/1/items/PaperMoon");
  assert.equal(freePagesAddress("a", "b", item([], { server: "archive.org.example.com" })), null);
  assert.deepEqual(splitFreeChapter("PaperMoon~a~b"), { identifier: "PaperMoon", issue: "a~b" });
  assert.equal(splitFreeChapter("PaperMoon"), null);
});

test("pages come in reading order, at the smallest size that stays sharp", () => {
  const page = (n: number, width: number) => ({ uri: `https://one.example/p${n}?x=1`, width });
  assert.deepEqual(
    freePages({ data: { brOptions: { data: [[page(0, 4200)], [page(1, 2100), page(2, 900)]] } } }),
    [
      "https://one.example/p0?x=1&scale=4&rotate=0",
      "https://one.example/p1?x=1&scale=2&rotate=0",
      "https://one.example/p2?x=1&scale=1&rotate=0",
    ],
  );
  assert.deepEqual(freePages({}), []);
});

test("a source counts as comics by its site or by what it says", () => {
  assert.equal(isComicSource({ name: "Bat Cave", id: "ad-en.batcave" }), true);
  assert.equal(isComicSource({ name: "Paper", description: "Read western comics" }), true);
  assert.equal(isComicSource({ name: "Moon Scans", description: "American comics" }), false);
  assert.equal(isComicSource({ name: "Moon", description: "A comics and manga reader" }), false);
  assert.equal(isComicSource({ name: "Paper Moon" }), false);
});

test("a comic turns pages unless pages of another kind were picked", () => {
  assert.equal(comicLayout("strip"), "paged");
  assert.equal(comicLayout("long-h"), "paged");
  assert.equal(comicLayout("book"), "book");
});

test("a comic keeps its source, and a manga is never taken for one", () => {
  const listing = comicListing({ id: "free-comics::PaperMoon", title: "Paper Moon", year: 1948 });
  assert.equal(listing.key, "s:free-comics::PaperMoon");
  assert.equal(comicIdOf(listing), "free-comics::PaperMoon");
  assert.equal(comicIdOf({ key: "a:1", id: 1 }), null);
  assert.equal(comicIdOf({ key: "s:mangadex::1", id: 0 }), null);
});

test("phones and the TV know the same free comic by their own form of its name", () => {
  assert.equal(toLocalId("free-comics~PaperMoon"), "free-comics::PaperMoon");
  assert.equal(toSharedId("free-comics::PaperMoon"), "free-comics~PaperMoon");
  const chapter = "free-comics~PaperMoon~Paper Moon_1";
  assert.equal(toLocalChapter(chapter), "free-comics::PaperMoon~Paper Moon_1");
  assert.equal(toSharedChapter("free-comics::PaperMoon", toLocalChapter(chapter)!), chapter);
});
