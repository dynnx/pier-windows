import assert from "node:assert/strict";
import test from "node:test";
import type { Meta } from "../src/lib/cinemeta";
import { mixPages, tmdbSourceRow, traktSourceRow } from "../src/lib/custom-source-fetch";

const meta = (id: string): Meta => ({ id, type: "movie", name: id });

test("several lists in one row take turns, and a title comes once", () => {
  const mixed = mixPages([[meta("a"), meta("b"), meta("c")], [meta("b"), meta("d")], []]);
  assert.deepEqual(
    mixed.map(({ id }) => id),
    ["a", "b", "d", "c"],
  );
  assert.deepEqual(mixPages([]), []);
});

test("the same choice makes the same row on every device", () => {
  const pick = { mediaType: "MOVIE", genre: 28, sortBy: "vote_average.desc" } as const;
  const row = tmdbSourceRow("Action", pick);
  assert.equal(row.id, "tmdb-movie-rated-28");
  assert.deepEqual(row.folders[0].sources[0].filters, {
    withGenres: "28",
    voteCountGte: "300",
  });
  assert.equal(traktSourceRow({ id: 7, name: "Mine" }).id, "trakt-list-7");
});
