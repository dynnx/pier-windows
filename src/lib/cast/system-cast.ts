// Casting the page's own <video> through the system or browser device pickers:
// AirPlay (Safari and WKWebView, which includes AirPlay 2 TVs and Apple TVs that
// ask for a code) and Google Cast (Chrome's Remote Playback API). These need no
// desktop backend, so they are what the browser version has, and on the Mac they
// reach the AirPlay 2 receivers Harbor's own scan cannot pair with.

import type { PlayerCapabilities } from "@/lib/player/bridge";

/** Where the player runs, as far as casting cares. */
export type CastEnv = {
  /** A browser, Harbor Server included: no Tauri backend. */
  web: boolean;
  /** Harbor on Google TV: Tauri, but cast.rs, dlna.rs and roku.rs are desktop-only. */
  android: boolean;
  macos: boolean;
  /** Pier for Windows: its own scan, but no AirPlay picker from the system behind it. */
  windows?: boolean;
  /** Pier Server is behind this page: it finds the TVs and talks to them itself. */
  server?: boolean;
};

type RemotePlayback = {
  state?: string;
  prompt: () => Promise<void>;
  watchAvailability?: (cb: (available: boolean) => void) => Promise<number>;
  cancelWatchAvailability?: (id?: number) => Promise<void>;
};

/** The parts of a <video> the pickers use; a fake element (ExoPlayer's) has neither. */
export type PickerVideo = {
  webkitShowPlaybackTargetPicker?: () => void;
  remote?: RemotePlayback;
  disableRemotePlayback?: boolean;
};

export function systemPickers(video: PickerVideo | null | undefined): {
  airplay: boolean;
  googleCast: boolean;
} {
  if (!video) return { airplay: false, googleCast: false };
  return {
    airplay: typeof video.webkitShowPlaybackTargetPicker === "function",
    googleCast:
      !video.disableRemotePlayback &&
      video.remote != null &&
      typeof video.remote.prompt === "function",
  };
}

/** Harbor's own device scan (Chromecast, DLNA, Roku, AirPlay 1) runs in the desktop backend only. */
export function castNetworkScan(env: CastEnv): boolean {
  return env.server === true || (!env.web && !env.android);
}

/**
 * Said in the cast menu where the device scan cannot run, or where it misses devices.
 * hasVideoElement is passed by the Google TV app's callers; Mac/Windows answer without it.
 */
export function castMenuNote(env: CastEnv, _hasVideoElement?: boolean): string | null {
  if (env.server) return null;
  if (env.web) {
    return "A browser can't scan for Roku or DLNA TVs. Use AirPlay in Safari or Google Cast in Chrome, or the Pier app on a computer for every kind of TV.";
  }
  if (env.android) {
    return "On Google TV, Chromecast, Roku and DLNA TVs are in the TV player's menu, under Cast to another screen.";
  }
  // The AirPlay row above the list covers the Apple TVs the scan can't reach.
  if (env.windows) {
    return "Apple TVs and AirPlay 2 TVs that ask for a code aren't listed here: Windows has no AirPlay. Use a Chromecast, Roku or DLNA TV, or Pier on the Apple TV.";
  }
  return null;
}

/** What the Mac has to know about a video before AirPlay can have it. */
export type AirPlaySource = {
  url: string;
  headers?: Record<string, string>;
  forAirPlay?: boolean;
  streamRef?: { resolvedFilename?: string | null };
};

const NOT_FOR_AIRPLAY = /^(mkv|webm|avi|wmv|flv|ts|m2ts|mts|mpe?g|mpd|vob|iso|rmvb|ogm|ogg|opus)$/;
const KNOWN_TYPE = /\.([a-z0-9]{2,5})$/;

/** The type in the file's name, or in the link. Null when neither tells. */
function fileType(src: AirPlaySource): string | null {
  const link = src.url.toLowerCase().split(/[?#]/)[0];
  if (link.endsWith(".m3u8") || src.url.toLowerCase().includes("m3u8")) return "m3u8";
  const named = KNOWN_TYPE.exec(src.streamRef?.resolvedFilename?.toLowerCase() ?? "");
  return (named ?? KNOWN_TYPE.exec(link.slice(link.lastIndexOf("/") + 1)))?.[1] ?? null;
}

/** An HLS stream in Pier's player is put together on this Mac, so AirPlay gets only its sound. */
export function needsAirPlayPlayer(src: AirPlaySource, hasVideoElement: boolean): boolean {
  return !src.forAirPlay && (!hasVideoElement || fileType(src) === "m3u8");
}

/** Why AirPlay can't have this video; null when it can be tried. The TV opens the link itself. */
export function airPlayProblem(src: AirPlaySource): string | null {
  if (!/^https?:/i.test(src.url) || /^https?:\/\/(127\.|localhost|\[::1\])/i.test(src.url)) {
    return "AirPlay can't send this video: it comes from this Mac, and the TV has to open the link itself.";
  }
  if (Object.keys(src.headers ?? {}).length > 0) {
    return "AirPlay can't send this video: its link only opens inside Pier. Pick another source.";
  }
  const type = fileType(src);
  if (type && NOT_FOR_AIRPLAY.test(type)) {
    return "AirPlay can't play this kind of file. Pick an MP4 source, a TV from this list, or use Screen Mirroring in Control Center.";
  }
  return null;
}

/** Whether another Harbor can be found from here, and if not, what to say instead. */
export function harborsNote(env: CastEnv, linkAvailable: boolean): string | null {
  if (linkAvailable || env.server) return null;
  if (env.web) {
    return "A browser can't look for other Pier apps on your Wi-Fi. To play on an Apple TV or Google TV Pier, send it from the Pier app on your iPhone or computer.";
  }
  return null;
}

/** The browser's own casting, for the html5 player's capabilities. */
export function browserCastCaps(web: boolean): { airplay: boolean; googleCast: boolean } {
  const airplay =
    typeof window !== "undefined" &&
    typeof (window as { WebKitPlaybackTargetAvailabilityEvent?: unknown })
      .WebKitPlaybackTargetAvailabilityEvent !== "undefined";
  // WebView2 and Android's WebView carry the API but have no Cast picker behind it.
  const googleCast =
    web && typeof HTMLMediaElement !== "undefined" && "remote" in HTMLMediaElement.prototype;
  return { airplay, googleCast };
}

/** The transport's cast button: on, or off with the reason in its tooltip. */
export function castButtonState(
  caps: Pick<PlayerCapabilities, "airplay" | "chromecast" | "external">,
  env: CastEnv,
): { enabled: boolean; reason: string } {
  if (env.server || caps.airplay || caps.chromecast) return { enabled: true, reason: "Cast to a device" };
  if (env.android) {
    return {
      enabled: false,
      reason: "On Google TV, use Cast to another screen in the TV player's menu.",
    };
  }
  if (env.web) {
    return {
      enabled: false,
      reason: "This browser can't cast. Use Safari for AirPlay or Chrome for Google Cast.",
    };
  }
  return { enabled: false, reason: "Casting comes with the mpv backend" };
}

/** What to say when Chrome's picker refuses; null when the user only closed it. */
export function remotePromptProblem(error: unknown): string | null {
  const name = error && typeof error === "object" ? (error as { name?: unknown }).name : undefined;
  if (name === "AbortError" || name === "NotAllowedError") return null;
  if (name === "NotFoundError") {
    return "No Google Cast device answered. Make sure it's on and on the same Wi-Fi.";
  }
  if (name === "NotSupportedError") {
    return "This stream can't be sent with Chrome's picker. Use Chrome's menu, Cast, then Cast tab.";
  }
  return "Couldn't start Google Cast.";
}
