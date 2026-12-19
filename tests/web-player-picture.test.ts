import assert from "node:assert/strict";
import test from "node:test";
import {
  gammaExponent,
  PLAIN,
  pictureFilter,
  ratioOf,
  shapeTransform,
  sharpenKernel,
  svgFiltersWork,
} from "@/lib/player/html5/picture";
import { drawsCaptionTracks, plainCaption } from "@/lib/player/html5/pip-captions";

const CHROME = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const SAFARI = "Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15";

test("a plain picture has no filter at all, so nothing is slower", () => {
  assert.equal(pictureFilter(PLAIN, true), "");
  assert.equal(pictureFilter({ ...PLAIN, brightness: 20, contrast: -10, saturation: 100 }, true), "brightness(1.2) contrast(0.9) saturate(2)");
  assert.equal(pictureFilter({ ...PLAIN, gamma: 10 }, false), "");
  assert.match(pictureFilter({ ...PLAIN, sharpen: 1 }, true), /^url\(#/);
});

test("sharpening and gamma leave an even grey alone at zero", () => {
  assert.equal(gammaExponent(0), 1);
  const sum = (amount: number) => sharpenKernel(amount).split(" ").map(Number).reduce((a, b) => a + b);
  for (const amount of [0, 0.5, 2, 9]) assert.ok(Math.abs(sum(amount) - 1) < 0.001);
});

test("another shape and a closer view", () => {
  const box = { width: 1600, height: 900 };
  const video = { width: 1440, height: 1080 };
  assert.equal(shapeTransform(box, video, null, 0), "");
  assert.equal(shapeTransform(box, video, ratioOf("4:3"), 0), "");
  assert.equal(shapeTransform(box, video, ratioOf("16:9"), 0), "scale(1.3333, 1)");
  assert.equal(shapeTransform(box, video, null, 1), "scale(2, 2)");
  assert.equal(ratioOf("auto"), null);
});

test("Safari gets neither the SVG filters nor a warning about captions", () => {
  assert.equal(svgFiltersWork(CHROME), true);
  assert.equal(svgFiltersWork(SAFARI), false);
  assert.equal(drawsCaptionTracks(SAFARI), true);
  assert.equal(drawsCaptionTracks(CHROME), false);
});

test("a caption in the small window has no tags", () => {
  assert.equal(plainCaption({ subText: "{\\an8}<i>Hello</i>", secondarySubText: "Hallo" }), "Hello\nHallo");
});
