import "./_localstorage-stub";
import assert from "node:assert/strict";
import test from "node:test";
import { inHomeOrder, newRowKeys, noteKnownRows, readKnownRows } from "../src/lib/home-new-rows";

const row = (key: string, addonName?: string) => ({ key, addonName });

test("a row of an addon that came after the last edit is new until it is seen or placed", () => {
  const rows = [row("tmdb-new-of-ours"), row("old", "Kitsu"), row("came", "Cats"), row("source-a")];
  assert.equal(newRowKeys(rows, readKnownRows("p"), []).size, 0);
  noteKnownRows("p", ["old"]);
  const known = readKnownRows("p");
  assert.deepEqual([...newRowKeys(rows, known, [])], ["came", "source-a"]);
  assert.deepEqual([...newRowKeys(rows, known, [{ source: "came" }])], ["source-a"]);
  noteKnownRows("p", ["came", "source-a"]);
  assert.equal(newRowKeys(rows, readKnownRows("p"), []).size, 0);
  assert.equal(readKnownRows("someone-else"), null);
});

test("rows stand in the order of the normal Home, the others after them as they were", () => {
  const rows = ["a", "b", "c", "d"].map((key) => row(key));
  assert.deepEqual(
    inHomeOrder(rows, ["c", "gone", "a"]).map(({ key }) => key),
    ["c", "a", "b", "d"],
  );
});
