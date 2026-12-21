import assert from "node:assert/strict";
import test from "node:test";
import { folderOn, placeOf, recordingsOn } from "../src/lib/download/tv-room.ts";
import {
  AFTER_MS,
  BEFORE_MS,
  planId,
  planShow,
  recordChoices,
  recordProblem,
  recordingName,
  recordingOf,
  startArgs,
} from "../src/lib/dvr/tv-plan.ts";

const MIN = 60_000;
const NOW = new Date(2026, 11, 19, 20, 10).getTime();
const channel = { id: "list::one", name: "News/24", url: "http://tv.test/one.m3u8" };
const show = { title: "Evening: news", startMs: NOW - 10 * MIN, endMs: NOW + 20 * MIN };
const next = { title: "Weather", startMs: show.endMs, endMs: show.endMs + 15 * MIN };

test("names fit every file system", () => {
  assert.equal(
    recordingName(channel.name, show.title, NOW),
    "News 24 - Evening news (2026-12-19 2010)",
  );
  assert.equal(recordingName("..", null, NOW), "TV (2026-12-19 2010)");
});

test("a planned show starts early and ends late", () => {
  const plan = planShow(channel, show, "/saved");
  assert.equal(plan.id, planId(channel.id, show.startMs));
  assert.equal(plan.startMs, show.startMs - BEFORE_MS);
  assert.equal(plan.endMs, show.endMs + AFTER_MS);
  assert.equal(plan.show.durationSec, (30 * MIN + BEFORE_MS + AFTER_MS) / 1000);
  assert.deepEqual(plan.show.headers, {});
});

test("the show that is on comes first, then this and next, then lengths", () => {
  const choices = recordChoices(show, next, NOW);
  assert.deepEqual(
    choices.map((one) => one.kind),
    ["show", "both", "length", "length", "length", "length", "open"],
  );
  assert.equal(choices[0].seconds, (20 * MIN + AFTER_MS) / 1000);
  assert.equal(choices[1].endMs, next.endMs);
  assert.equal(choices.at(-1)?.seconds, 0);
});

test("without a guide only lengths are offered", () => {
  assert.ok(recordChoices(null, null, NOW).every((one) => !["show", "both"].includes(one.kind)));
  assert.ok(recordChoices({ ...show, endMs: NOW - 1 }, next, NOW).every((one) => one.kind !== "show"));
});

test("starting passes on what the channel wants to be asked with", () => {
  const args = startArgs(
    { url: channel.url, channel: channel.name, headers: { Referer: "http://tv.test" } },
    { seconds: 1800, title: null },
    "/saved",
    NOW,
  );
  assert.equal(args.durationSec, 1800);
  assert.deepEqual(args.headers, { Referer: "http://tv.test" });
});

test("only a running recording of this channel counts", () => {
  const one = {
    id: "1",
    outputPath: "/saved/a.ts",
    channelName: "News",
    programTitle: null,
    startedAtMs: NOW,
    plannedDurationSec: 0,
    bytesWritten: 0,
    elapsedSec: 0,
    state: "done" as const,
    error: null,
  };
  assert.equal(recordingOf([one], "News"), null);
  assert.equal(recordingOf([{ ...one, state: "recording" }], "News")?.id, "1");
  assert.equal(recordingOf([{ ...one, state: "recording" }], "Sports"), null);
});

test("reasons from the recorder are said in words", () => {
  assert.match(recordProblem("Error: over"), /already over/);
  assert.match(recordProblem("copy-protected"), /copy protected/);
  assert.match(recordProblem(null), /no picture/);
});

test("a saved folder stands for the TV or a USB stick", () => {
  const inside = { path: "/data/inside", removable: false, name: "" };
  const stick = { path: "/storage/AB", removable: true, name: "STICK" };
  assert.deepEqual(placeOf("", [inside, stick]), { volume: inside, missing: false });
  assert.deepEqual(placeOf(folderOn(stick), [inside, stick]), { volume: stick, missing: false });
  assert.deepEqual(placeOf(folderOn(stick), [inside]), { volume: null, missing: true });
  assert.equal(placeOf("/storage/ABC/Downloads", [inside, stick]).missing, true);
  assert.equal(folderOn(inside), "");
  assert.equal(recordingsOn({ volume: stick, missing: false }), "/storage/AB/Recordings");
  assert.equal(recordingsOn({ volume: inside, missing: false }), null);
});
