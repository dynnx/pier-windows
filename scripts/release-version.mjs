// The version people see for this build, read from the file tools/release stamps for its target
// (tools/release/config.json "version.targets"): Mac tauri.mac-plus.conf.json, Windows
// tauri.windows-plus.conf.json, Google TV tauri.android.conf.json, server server/package.json.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Which stamped file holds this build's version, relative to app/. */
export function releaseVersionFile({ android = false, server = false, platform = process.platform } = {}) {
  if (android) return "src-tauri/tauri.android.conf.json";
  if (server) return "../server/package.json";
  return platform === "win32" || platform === "windows"
    ? "src-tauri/tauri.windows-plus.conf.json"
    : "src-tauri/tauri.mac-plus.conf.json";
}

/**
 * The release version for a build. A desktop build script that already read its stamped file
 * passes it as VITE_HARBOR_PLUS_VERSION (scripts/mac-build.sh, windows-web.sh, windows-build.ps1),
 * which also says which desktop it is for when built on another machine.
 */
export function releaseVersion({ android = false, server = false, platform = process.platform, env = process.env, app = APP } = {}) {
  if (!android && !server && env.VITE_HARBOR_PLUS_VERSION) return env.VITE_HARBOR_PLUS_VERSION;
  const file = join(app, releaseVersionFile({ android, server, platform }));
  if (existsSync(file)) {
    const version = JSON.parse(readFileSync(file, "utf8")).version;
    if (typeof version === "string" && version) return version;
  }
  return JSON.parse(readFileSync(join(app, "package.json"), "utf8")).version;
}
