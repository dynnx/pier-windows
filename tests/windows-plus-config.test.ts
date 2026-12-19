import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const conf = JSON.parse(read("src-tauri/tauri.windows-plus.conf.json"));
const hooks = read("src-tauri/installer/pier-hooks.nsh");
const PLUS = "io.github.dynnx.harborplus";

test("Pier for Windows has its own ID, name, program and update address", () => {
  assert.equal(conf.identifier, PLUS);
  assert.equal(conf.productName, "Pier");
  assert.equal(conf.mainBinaryName, "Pier");
  assert.deepEqual(conf.bundle.targets, ["nsis"]);
  assert.equal(conf.bundle.windows.nsis.installMode, "currentUser");
  assert.equal(conf.bundle.windows.nsis.installerHooks, "installer/pier-hooks.nsh");
  assert.deepEqual(conf.plugins.updater.endpoints, [
    "https://github.com/dynnx/pier-windows/releases/latest/download/latest.json",
  ]);
  const mac = JSON.parse(read("src-tauri/tauri.mac-plus.conf.json"));
  assert.equal(conf.plugins.updater.pubkey, mac.plugins.updater.pubkey);
  const native = read("src-tauri/src/plus_update.rs");
  assert.match(
    native,
    /#\[cfg\(not\(windows\)\)\]\nconst REPO_DOWNLOADS: &str = "[^"]*\/pier-mac\//,
  );
  assert.match(native, /#\[cfg\(windows\)\]\nconst REPO_DOWNLOADS: &str = "[^"]*\/pier-windows\//);
  const build = read("scripts/windows-build.ps1");
  assert.match(build, /\$env:VITE_HARBOR_PLUS = '1'/);
  assert.match(build, /\$env:VITE_HARBOR_PLUS_REPO = 'dynnx\/pier-windows'/);
});

// installer/ (Shipyard) is the official app's setup: its uninstaller deletes app.harbor's data.
test("removing Pier never touches an official Harbor", () => {
  for (const path of [
    "src-tauri/tauri.windows-plus.conf.json",
    "src-tauri/installer/pier-hooks.nsh",
  ]) {
    assert.doesNotMatch(read(path), /app\.harbor|harbor\.exe|HarborVideo|Shipyard/i, path);
  }
  assert.doesNotMatch(read("scripts/windows-build.ps1"), /shipyard|installer\\src-tauri/i);
  // Every registry key and folder the hooks delete names Pier's ID, type or folder, or is a link
  // that was just compared with this copy's program.
  for (const line of hooks.split("\n").filter((text) => /^\s*(DeleteRegKey|RMDir)/.test(text))) {
    assert.match(
      line,
      /\$INSTDIR|\$\{BUNDLEID\}|\/ifempty HKCU "Software\\Classes\\\.\$\{EXT\}"|"Software\\Classes\\(\$\{SCHEME\}|stremio)"/,
      line,
    );
  }
});

test("the setup puts back every file type it takes", () => {
  const [types] = conf.bundle.fileAssociations;
  assert.equal(types.name, "PierVideo");
  assert.ok(hooks.includes(`"\${BUNDLEID}" == "${PLUS}"`));
  const restored = [...hooks.matchAll(/insertmacro PierRestoreVideoType "(\w+)"/g)].map(
    (m) => m[1],
  );
  assert.deepEqual(restored.sort(), [...types.ext].sort());
});
