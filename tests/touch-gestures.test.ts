import assert from "node:assert/strict";
import test from "node:test";
import { createTouchGestures, scrubSpan } from "@/lib/player/touch-gestures";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

function setup(canSeek = true) {
  const log: string[] = [];
  const fingers = createTouchGestures({
    size: () => ({ width: 900, height: 400 }),
    canSeek: () => canSeek,
    onTap: () => log.push("tap"),
    onDoubleTap: (side) => log.push(`double ${side}`),
    onScrub: (part) => log.push(`scrub ${part.toFixed(2)}`),
    onScrubEnd: (keep) => log.push(`scrub end ${keep}`),
    onSlide: (side, part) => log.push(`${side} ${part.toFixed(2)}`),
    onPinch: (wider) => log.push(wider ? "wider" : "narrower"),
    onHold: () => log.push("hold"),
    onHoldEnd: () => log.push("hold end"),
  });
  const tap = (x: number, at: number) => {
    fingers.start({ id: 1, x, y: 200 });
    fingers.end({ id: 1, x, y: 200 }, at);
  };
  return { log, fingers, tap };
}

test("one tap waits for a second one; two taps skip and more taps skip again", async () => {
  const { log, tap } = setup();
  tap(450, 0);
  assert.deepEqual(log, []);
  await wait(300);
  assert.deepEqual(log, ["tap"]);
  tap(850, 1000);
  tap(850, 1150);
  tap(850, 1300);
  await wait(300);
  assert.deepEqual(log, ["tap", "double right", "double right"]);
});

test("a swipe along seeks, and a second finger takes it back", () => {
  const { log, fingers } = setup();
  fingers.start({ id: 1, x: 200, y: 200 });
  fingers.move({ id: 1, x: 215, y: 201 });
  fingers.move({ id: 1, x: 305, y: 260 });
  fingers.end({ id: 1, x: 305, y: 260 }, 50);
  assert.deepEqual(log, ["scrub 0.00", "scrub 0.10", "scrub end true"]);
  log.length = 0;
  fingers.start({ id: 1, x: 200, y: 200 });
  fingers.move({ id: 1, x: 260, y: 200 });
  fingers.start({ id: 2, x: 500, y: 200 });
  fingers.move({ id: 2, x: 600, y: 200 });
  fingers.end({ id: 2, x: 600, y: 200 }, 90);
  fingers.end({ id: 1, x: 260, y: 200 }, 95);
  assert.deepEqual(log, ["scrub 0.00", "scrub end false", "wider"]);
});

test("up and down is sound on the right and brightness on the left", () => {
  const { log, fingers } = setup();
  for (const x of [100, 800]) {
    fingers.start({ id: 1, x, y: 300 });
    fingers.move({ id: 1, x, y: 288 });
    fingers.move({ id: 1, x, y: 148 });
    fingers.end({ id: 1, x, y: 148 }, 60);
  }
  assert.deepEqual(log, ["left 0.00", "left 0.50", "right 0.00", "right 0.50"]);
});

test("a swipe from the edge belongs to the phone, and live TV does not seek", () => {
  const { log, fingers } = setup(false);
  fingers.start({ id: 1, x: 5, y: 200 });
  fingers.move({ id: 1, x: 120, y: 200 });
  fingers.end({ id: 1, x: 120, y: 200 }, 10);
  fingers.start({ id: 1, x: 300, y: 200 });
  fingers.move({ id: 1, x: 420, y: 200 });
  fingers.end({ id: 1, x: 420, y: 200 }, 20);
  assert.deepEqual(log, []);
});

test("holding speeds up until the finger is lifted, and is no tap", async () => {
  const { log, fingers } = setup();
  fingers.start({ id: 1, x: 400, y: 200 });
  await wait(500);
  fingers.end({ id: 1, x: 400, y: 200 }, 500);
  await wait(300);
  assert.deepEqual(log, ["hold", "hold end"]);
});

test("a swipe over the whole width suits the length", () => {
  assert.equal(scrubSpan(300), 120);
  assert.equal(scrubSpan(1800), 450);
  assert.equal(scrubSpan(9000), 600);
});
