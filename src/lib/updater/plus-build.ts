/**
 * Harbor Plus, this fork's own Mac and Windows builds, updates from its own GitHub instead of
 * upstream Harbor. scripts/mac-build.sh and scripts/windows-build.ps1 set these at build time;
 * every other build leaves them unset.
 */
const env = import.meta.env as Record<string, string | undefined> | undefined;

export const IS_HARBOR_PLUS = env?.VITE_HARBOR_PLUS === "1";

/** The full Harbor Plus version, `-beta.N` included (`version` in tauri.<mac|windows>-plus.conf.json). */
export const PLUS_VERSION = (IS_HARBOR_PLUS && env?.VITE_HARBOR_PLUS_VERSION) || "";

/** Where this build's releases live. Only the Windows build names its own. */
export const PLUS_REPOSITORY = env?.VITE_HARBOR_PLUS_REPO || "dynnx/pier-mac";
