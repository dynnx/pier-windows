import assert from "node:assert/strict";
import test from "node:test";
import {
  createSwipe,
  createTrackpadGestures,
  fingerTravel,
  fromTrackpad,
  TRACKPAD_GAP_MS,
  type SwipeDirection,
  type WheelInput,
} from "../src/lib/trackpad";

/** A Mac with natural scrolling: the page follows the fingers, so the deltas run the other way. */
const fingers = (x: number, y = 0): WheelInput => ({
  deltaX: -x,
  deltaY: -y,
  deltaMode: 0,
  wheelDeltaX: x * 3,
  wheelDeltaY: y * 3,
  webkitDirectionInvertedFromDevice: true,
});
const macMouse: WheelInput = {
  deltaX: 0,
  deltaY: 4.000244140625,
  deltaMode: 0,
  wheelDeltaX: 0,
  wheelDeltaY: -12,
  webkitDirectionInvertedFromDevice: false,
};
const windowsMouse: WheelInput = {
  deltaX: 0,
  deltaY: 100,
  deltaMode: 0,
  wheelDeltaX: 0,
  wheelDeltaY: -120,
};

test("a mouse wheel is told from a trackpad", () => {
  assert.equal(fromTrackpad(macMouse), false);
  assert.equal(fromTrackpad({ ...macMouse, deltaY: 4.000244140625 * 7 }), false);
  assert.equal(fromTrackpad(windowsMouse), false);
  assert.equal(fromTrackpad({ ...windowsMouse, deltaY: 3, deltaMode: 1 }), false);
  assert.equal(fromTrackpad(fingers(0, 2)), true);
  assert.equal(fromTrackpad(fingers(-7, 1)), true);
});

test("travel follows the fingers whichever way the Mac scrolls", () => {
  assert.equal(fingerTravel(fingers(5)).x, 5);
  assert.equal(
    fingerTravel({ deltaX: 5, deltaY: 0, deltaMode: 0, webkitDirectionInvertedFromDevice: false }).x,
    5,
  );
});

function player(canSeek = true) {
  const log: string[] = [];
  const gestures = createTrackpadGestures({
    width: () => 1000,
    canSeek: () => canSeek,
    onScrub: (part) => log.push(`scrub ${part.toFixed(2)}`),
    onScrubEnd: (keep) => log.push(`end ${keep}`),
    onVolume: (part) => log.push(`volume ${part.toFixed(2)}`),
    onPinch: (wider) => log.push(wider ? "fill" : "fit"),
  });
  return { log, gestures };
}

test("two fingers on the video seek, change the sound and fill", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { log, gestures } = player();
  assert.equal(gestures.wheel(macMouse), false, "the mouse wheel stays the mouse wheel");
  gestures.wheel(fingers(10));
  gestures.wheel(fingers(100));
  gestures.wheel(fingers(20, 80));
  t.mock.timers.tick(TRACKPAD_GAP_MS);
  assert.deepEqual(log, ["scrub 0.00", "scrub 0.10", "scrub 0.12", "end true"]);

  log.length = 0;
  gestures.wheel(fingers(1, -10));
  gestures.wheel(fingers(0, -50));
  t.mock.timers.tick(TRACKPAD_GAP_MS);
  assert.deepEqual(log, ["volume 0.00", "volume 0.05"], "up is louder");

  log.length = 0;
  for (let i = 0; i < 5; i++) gestures.wheel({ deltaX: 0, deltaY: -6.5, deltaMode: 0, ctrlKey: true });
  t.mock.timers.tick(TRACKPAD_GAP_MS);
  assert.deepEqual(log, ["fill"], "once per pinch");
});

test("live video has nothing to seek, and leaving drops the seek", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const live = player(false);
  live.gestures.wheel(fingers(30));
  live.gestures.wheel(fingers(90));
  t.mock.timers.tick(TRACKPAD_GAP_MS);
  assert.deepEqual(live.log, []);
  const { log, gestures } = player();
  gestures.wheel(fingers(30));
  gestures.dispose();
  assert.equal(log.at(-1), "end false");
});

function swiper(allowed = true) {
  const turns: SwipeDirection[] = [];
  const swipe = createSwipe({ distance: 60, allowed: () => allowed, onSwipe: (d) => turns.push(d) });
  return { turns, swipe };
}

test("a swipe turns one page, its glide none, a second swipe another", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { turns, swipe } = swiper();
  for (const x of [-9, -30, -40, -38, -30, -22, -15, -9, -5, -3, -2, -1]) swipe.wheel(fingers(x));
  assert.deepEqual(turns, ["left"]);
  for (const x of [-18, -30, -40, -20, -10, -4]) swipe.wheel(fingers(x));
  assert.deepEqual(turns, ["left", "left"]);
  t.mock.timers.tick(TRACKPAD_GAP_MS);
  for (const x of [9, 30, 40]) swipe.wheel(fingers(x));
  assert.deepEqual(turns, ["left", "left", "right"]);
});

test("scrolling, a mouse and a page that scrolls sideways never turn a page", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { turns, swipe } = swiper();
  assert.equal(swipe.wheel(fingers(4, -20)), false);
  for (let i = 0; i < 5; i++) assert.equal(swipe.wheel(fingers(50, -5)), false, "still that scroll");
  t.mock.timers.tick(TRACKPAD_GAP_MS);
  for (let i = 0; i < 5; i++)
    swipe.wheel({ deltaX: 100, deltaY: 0, deltaMode: 0, wheelDeltaX: -120, wheelDeltaY: 0 });
  assert.deepEqual(turns, []);
  const wide = swiper(false);
  for (let i = 0; i < 5; i++) assert.equal(wide.swipe.wheel(fingers(50)), false);
  assert.deepEqual(wide.turns, []);
});
