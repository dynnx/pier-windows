import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { fromSaved } from "../src/lib/download/saved-download.ts";
import { offOnServer, pageOffOnServer, serverCan } from "../src/lib/server/info.ts";
import { isSavedUrl, savedPageUrl, savedUrl, type SavedItem } from "../src/lib/server/saved.ts";
import { magnetWithTrackers, parseServerTorrentUrl } from "../src/lib/torrent/server-engine.ts";

Reflect.set(globalThis, "window", globalThis);
const server = (can?: Record<string, boolean>) =>
  Object.assign(globalThis, { __HARBOR_SERVER__: { can } });
afterEach(() => Reflect.deleteProperty(globalThis, "__HARBOR_SERVER__"));

const item = (next: Partial<SavedItem> = {}): SavedItem => ({
  id: "one",
  kind: "video",
  metaId: "tt1",
  title: "Sintel",
  subtitle: null,
  poster: "https://fixture.invalid/poster.jpg",
  hasPoster: false,
  season: null,
  episode: null,
  streamLabel: null,
  status: "queued",
  receivedBytes: 0,
  totalBytes: null,
  ratio: 0,
  bytesPerSec: 5,
  etaSeconds: null,
  error: null,
  startedAt: 1,
  doneAt: null,
  url: null,
  format: null,
  author: null,
  mangaId: null,
  chapterId: null,
  chapter: null,
  done: 0,
  total: 0,
  extra: null,
  ...next,
});

test("a waiting file is a download that has not begun", () => {
  const row = fromSaved(item());
  assert.equal(row.status, "downloading");
  assert.equal(row.phaseLabel, "Queued");
  assert.equal(row.bytesPerSec, 0);
  assert.equal(row.path, "saved://one");
  assert.equal(row.poster, "https://fixture.invalid/poster.jpg");
});

test("a finished file is full, and its cover comes from the server", () => {
  const row = fromSaved(item({ status: "done", ratio: 0.4, hasPoster: true }));
  assert.equal(row.ratio, 1);
  assert.equal(row.poster, "/files/saved/one/poster");
});

test("a book can't be paused and opens in the reader", () => {
  const row = fromSaved(item({ kind: "ebook", format: "epub", extra: { summary: "A book" } }));
  assert.equal(row.kind, "ebook");
  assert.equal(row.canPause, false);
  assert.equal(row.streamLabel, "EPUB");
  assert.equal(row.summary, "A book");
});

test("saved names and page addresses", () => {
  assert.equal(isSavedUrl(savedUrl("one")), true);
  assert.equal(isSavedUrl("https://fixture.invalid/one"), false);
  assert.equal(savedPageUrl("a b", 3), "/files/saved/a%20b/page/3");
});

test("a torrent on the server is a hash and a file", () => {
  const hash = "A".repeat(40);
  assert.deepEqual(parseServerTorrentUrl(`torrent://${hash}/2`), {
    infoHash: hash.toLowerCase(),
    fileIdx: 2,
  });
  assert.equal(parseServerTorrentUrl("torrent://nope/2"), null);
});

test("each tracker is in the magnet once", () => {
  const tracker = "udp://tracker.fixture.invalid:80";
  const magnet = `magnet:?xt=urn:btih:abc&tr=${encodeURIComponent(tracker)}`;
  assert.equal(magnetWithTrackers(magnet, [`tracker:${tracker}`, ""]), magnet);
  const more = magnetWithTrackers(magnet, ["udp://other.fixture.invalid:80"]);
  assert.equal(more.match(/[?&]tr=/g)?.length, 2);
});

test("only what the owner left on is offered", () => {
  assert.equal(serverCan("saved"), false);
  server();
  assert.equal(serverCan("torrents"), false);
  assert.equal(pageOffOnServer("downloads"), true);
  assert.equal(offOnServer("p2p"), true);
  server({ torrents: true, recordings: true, saved: false });
  assert.equal(pageOffOnServer("downloads"), false);
  assert.equal(pageOffOnServer("games"), true);
  assert.equal(offOnServer("p2p"), false);
  server({ torrents: false, recordings: false, saved: false });
  assert.equal(pageOffOnServer("downloads"), true);
});
