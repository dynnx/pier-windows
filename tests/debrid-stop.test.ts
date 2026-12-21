// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import assert from "node:assert/strict";
// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import { readFileSync } from "node:fs";
// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import test, { mock } from "node:test";
import "./_localstorage-stub.ts";

const engineCalls: string[] = [];
const fetched: string[] = [];
(globalThis as unknown as { window: unknown }).window = Object.assign(globalThis, {
  __TAURI_INTERNALS__: {
    invoke: async (command: string) => {
      if (/torrent/.test(command)) engineCalls.push(command);
      throw new Error("no engine in tests");
    },
    transformCallback: () => 0,
  },
  __TAURI_OS_PLUGIN_INTERNALS__: { platform: "macos" },
  addEventListener() {},
  removeEventListener() {},
});
globalThis.fetch = (async (url: unknown) => {
  fetched.push(String(url));
  throw new Error("no network in tests");
}) as typeof fetch;

const gate = await import("../src/lib/torrent/direct-gate.ts");
const { debridStopFrom, debridStopText, DEBRID_REASONS } = await import(
  "../src/lib/debrid/stopped.ts"
);
const { debridStopOf, directOffered, servicesStop } = await import(
  "../src/lib/debrid/stop-flow.ts"
);
const prompt = await import("../src/lib/debrid/stop-prompt.ts");
const { resolveStream, shouldPreferP2pDownload } = await import("../src/lib/streams/resolve.ts");
const { prewarmP2pStream } = await import("../src/lib/streams/p2p-prewarm.ts");
const { createAndListFiles, directTorrentAgreed, mayGoDirect, torrentHashInUrl } = await import(
  "../src/lib/torrent/stremio-stream.ts"
);
const { torrentEngineAdd } = await import("../src/lib/torrent/local-engine.ts");
const { playsThroughDebrid } = await import("../src/views/player/hooks/use-debrid-stop.ts");

const HASH = "08ada5a7a6183aae1e09d831df6748d566095a10";
const OTHER = "dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c";
const OLD_YES = { p2pAutoConsent: true, streamMode: "p2p", torrentNoticeShown: true };
const SINTEL = gate.videoKey({ id: "tt1727587" });

const fresh = (settings: object = {}) => {
  localStorage.clear();
  localStorage.setItem("harbor.settings", JSON.stringify(settings));
  gate.__resetDirectYesForTest();
  engineCalls.length = 0;
  fetched.length = 0;
};
const torrent = (extra: object = {}) =>
  ({ infoHash: HASH, name: "Sintel 1080p", cached: {}, seeders: 50, sources: [], ...extra }) as never;
const service = (slug: string, answer: object) =>
  ({ slug, playableUrl: async () => answer, account: async () => answer }) as never;
const without = { ok: false, code: "not-cached", status: 0 };
const broken = { ok: false, code: "http-503", status: 503 };
const open = (stream: never, services: never[], force = false, fallback = true) =>
  resolveStream(
    stream,
    services,
    new AbortController().signal,
    true,
    force,
    undefined,
    fallback,
    false,
  );
const joined = () => [...engineCalls, ...fetched.filter((url) => url.includes(HASH))];
const online = async () => true;
const offline = async () => false;
const text = (stop: object, options: object) =>
  debridStopText(stop as never, options as never, (s: string) => s);
const down = { slug: "rd", code: "http-503", status: 503 };
const unreachable = { slug: "rd", code: "network-error" };

test("a service that is really down is offline", async () => {
  for (const answer of [down, unreachable, { slug: "rd", code: "upstream-unavailable" }])
    assert.deepEqual(await debridStopFrom([answer], online), { kind: "offline", slug: "rd" });
  const said = text({ kind: "offline" }, { inVideo: true, canDirect: true });
  assert.deepEqual(said, {
    title: "Debrid is offline",
    text: "Your video is paused and your place is saved.",
  });
});

test("no internet on this device is not blamed on debrid", async () => {
  assert.equal((await debridStopFrom([unreachable], offline))?.kind, "no-internet");
  // A 5xx is an answer, so the internet isn't even asked about.
  let asked = 0;
  const count = async () => (asked++, false);
  assert.equal((await debridStopFrom([down], count))?.kind, "offline");
  assert.equal(asked, 0);
  assert.equal(directOffered({ infoHash: HASH }, { kind: "no-internet" }), false);
});

test("a file debrid doesn't hold is missing, and one such answer is enough", async () => {
  assert.equal((await debridStopFrom([down, { slug: "tb", code: "not-cached" }], online))?.kind, "missing");
  const removed = { slug: "rd", code: "auth_invalid", status: 403, raw: { error: "infringing_file" } };
  assert.equal((await debridStopFrom([removed], online))?.kind, "missing");
  const stop = { kind: "missing" };
  assert.equal(
    text(stop, { inVideo: false, canDirect: true }).text,
    "Pick another source, or play it without debrid.",
  );
  assert.equal(text(stop, { inVideo: false, canDirect: false }).text, "Pick another source.");
});

