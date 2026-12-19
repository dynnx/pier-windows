import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

// Loads the real modules with Windows Pier's build flags, without a bundler.
function load(name: string, env: Record<string, string>, cache = new Map<string, object>()): any {
  if (cache.has(name)) return cache.get(name);
  const source = readFileSync(new URL(`../src/lib/updater/${name}.ts`, import.meta.url), "utf8");
  const code = ts
    .transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    })
    .outputText.replaceAll("import.meta.env", "__env");
  const exports = {};
  cache.set(name, exports);
  new Function("exports", "require", "__env", code)(
    exports,
    (id: string) => load(id.replace("./", ""), env, cache),
    env,
  );
  return exports;
}

const PIER = { VITE_HARBOR_PLUS: "1", VITE_HARBOR_PLUS_REPO: "dynnx/pier-windows" };
const probe = {
  supported: true,
  managed: true,
  installDir: "C:\\Pier",
  payloadVersion: 1,
  platformKey: "windows-x86_64",
};
const manifest = (repo: string) => ({
  platforms: {
    "windows-x86_64": {
      signature: "sig",
      url: `https://github.com/${repo}/releases/download/v1.5.0/Pier-Setup.exe`,
    },
  },
  installer: {
    "windows-x86_64": {
      signature: "sig",
      payloadVersion: 1_005_000,
      url: `https://github.com/${repo}/releases/download/v1.5.0/Pier-Setup.exe`,
    },
  },
});

test("Pier on Windows installs its own setup in place and never hands off to Shipyard", () => {
  const { readLatestRelease } = load("latest-release", PIER);
  const release = readLatestRelease(manifest("dynnx/pier-windows"), "1.5.0", null, probe);
  assert.equal(release.inPlace, true);
  assert.equal(release.handoff, null);
  assert.match(release.url, /pier-windows\/releases\/download\/v1\.5\.0\/Pier-Setup\.exe$/);
});

test("Pier on Windows does not trust a download from another repo", () => {
  const { readLatestRelease } = load("latest-release", PIER);
  assert.equal(readLatestRelease(manifest("dynnx/pier-mac"), "1.5.0", null, probe).url, null);
});

test("the Mac build keeps its repo and Harbor on Windows keeps Shipyard", () => {
  assert.equal(
    load("release-links", { VITE_HARBOR_PLUS: "1" }).GITHUB_REPOSITORY,
    "dynnx/pier-mac",
  );
  const { readLatestRelease } = load("latest-release", {});
  const release = readLatestRelease(manifest("HarborCommunity/Harbor"), "1.5.0", null, probe);
  assert.equal(release.inPlace, false);
  assert.ok(release.handoff);
});

test("an older Pier version is downloaded, not run through Shipyard", () => {
  const { installerMode } = load("installer-plan", PIER);
  const entry = { version: "1.4.1", win: "https://x/Pier-Setup.exe", winSig: "https://x/s.sig" };
  assert.equal(installerMode(entry, { tauri: true, windows: true, mac: false }), "download");
});
