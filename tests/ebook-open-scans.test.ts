import assert from "node:assert/strict";
import test from "node:test";

import { openScans } from "../src/lib/ebook/open-catalogs.ts";

test("a translation never stands in for the book that was picked", () => {
  const open = new Map([
    ["finnish", "Annan nuoruusvuodet"],
    ["english", "Anne of Green Gables"],
    ["unnamed", ""],
  ]);
  const ids = ["lending", "finnish", "unnamed", "english"];
  assert.deepEqual(openScans(ids, open, "Anne of Green Gables"), ["english", "finnish", "unnamed"]);
  // Nothing named like it: every scan stays, in the same order.
  assert.deepEqual(openScans(ids, open, "Chalet School"), ["finnish", "unnamed", "english"]);
});
