import assert from "node:assert/strict";
import test from "node:test";
import { mpvBridgeHarness } from "./helpers/mpv-bridge-harness.ts";

const seeks = (h: ReturnType<typeof mpvBridgeHarness>) =>
  h.commands
    .filter((c) => c.command === "mpv_command" && (c.args.cmd as unknown[])[0] === "seek")
    .map((c) => (c.args.cmd as unknown[])[1]);

test("a burst of skips in a joined source sends the first and the last", async () => {
  const h = mpvBridgeHarness();
  await h.bridge.load({ url: "edl://%1%a;%1%b" });
  for (let i = 1; i <= 34; i += 1) h.bridge.seek(i * 10);
  assert.deepEqual(seeks(h), [10]);
  h.runTimers();
  assert.deepEqual(seeks(h), [10, 340]);
  h.runTimers();
  h.bridge.seek(50);
  assert.deepEqual(seeks(h), [10, 340, 50]);
  await h.bridge.load({ url: "other.mkv" });
});

test("a waiting skip does not reach the next file", async () => {
  const h = mpvBridgeHarness();
  await h.bridge.load({ url: "edl://%1%a;%1%b" });
  h.bridge.seek(10);
  h.bridge.seek(20);
  await h.bridge.load({ url: "other.mkv" });
  h.runTimers();
  assert.deepEqual(seeks(h), [10]);
});

test("other sources get every skip at once", async () => {
  const h = mpvBridgeHarness();
  await h.bridge.load({ url: "film.mkv" });
  h.bridge.seek(10);
  h.bridge.seek(20);
  assert.deepEqual(seeks(h), [10, 20]);
});
