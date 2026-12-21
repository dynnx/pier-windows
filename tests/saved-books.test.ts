import assert from "node:assert/strict";
import test from "node:test";
import { bookSaving, isWhole, type SavedBook } from "../src/lib/ebook/saved-books.ts";

const saved = (done: number, total: number) =>
  ({
    id: "b",
    book: {},
    chapters: Array.from({ length: total }, (_, i) => ({ id: String(i) })),
    done,
    savedAt: 1,
  }) as unknown as SavedBook;

test("a book is saved once every chapter is in hand", () => {
  assert.equal(isWhole(saved(2, 3)), false);
  assert.equal(isWhole(saved(0, 0)), false);
  assert.equal(isWhole(saved(3, 3)), true);
});

test("saving says how far it is, and a break is not called saved", () => {
  assert.deepEqual(bookSaving(saved(1, 3), true, false), { status: "saving", done: 1, total: 3 });
  assert.equal(bookSaving(saved(1, 3), false, true).status, "failed");
  assert.equal(bookSaving(saved(3, 3), true, true).status, "saved");
  assert.equal(bookSaving(undefined, false, false).status, "none");
});
