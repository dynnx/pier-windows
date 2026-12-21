import assert from "node:assert/strict";
import test from "node:test";
import { moveBpMenuPage } from "../src/views/big-picture/home-edit/bp-menu-order";

const DRAWN = [
  ["movies", "shows"],
  ["library", "more-audiobooks"],
];
const only = (order: string[]) => order.filter((id) => DRAWN.flat().includes(id));

test("a page trades places with its neighbour, and only inside its own group", () => {
  assert.deepEqual(only(moveBpMenuPage([], DRAWN, "shows", -1)), [
    "shows",
    "movies",
    "library",
    "more-audiobooks",
  ]);
  const saved = ["movies", "shows"];
  assert.deepEqual(moveBpMenuPage(saved, DRAWN, "shows", 1), saved);
  assert.deepEqual(moveBpMenuPage(saved, DRAWN, "nowhere", 1), saved);
});

test("pages a television does not have keep their place", () => {
  const saved = ["movies", "vod", "shows", "library"];
  const order = moveBpMenuPage(saved, DRAWN, "movies", 1);
  assert.deepEqual(order.slice(0, 4), ["shows", "vod", "movies", "library"]);
});
