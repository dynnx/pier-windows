import assert from "node:assert/strict";
import test from "node:test";
import type { HomeTile, HomeTileSize } from "../src/lib/home-tiles";
import { packBpTiles } from "../src/views/big-picture/bp-tile-pack";

const tiles = (...sizes: HomeTileSize[]): HomeTile[] =>
  sizes.map((size, i) => ({ id: `t${i}`, kind: "continue", size }));
const packed = (...sizes: HomeTileSize[]) =>
  packBpTiles(tiles(...sizes)).map((line) => line.map((tile) => tile.id).join(" "));

test("tiles share a line while they fit and keep their order", () => {
  assert.deepEqual(packed("half", "half", "full"), ["t0 t1", "t2"]);
  assert.deepEqual(packed("third", "third", "third", "third"), ["t0 t1 t2", "t3"]);
  assert.deepEqual(packed("half", "third", "third"), ["t0 t1", "t2"]);
  assert.deepEqual(packed("third", "full", "third"), ["t0", "t1", "t2"]);
  assert.deepEqual(packed(), []);
});
