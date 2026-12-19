import assert from "node:assert/strict";
import test from "node:test";
import {
  avoidReservedName,
  buildDefaultFilename,
  sanitizeName,
} from "../src/lib/download/filename";
import { musicFileName } from "../src/lib/music/downloads";
import { fileName } from "../src/lib/ebook/offline-export";

const film = (name: string) => ({ id: "tt1", type: "movie", name }) as never;

test("names Windows keeps for devices are never used for a file or folder", () => {
  for (const name of ["con", "CON", "Aux.txt", "nul", "COM1", "LPT9.tar.gz", "com¹"])
    assert.notEqual(avoidReservedName(name), name, name);
  for (const name of ["Contact", "Con Air", "COM10", "Nullify", "Auxiliary.mkv", "The Con"])
    assert.equal(avoidReservedName(name), name);
  assert.equal(buildDefaultFilename(film("Con"), undefined, "https://a/b.mkv"), "Con_.mkv");
  assert.equal(fileName("Nul"), "Nul_");
});

test("a long title never ends in a dot or a space after it is cut", () => {
  assert.equal(sanitizeName("a".repeat(179) + ". more"), "a".repeat(179));
  assert.equal(fileName("b".repeat(118) + " . more"), "b".repeat(118));
  assert.equal(sanitizeName("Who? What: When..."), "Who What When");
});

test("a title made only of forbidden characters still gets a name", () => {
  assert.equal(buildDefaultFilename(film("???"), undefined, "https://a/b.mp4"), "video.mp4");
  assert.ok(fileName('"?"...').length > 0);
});

test("a downloaded song gets a name Windows accepts", () => {
  const song = (title: string, artist = "") => musicFileName({ title, artist } as never, "m4a");
  assert.equal(song("Aux"), "Aux_.m4a");
  assert.equal(song("What?", "AC/DC"), "AC DC - What.m4a");
  assert.equal(song("???"), "Track.m4a");
  assert.equal(song("c".repeat(118) + ". more"), `${"c".repeat(118)}.m4a`);
});