test("a bad key, no premium and used up traffic point at the sign-in", async () => {
  for (const [answer, reason] of [
    [{ slug: "rd", code: "auth_invalid", status: 401 }, DEBRID_REASONS.key],
    [{ slug: "rd", code: "premium_required", status: 402 }, DEBRID_REASONS.premium],
    [{ slug: "rd", code: "traffic_exhausted", status: 403 }, DEBRID_REASONS.traffic],
  ] as const) {
    const stop = await debridStopFrom([answer, { ...down, slug: "tb" }], online);
    assert.deepEqual(stop, { kind: "account", slug: "rd", reason });
    assert.deepEqual(text(stop!, { inVideo: true, canDirect: true }), {
      title: "Check your debrid sign-in",
      text: `Real-Debrid: ${reason}`,
    });
  }
  const limited = await debridStopFrom([{ slug: "rd", code: "rate-limited", status: 429 }], online);
  assert.equal(limited?.kind, "refused");
});

test("with debrid linked, old answers never take a torrent direct", async () => {
  fresh({ ...OLD_YES, rdKey: "good" });
  assert.equal(directTorrentAgreed(), false);
  assert.equal(mayGoDirect([{}]), false);
  assert.equal(mayGoDirect([]), false);
  for (const answer of [without, broken]) {
    const result = await open(torrent(), [service("rd", answer)]);
    assert.equal(result.ok, false);
  }
  // Not even when a caller forces it, or forgets to hand over the account.
  await open(torrent(), [service("rd", without)], true);
  await open(torrent(), [], true);
  await open(torrent({ infoHash: undefined, url: `http://127.0.0.1:11470/${HASH}/0` }), [], true);
  assert.equal(prewarmP2pStream(torrent(), { agreed: true } as never), null);
  assert.equal(await createAndListFiles(HASH, []), null);
  await torrentEngineAdd(HASH, undefined as never).catch(() => null);
  assert.deepEqual(joined(), []);
});

test("a link to a streaming server is asked of debrid first", async () => {
  fresh({ rdKey: "good" });
  const result = await open(torrent({ infoHash: undefined, url: `http://127.0.0.1:11470/${HASH}/0` }), [
    service("rd", { ok: true, data: { url: "https://rd.example/sintel.mkv", filesize: 900_000_000 } }),
  ]);
  assert.equal(result.ok && result.via, "rd");
  assert.equal(torrentHashInUrl(`http://127.0.0.1:11470/${HASH}/0`), HASH);
  assert.equal(torrentHashInUrl(`https://addon.example/resolve/rd/${HASH}/0/sintel.mkv`), null);
});

test("the yes counts for one video and isn't stored", async () => {
  fresh({ rdKey: "good" });
  gate.agreeToDirect(SINTEL, HASH.toUpperCase());
  assert.equal(gate.directAllowedFor(HASH), true);
  assert.equal(gate.directAllowedFor(OTHER), false);
  // It still takes the press itself: the same source asks debrid first again.
  await open(torrent(), [service("rd", without)]);
  assert.deepEqual(joined(), []);
  await open(torrent(), [service("rd", without)], true);
  assert.ok(joined().length > 0);
  gate.noteVideo(SINTEL);
  assert.equal(gate.directAllowedFor(HASH), true);
  gate.noteVideo(gate.videoKey({ id: "tt0903747" }, { season: 1, episode: 2 }));
  assert.equal(gate.directAllowedFor(HASH), false);
  assert.doesNotMatch(JSON.stringify({ ...localStorage }), new RegExp(HASH, "i"));
  assert.notEqual(
    gate.videoKey({ id: "tt1" }, { season: 1, episode: 1 }),
    gate.videoKey({ id: "tt1" }, { season: 1, episode: 2 }),
  );
});

test("a download's yes outlasts other videos, but not the switch or a restart", () => {
  fresh({ rdKey: "good" });
  gate.agreeToDownload(HASH.toUpperCase());
  assert.equal(gate.directAllowedFor(HASH), true);
  assert.equal(gate.directAllowedFor(OTHER), false);
  gate.noteVideo(SINTEL);
  gate.agreeToDirect(SINTEL, OTHER);
  assert.equal(gate.directAllowedFor(HASH), true);
  assert.doesNotMatch(JSON.stringify({ ...localStorage }), new RegExp(HASH, "i"));
  fresh({ rdKey: "good", neverWithoutDebrid: true });
  gate.agreeToDownload(HASH);
  assert.equal(gate.directAllowedFor(HASH), false);
  fresh({ rdKey: "good" });
  assert.equal(gate.directAllowedFor(HASH), false);
});

