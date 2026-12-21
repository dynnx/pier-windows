import type { ServerImages } from "./image";
import type { PageRemote } from "./phone-remote";
import { pageOffInBrowser, settingOffInBrowser } from "@/lib/web/unavailable";

/** One call for an add-on. The server only lets it reach public addresses, at every redirect. */
export type AddonRequest = {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: BodyInit | null;
  redirect?: RequestRedirect;
  timeoutMs: number;
  /** The most bytes an answer may have. */
  limit: number;
  signal?: AbortSignal | null;
};
export type AddonAnswer = {
  status: number;
  ok: boolean;
  /** Lower-case names. Several cookies are one line each, under "set-cookie". */
  headers: Record<string, string>;
  url: string;
  bytes: Uint8Array<ArrayBuffer>;
};
export type AddonFetch = (request: AddonRequest) => Promise<AddonAnswer>;

/** Play torrents, record live TV, and keep videos, chapters and books on its own disk. */
export type ServerCan = { torrents: boolean; recordings: boolean; saved: boolean };

/**
 * Harbor Server: the web app opened in a browser, with a small server of the owner's behind it.
 * `boot.ts` fills this in before the app starts, so it is missing in every other build.
 */
export type HarborServer = {
  /** This page, so the server does not send a page its own changes back. */
  page: string;
  version: string;
  ffmpeg: boolean;
  /** What this server may do besides showing the app. An older server does not say, so: nothing. */
  can?: ServerCan;
  /** Read from the global by the picture code, so it needs nothing of the server version itself. */
  images?: ServerImages;
  /** How everything an add-on asks for leaves this page. */
  addonFetch?: AddonFetch;
  /** Carries an iPhone's remote between this page and the server. */
  remote?: PageRemote;
};

declare global {
  var __HARBOR_SERVER__: HarborServer | undefined;
}

export function harborServer(): HarborServer | null {
  return (typeof window !== "undefined" && window.__HARBOR_SERVER__) || null;
}

/** True in the server version when its owner left this on. */
export function serverCan(what: keyof ServerCan): boolean {
  return harborServer()?.can?.[what] === true;
}

/** A call to our own server. The header is what another site can't add. */
export async function callServer<T>(path: string, body?: unknown, init?: RequestInit): Promise<T> {
  const answer = await window.fetch(path, {
    method: body === undefined ? "GET" : "POST",
    ...init,
    headers: {
      "x-harbor": "1",
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  if (answer.status === 401) {
    toSignIn();
    throw new Error("Sign in again.");
  }
  const value = (await answer.json().catch(() => ({}))) as T & { error?: string };
  if (!answer.ok) throw new Error(value.error || "The server did not answer.");
  return value;
}

export function toSignIn(): void {
  window.location.replace("/login");
}

/** The server turns several audio tracks into a list this browser can switch between. */
export function serverHasAudioChoice(snap: { audioTracks: unknown[] }): boolean {
  return harborServer() != null && snap.audioTracks.length > 1;
}

/**
 * Settings that need the installed app: saving files, the mpv player and its shaders, torrents,
 * casting, and the remotes this app serves itself. Named as "section" or "section.tab"; "anime" is the anime picture quality.
 */
const NEEDS_THE_APP = new Set([
  "downloads",
  "mpv",
  "shaders",
  "anime",
  "remotes#Pier on other devices",
  "remotes#Phone remote",
  "remotes#Manga reader remote",
  "tv",
  "player.engine",
  "storage.video",
]);

const ON_WITH_TORRENTS = new Set(["p2p", "p2p.engine", "p2p#Power tools & diagnostics"]);

export function offOnServer(id: string): boolean {
  if (settingOffInBrowser(id)) return true;
  // The server has its own torrent engine. Its cache and its folder are set where the server runs.
  if (harborServer() != null && id.startsWith("p2p"))
    return !(serverCan("torrents") && ON_WITH_TORRENTS.has(id));
  return harborServer() != null && NEEDS_THE_APP.has(id);
}

/** The same for a page in the menu (Pier in a browser leaves out more: src/lib/web/unavailable.ts). Its names are not those of the settings: "anime" is fine here.
 * Games and Music run on the computer itself, so the install features also leave them out. */
export function pageOffOnServer(id: string): boolean {
  if (pageOffInBrowser(id)) return true;
  if (id === "downloads" && (serverCan("saved") || serverCan("recordings"))) return false;
  return harborServer() != null && (id === "downloads" || id === "games" || id === "music");
}
