import assert from "node:assert/strict";
import test from "node:test";
import {
  airPlayProblem,
  castButtonState,
  castMenuNote,
  castNetworkScan,
  harborsNote,
  needsAirPlayPlayer,
  remotePromptProblem,
  systemPickers,
  type CastEnv,
} from "../src/lib/cast/system-cast";

const desktop: CastEnv = { web: false, android: false, macos: false };
const mac: CastEnv = { web: false, android: false, macos: true };
const windows: CastEnv = { ...desktop, windows: true };
const web: CastEnv = { web: true, android: false, macos: false };
const googleTv: CastEnv = { web: false, android: true, macos: false };

test("the pickers follow what the element offers", () => {
  assert.deepEqual(systemPickers(null), { airplay: false, googleCast: false });
  assert.deepEqual(
    systemPickers({}),
    { airplay: false, googleCast: false },
    "ExoPlayer's fake video",
  );
  assert.deepEqual(systemPickers({ webkitShowPlaybackTargetPicker: () => {} }), {
    airplay: true,
    googleCast: false,
  });
  const remote = { prompt: async () => {} };
  assert.deepEqual(systemPickers({ remote }), { airplay: false, googleCast: true });
  assert.equal(systemPickers({ remote, disableRemotePlayback: true }).googleCast, false);
});

test("Pier's own device scan runs only where its desktop backend is", () => {
  assert.equal(castNetworkScan(desktop), true);
  assert.equal(castNetworkScan(mac), true);
  assert.equal(castNetworkScan(windows), true);
  assert.equal(castNetworkScan(web), false);
  assert.equal(castNetworkScan(googleTv), false);
});

test("the menu says what it cannot reach", () => {
  assert.equal(castMenuNote(desktop), null);
  assert.ok(castMenuNote(web));
  assert.ok(castMenuNote(googleTv));
  assert.equal(castMenuNote(mac), null, "the AirPlay row covers what the scan misses");
  const note = castMenuNote(windows);
  assert.ok(note?.includes("Apple TV") && note !== castMenuNote(mac), "no Mac advice");
  // The Google TV app's callers also say whether a video element plays.
  assert.equal(castMenuNote(desktop, false), null);
  assert.ok(castMenuNote(web, true));
  assert.ok(castMenuNote(googleTv, false));
  assert.equal(castMenuNote(mac, true), null, "the AirPlay picker covers them");
  assert.ok(harborsNote(web, false));
  assert.equal(harborsNote(web, true), null);
  assert.equal(harborsNote(googleTv, true), null);
});

test("the cast button is on whenever some way to cast exists", () => {
  assert.equal(castButtonState({ airplay: false, chromecast: true }, desktop).enabled, true);
  assert.equal(castButtonState({ airplay: false, chromecast: true }, windows).enabled, true);
  assert.equal(castButtonState({ airplay: true, chromecast: false }, web).enabled, true);
  const tv = castButtonState({ airplay: false, chromecast: false }, googleTv);
  const browser = castButtonState({ airplay: false, chromecast: false }, web);
  const external = castButtonState({ airplay: false, chromecast: false, external: true }, desktop);
  assert.equal(tv.enabled || browser.enabled || external.enabled, false);
  assert.notEqual(tv.reason, browser.reason);
  assert.notEqual(browser.reason, external.reason);
});

test("closing Chrome's picker is not an error", () => {
  const named = (name: string) => Object.assign(new Error("x"), { name });
  assert.equal(remotePromptProblem(named("AbortError")), null);
  assert.equal(remotePromptProblem(named("NotAllowedError")), null);
  const missing = remotePromptProblem(named("NotFoundError"));
  const refused = remotePromptProblem(named("NotSupportedError"));
  assert.ok(missing && refused && missing !== refused);
  assert.ok(remotePromptProblem(new DOMException("x", "InvalidStateError")));
  assert.ok(remotePromptProblem("odd"));
});

test("with Pier Server behind the page, the server's own casting is there in any browser", () => {
  const server: CastEnv = { ...web, server: true };
  assert.equal(castNetworkScan(server), true);
  assert.equal(castMenuNote(server), null);
  assert.equal(harborsNote(server, false), null);
  assert.equal(castButtonState({ airplay: false, chromecast: false }, server).enabled, true);
});

test("AirPlay on the Mac takes only what the TV can open itself", () => {
  const url = "https://cdn.example/Film.2024.1080p.mp4?token=1";
  assert.equal(airPlayProblem({ url }), null);
  assert.equal(airPlayProblem({ url: "https://cdn.example/live/index.m3u8" }), null);
  assert.equal(airPlayProblem({ url: "https://cdn.example/d/Film.2024.1080p" }), null, "unknown");
  assert.ok(airPlayProblem({ url: "https://cdn.example/Film.mkv" }));
  assert.ok(
    airPlayProblem({ url: "https://cdn.example/d/1", streamRef: { resolvedFilename: "A.mkv" } }),
  );
  assert.ok(airPlayProblem({ url: "http://127.0.0.1:11470/stream/0" }));
  assert.ok(airPlayProblem({ url: "file:///Users/a/Film.mp4" }));
  assert.ok(airPlayProblem({ url, headers: { Referer: "x" } }));
});

test("the Mac's own player takes over only where it has to", () => {
  const url = "https://cdn.example/Film.mp4";
  assert.equal(needsAirPlayPlayer({ url }, false), true, "mpv has no AirPlay");
  assert.equal(needsAirPlayPlayer({ url }, true), false);
  assert.equal(needsAirPlayPlayer({ url: "https://cdn.example/live.m3u8" }, true), true);
  assert.equal(needsAirPlayPlayer({ url, forAirPlay: true }, false), false);
});
