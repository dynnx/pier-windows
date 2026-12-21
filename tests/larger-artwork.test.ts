import assert from "node:assert/strict";
import test from "node:test";
import { largerArtwork } from "../src/lib/larger-artwork";

test("a poster asks for the biggest size where its address names one", () => {
  assert.equal(
    largerArtwork("https://image.tmdb.org/t/p/w500/a.jpg"),
    "https://image.tmdb.org/t/p/original/a.jpg",
  );
  assert.equal(
    largerArtwork("https://images.metahub.space/poster/medium/tt1/img"),
    "https://images.metahub.space/poster/large/tt1/img",
  );
});

test("every other picture is left as it is", () => {
  assert.equal(largerArtwork("https://image.tmdb.org/t/p/original/a.jpg"), undefined);
  assert.equal(largerArtwork("https://example.com/w500/a.jpg"), undefined);
  assert.equal(largerArtwork("/local.png"), undefined);
});
