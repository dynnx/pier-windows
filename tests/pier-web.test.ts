// Pier in a browser (`vite build --mode web`): debrid only, and pictures found under a sub-folder.
import assert from "node:assert/strict";
import test from "node:test";
import "./_localstorage-stub.ts";

(globalThis as unknown as { window: unknown }).window = Object.assign(globalThis, {
  __PIER_WEB__: { version: "test", base: "/" },
  addEventListener() {},
  removeEventListener() {},
});

const { isPierWeb } = await import("../src/lib/web/flag.ts");
const gate = await import("../src/lib/torrent/direct-gate.ts");
const { debridStopText } = await import("../src/lib/debrid/stopped.ts");
const { debridStopOf } = await import("../src/lib/debrid/stop-flow.ts");
const { isBrowserPath, OPFS_MANGA_ROOT } = await import("../src/lib/web/local-files.ts");

test("the browser version never plays a torrent without debrid", async () => {
  assert.equal(isPierWeb(), true);
  assert.equal(gate.neverWithoutDebrid(), true);
  const stop = await debridStopOf({ code: gate.DEBRID_ONLY } as never, []);
  assert.deepEqual(stop, { kind: "no-account" });
  const text = debridStopText(stop!, { inVideo: false, canDirect: false }, (s) => s);
  assert.match(text.text, /browser plays through debrid only/);
});

test("manga files kept in the browser have their own paths", () => {
  assert.equal(isBrowserPath(`${OPFS_MANGA_ROOT}/Title/1.cbz`), true);
  assert.equal(isBrowserPath("/Users/me/Manga"), false);
});

test("manga kept in the browser asks no site for an icon", async () => {
  const { JSDOM } = await import("jsdom");
  const dom = new JSDOM("<!doctype html>", { url: "https://fixture.invalid" });
  Object.assign(globalThis, { document: dom.window.document });
  const { sourceIconUrl } = await import("../src/lib/manga/sources.ts");
  const local = { id: "l", kind: "local", name: "Manga files", baseUrl: OPFS_MANGA_ROOT };
  assert.equal(sourceIconUrl(local as never), undefined);
  const site = { id: "s", kind: "html", name: "Site", baseUrl: "https://example.org/manga" };
  assert.equal(sourceIconUrl(site as never), "https://example.org/favicon.ico");
});

test("under a sub-folder, the public folder's files get the folder in front", async () => {
  process.env.PIER_WEB_BASE = "/pier/app";
  const { pierWebBuild } = await import("../vite.web.ts");
  const plugin = pierWebBuild({ version: "1", build: "1" });
  const transform = plugin.transform as (code: string, id: string) => { code: string } | null;
  const out = transform.call(
    {},
    'a("/avatars/x.png"); b(`/sports/${y}`); c("/api/state"); d("/favicon.png")',
    "/x/src/a.tsx",
  );
  assert.equal(
    out?.code,
    'a("/pier/app/avatars/x.png"); b(`/pier/app/sports/${y}`); c("/api/state"); d("/pier/app/favicon.png")',
  );
  assert.equal(transform.call({}, '"/avatars/x.png"', "/x/node_modules/a.js"), null);
});

test("the browser version leaves out what needs the app or a server", async () => {
  const { offOnServer, pageOffOnServer } = await import("../src/lib/server/info.ts");
  const { libraryTabOffInBrowser } = await import("../src/lib/web/unavailable.ts");
  for (const page of ["downloads", "music", "games", "subling", "live", "vod", "plugins"])
    assert.equal(pageOffOnServer(page), true, page);
  for (const page of ["home", "movies", "anime", "manga", "ebook", "discover", "addons"])
    assert.equal(pageOffOnServer(page), false, page);
  for (const id of ["p2p", "p2p.engine", "mpv", "updates", "streaming.engine", "subtitles.subling"])
    assert.equal(offOnServer(id), true, id);
  for (const id of ["streaming", "streaming.services", "subtitles.look", "hotkeys", "controllers"])
    assert.equal(offOnServer(id), false, id);
  assert.equal(libraryTabOffInBrowser("local"), true);
  assert.equal(libraryTabOffInBrowser("watchlist"), false);
});
