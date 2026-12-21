import { isPierWeb } from "./flag";

// Pier in a browser has neither the installed app nor Pier Server behind it, so it leaves out what
// needs one of them, or what a browser page can't reach on its own (sites that refuse browser
// calls, files and servers on the computer). Plays come through debrid only (direct-gate.ts).

/** Menu pages, by nav item id. */
const PAGES = new Set([
  "downloads",
  "games",
  "music",
  "subling",
  "live",
  "vod",
  "video-sites",
  "plugins",
]);

/** Settings, named as "section" or "section.tab" like offOnServer. */
const SETTINGS = new Set([
  "downloads",
  "mpv",
  "shaders",
  "anime",
  "p2p",
  "plugins",
  "plugins.video-sites",
  "remotes",
  "tv",
  "updates",
  "player.engine",
  "storage.video",
  "streaming.engine",
  "streaming.server",
  "streaming.home-servers",
  "subtitles.subling",
  "theme.window",
]);

/** Library tabs: folders on the computer, and media servers that rarely allow browser calls. */
const LIBRARY_TABS = new Set(["local", "media-servers", "mediaServers"]);

export function pageOffInBrowser(id: string): boolean {
  return isPierWeb() && PAGES.has(id);
}

export function settingOffInBrowser(id: string): boolean {
  if (!isPierWeb()) return false;
  if (SETTINGS.has(id)) return true;
  const section = id.split(/[.#]/)[0];
  return section !== id && SETTINGS.has(section);
}

export function libraryTabOffInBrowser(id: string): boolean {
  return isPierWeb() && LIBRARY_TABS.has(id);
}