test("the switch hides the third button and blocks direct play", async () => {
  fresh({ rdKey: "good", neverWithoutDebrid: true });
  assert.equal(directOffered({ infoHash: HASH }, { kind: "offline" }), false);
  gate.agreeToDirect(SINTEL, HASH);
  await open(torrent(), [service("rd", without)], true);
  assert.deepEqual(joined(), []);
  fresh({ ...OLD_YES, neverWithoutDebrid: true });
  const result = await open(torrent(), [], true);
  assert.equal(shouldPreferP2pDownload(torrent(), []), false);
  assert.deepEqual(joined(), []);
  assert.ok(!result.ok);
  const stop = await debridStopOf(result as never, []);
  assert.deepEqual(stop, { kind: "no-account" });
  assert.match(text(stop!, { inVideo: false, canDirect: false }).text, /Link a debrid service/);
});

test("without a debrid account nothing changes", async () => {
  fresh();
  assert.equal(gate.needsDirectYes(), false);
  assert.equal(mayGoDirect([]), true);
  assert.equal(directTorrentAgreed(), false);
  assert.equal(shouldPreferP2pDownload(torrent(), []), true);
  const result = await open(torrent(), []);
  assert.ok(joined().length > 0);
  assert.ok(!result.ok);
  assert.equal(await debridStopOf(result as never, []), null);
  fresh(OLD_YES);
  assert.equal(directTorrentAgreed(), true);
});

const ask = (extra: object = {}) =>
  prompt.askDebridStop({
    stop: { kind: "offline", slug: "rd" },
    inVideo: true,
    canDirect: true,
    ...extra,
  } as never);
const labels = () => {
  const state = prompt.getDebridStop();
  return state.open ? prompt.debridStopButtons(state).map((b) => b.label) : null;
};

test("the buttons fit what happened", () => {
  void ask();
  assert.deepEqual(labels(), ["Try again", "Pick another source", "Play without debrid"]);
  void ask({ stop: { kind: "missing" } });
  assert.deepEqual(labels(), ["Pick another source", "Play without debrid"]);
  void ask({ canDirect: false });
  assert.deepEqual(labels(), ["Try again", "Pick another source"]);
  void ask({ saving: true });
  assert.equal(labels()?.[2], "Download without debrid");
  prompt.answerDebridStop("close");
  assert.equal(labels(), null);
});

test("it notices debrid is back and still waits for Resume", async () => {
  mock.timers.enable({ apis: ["setInterval"] });
  try {
    let answer: object = broken;
    let picked = "";
    const choice = ask({ services: [{ slug: "rd", account: async () => answer }] });
    void choice.then((c: string) => (picked = c));
    const settle = () => new Promise((done) => setImmediate(done));
    mock.timers.tick(prompt.DEBRID_RECHECK_MS);
    await settle();
    assert.equal(labels()?.[0], "Try again");
    answer = { ok: true, data: {} };
    mock.timers.tick(prompt.DEBRID_RECHECK_MS);
    await settle();
    assert.deepEqual(labels(), ["Resume", "Pick another source"]);
    assert.equal(picked, "");
    prompt.answerDebridStop("direct");
    await settle();
    assert.equal(picked, "");
    prompt.answerDebridStop("again");
    assert.equal(await choice, "again");
  } finally {
    mock.timers.reset();
  }
});

test("pressing again while debrid is down brings the dialog back, never direct", async () => {
  fresh({ rdKey: "good" });
  const stops = [{ kind: "offline" }, null];
  const choice = ask({ askAtOnce: true, tryAgain: async () => stops.shift() });
  assert.equal(labels()?.[0], "Trying again…");
  await new Promise((done) => setImmediate(done));
  assert.equal(labels()?.[0], "Try again");
  prompt.answerDebridStop("again");
  assert.equal(await choice, "again");
  assert.equal(gate.directAllowedFor(HASH), false);
});

test("a stalled video only stops when no service answers", async () => {
  assert.equal(await servicesStop([service("rd", broken), service("tb", { ok: true, data: {} })]), null);
  assert.equal((await servicesStop([service("rd", broken)]))?.kind, "offline");
});

test("the player only steps in for torrents that play through debrid", () => {
  const src = (url: string, infoHash: string | null = HASH) =>
    ({ meta: { id: "tt1", type: "movie" }, url, streamRef: { infoHash } }) as never;
  const rd = [{}];
  assert.equal(playsThroughDebrid(src("https://rd.example/a.mkv"), rd), true);
  assert.equal(playsThroughDebrid(src("https://rd.example/a.mkv"), []), false);
  assert.equal(playsThroughDebrid(src("https://cdn.example/a.mkv", null), rd), false);
  assert.equal(playsThroughDebrid(src(`http://127.0.0.1:11470/${HASH}/0`), rd), false);
});

test("automatic picks and early starts leave bare torrents alone", () => {
  const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
  assert.match(
    read("views/play-picker/use-auto-candidates.ts"),
    /!onDebrid && \(debrids\.length > 0 \|\| !engineP2pEligible\(s\)\)\) return/,
  );
  // Only the answer "direct" of the dialog gives the yes.
  const picker = read("views/play-picker/use-pick-handler.ts");
  assert.equal(picker.match(/agreeToDirect\(/g)?.length, 1);
  assert.match(picker, /if \(choice === "direct" && hash\) \{\s+agreeToDirect\(/);
});
