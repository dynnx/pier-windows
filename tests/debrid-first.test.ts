// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import assert from "node:assert/strict";
// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import { readFileSync } from "node:fs";
// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import test from "node:test";
import "./_localstorage-stub.ts";

const engineCalls: string[] = [];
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

const { mayGoDirect } = await import("../src/lib/torrent/stremio-stream.ts");
const { resolveStream, shouldPreferP2pDownload } = await import("../src/lib/streams/resolve.ts");
const { prewarmP2pStream } = await import("../src/lib/streams/p2p-prewarm.ts");

const HASH = "08ada5a7a6183aae1e09d831df6748d566095a10";
const torrent = (extra: object = {}) =>
  ({ infoHash: HASH, name: "Sintel 1080p", cached: {}, seeders: 50, sources: [], ...extra }) as never;
const asked: string[] = [];
const service = (slug: string, has: boolean) =>
  ({
    slug,
    playableUrl: async () => {
      asked.push(slug);
      return has
        ? { ok: true, data: { url: `https://${slug}.example/sintel.mkv`, filesize: 900_000_000 } }
        : { ok: false, code: "not-cached", status: 0 };
    },
  }) as never;
const open = (stream: never, services: never[], direct?: boolean) =>
  resolveStream(stream, services, new AbortController().signal, true, false, undefined, direct, false);
const fresh = (settings?: object) => {
  localStorage.clear();
  asked.length = 0;
  engineCalls.length = 0;
  if (settings) save(settings);
};

test("a picked torrent plays through debrid and the torrent engine never starts", async () => {
  for (const name of ["Sintel 1080p", "[RD download] Sintel", "Sintel uncached"]) {
    fresh({ p2pAutoConsent: true });
    const result = await open(torrent({ name }), [service("rd", true)]);
    assert.equal(result.ok && result.via, "rd", name);
    assert.deepEqual(engineCalls, [], name);
  }
});

test("a download link that only queues on debrid goes to the connected account", async () => {
  fresh();
  const result = await open(
    torrent({ name: "[RD download] Sintel", url: "https://addon.example/notice.mp4" }),
    [service("rd", true)],
  );
  assert.equal(result.ok && result.via, "rd");
});

test("the service that has it goes first, and the next one is tried after a miss", async () => {
  fresh();
  let result = await open(torrent({ cached: { tb: true } }), [service("rd", true), service("tb", true)]);
  assert.equal(result.ok && result.via, "tb");
  assert.deepEqual(asked, ["tb"]);
  fresh();
  result = await open(torrent(), [service("rd", false), service("tb", true)]);
  assert.equal(result.ok && result.via, "tb");
  assert.deepEqual(asked, ["rd", "tb"]);
});

test("what debrid lacks goes nowhere without a yes", async () => {
  fresh();
  const result = await open(torrent(), [service("rd", false)]);
  assert.equal(result.ok, false);
  assert.equal(!result.ok && result.code, "not-cached");
  assert.deepEqual(engineCalls, []);
});

test("a lasting yes from before doesn't go around debrid", async () => {
  fresh({ p2pAutoConsent: true, rdKey: "good" });
  const result = await open(torrent(), [service("rd", false)]);
  assert.deepEqual(asked, ["rd"]);
  assert.equal(result.ok, false);
  assert.deepEqual(engineCalls, []);
});

test("a download keeps to debrid, and nothing starts early without a yes", () => {
  fresh();
  assert.equal(shouldPreferP2pDownload(torrent(), [service("rd", true)]), false);
  assert.equal(shouldPreferP2pDownload(torrent(), []), true);
  assert.equal(prewarmP2pStream(torrent()), null);
  assert.deepEqual(engineCalls, []);
});

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const save = (settings: object) =>
  localStorage.setItem("harbor.settings", JSON.stringify(settings));

test("with a debrid account nothing goes direct by itself", () => {
  localStorage.clear();
  try {
    assert.equal(mayGoDirect([{ slug: "rd" }]), false);
    assert.equal(mayGoDirect([]), true);
  } finally {
    localStorage.clear();
  }
});

test("the saved yes and the torrents-only choice don't count with debrid", () => {
  for (const settings of [{ p2pAutoConsent: true }, { streamMode: "p2p" }]) {
    fresh({ ...settings, rdKey: "good" });
    assert.equal(mayGoDirect([{ slug: "rd" }]), false);
  }
  fresh({ p2pAutoConsent: false, streamMode: "both" });
  assert.equal(mayGoDirect([{ slug: "rd" }]), false);
});

test("debrid is asked before any direct connection", () => {
  const source = read("lib/streams/resolve.ts");
  const services = source.indexOf("for (const d of sorted)");
  const engines = [...source.matchAll(/await tryTorrentEngine\(/g)].map((m) => m.index ?? 0);
  const body = source.slice(0, services);
  const afterDebridCheck = body.slice(body.indexOf("const sorted = sortDebridsForStream"));
  assert.ok(services > 0 && engines.length > 0);
  assert.doesNotMatch(afterDebridCheck, /tryTorrentEngine/);
});

test("downloads and early starts keep off the direct connection while debrid is there", () => {
  assert.match(
    read("lib/streams/resolve.ts"),
    /debrids\.length === 0 && isP2pStream\(stream\) && engineP2pEligible\(stream\)/,
  );
  assert.match(
    read("lib/download/season-download.ts"),
    /stream\.infoHash && debrids\.length === 0 && localTorrentAllowed\(\)/,
  );
  assert.match(
    read("lib/streams/p2p-prewarm.ts"),
    /!options\?\.agreed && !directTorrentAgreed\(\)\) return null/,
  );
  assert.doesNotMatch(read("views/play-picker/p2p-confirm-modal.tsx"), /prewarm/i);
});

test("automatic play asks Real-Debrid and AllDebrid, which tell nothing beforehand", async () => {
  const { debridMayHold } = await import("../src/views/play-picker/picker-utils.ts");
  const services = (...slugs: string[]) => slugs.map((slug) => ({ slug })) as never;
  assert.equal(debridMayHold(torrent(), services("rd")), true);
  assert.equal(debridMayHold(torrent(), services("tb", "ad")), true);
  assert.equal(debridMayHold(torrent(), services("tb", "pm", "dl")), false);
  assert.equal(debridMayHold(torrent({ name: "[RD download] Sintel" }), services("rd")), false);
  assert.equal(debridMayHold(torrent({ infoHash: undefined }), services("rd")), false);
  assert.equal(debridMayHold(torrent(), []), false);
});
