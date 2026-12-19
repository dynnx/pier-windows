import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { numberInName } from "../src/lib/manga/import/mangayomi.ts";
import { readLibrary } from "../src/lib/manga/import/read.ts";
import { ImportError } from "../src/lib/manga/import/types.ts";

// Made by scripts/make-manga-import-fixtures.py. The iPhone app is held to the same files.
const file = (name: string) =>
  new Uint8Array(readFileSync(new URL(`./fixtures/manga-import/${name}`, import.meta.url)));
const expected = JSON.parse(new TextDecoder().decode(file("expected.json")));

for (const [name, wanted] of Object.entries<Record<string, unknown>>(expected)) {
  test(`reads ${name}`, () => {
    if (wanted.problem) {
      assert.throws(
        () => readLibrary(file(name)),
        (error) => error instanceof ImportError && error.problem === wanted.problem,
      );
      return;
    }
    assert.deepEqual(JSON.parse(JSON.stringify(readLibrary(file(name)))), wanted);
  });
}

test("a backup cut short says so, whatever it is", () => {
  for (const name of Object.keys(expected)) {
    const whole = file(name);
    for (const part of [0.1, 0.5, 0.9, 0.99]) {
      try {
        readLibrary(whole.slice(0, Math.floor(whole.length * part)));
      } catch (error) {
        assert.ok(error instanceof ImportError, `${name} at ${part}: ${error}`);
      }
    }
  }
});

test("other files are not taken for a library", () => {
  for (const text of ["", "hello", "{}", '{"manga":1}', "PK\u0003\u0004", "\u001f\u008b"])
    assert.throws(() => readLibrary(new TextEncoder().encode(text)), ImportError);
});

test("chapter numbers are found in names", () => {
  assert.equal(numberInName("Vol. 3 Ch. 21.5 - 100 Days"), 21.5);
  assert.equal(numberInName("Volume 3 - 22"), 22);
  assert.equal(numberInName("Prologue"), null);
});
