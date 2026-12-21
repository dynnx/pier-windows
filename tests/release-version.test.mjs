import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { releaseVersion, releaseVersionFile } from "../scripts/release-version.mjs";

// The Licenses page shows the version tools/release stamps for each target, not package.json's.
const app = new URL("..", import.meta.url);
const read = (rel) => JSON.parse(readFileSync(new URL(rel, app), "utf8")).version;

// tools/release/config.json "version.targets" (root of the repo); a copy for branches without it.
const STAMPED = {
  mac: ["app/src-tauri/tauri.mac-plus.conf.json", "app/src-tauri/tauri.macos.conf.json"],
  windows: ["app/src-tauri/tauri.windows-plus.conf.json", "app/src-tauri/tauri.windows.conf.json"],
  googletv: ["app/src-tauri/tauri.android.conf.json", "app/package.json"],
  server: ["server/package.json"],
};
const config = new URL("../../tools/release/config.json", import.meta.url);
const stamped = existsSync(config)
  ? JSON.parse(readFileSync(config, "utf8")).version.targets.reduce((all, t) => {
      (all[t.app] ??= []).push(...t.file);
      return all;
    }, {})
  : STAMPED;

const TARGETS = [
  ["mac", { platform: "darwin" }],
  ["windows", { platform: "win32" }],
  ["googletv", { android: true }],
  ["server", { server: true }],
];

test("each target reads a file tools/release stamps for it", () => {
  for (const [app, opts] of TARGETS) {
    const file = `app/${releaseVersionFile(opts)}`.replace("app/../", "");
    assert.ok(stamped[app]?.includes(file), `${app}: ${file} is not stamped`);
  }
});

test("the version comes from that file", () => {
  for (const [, opts] of TARGETS.filter(([app]) => app !== "server")) {
    assert.equal(releaseVersion({ ...opts, env: {} }), read(releaseVersionFile(opts)));
  }
  if (existsSync(new URL("../server/package.json", app)))
    assert.equal(releaseVersion({ server: true, env: {} }), read("../server/package.json"));
});

test("a desktop build script's stamped version wins; Google TV and server ignore it", () => {
  const env = { VITE_HARBOR_PLUS_VERSION: "9.8.7" };
  assert.equal(releaseVersion({ platform: "darwin", env }), "9.8.7");
  assert.equal(releaseVersion({ platform: "win32", env }), "9.8.7");
  assert.equal(releaseVersion({ android: true, env }), read("src-tauri/tauri.android.conf.json"));
});

test("without the stamped file it falls back to package.json", () => {
  const empty = new URL("./fixtures/release-version-app/", import.meta.url);
  assert.equal(releaseVersion({ server: true, env: {}, app: empty.pathname }), "0.0.1");
});

test("the Licenses page shows the release version", () => {
  const src = readFileSync(new URL("src/views/settings/licenses-panel.tsx", app), "utf8");
  assert.match(src, /hset-attr-version">\{RELEASE_VERSION\}/);
});
