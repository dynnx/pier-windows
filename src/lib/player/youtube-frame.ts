import { t } from "@/lib/i18n";
import {
  initialPlayerSnapshot,
  type PlayerBridge,
  type PlayerCapabilities,
  type PlayerSnapshot,
  type PlayerSource,
  type TrackInfo,
} from "./bridge";

const FRAME_HOST = "https://www.youtube-nocookie.com";
const FRAME = /^https:\/\/www\.youtube-nocookie\.com\/embed\/([A-Za-z0-9_-]{11})(?:[?#]|$)/;
const HELLO_MS = 250;
// YouTube says nothing at all when the page can't be loaded.
const SILENT_MS = 20_000;
// A held arrow key asks for many jumps, and YouTube stalls when it gets each of them.
const SEEK_SETTLE_MS = 200;

/** The address that stands for a video shown in YouTube's own player. */
export const youtubeFrameUrl = (videoId: string): string => `${FRAME_HOST}/embed/${videoId}`;

/** The video behind such an address, or null for every other source. */
export function youtubeFrameId(url: string | null | undefined): string | null {
  return FRAME.exec(url ?? "")?.[1] ?? null;
}

/** YouTube only plays inside a page that has a web address, which the Mac window has not. */
export function youtubeFrameWorks(): boolean {
  return typeof window !== "undefined" && /^https?:$/.test(window.location?.protocol ?? "");
}

type Info = {
  currentTime?: number;
  duration?: number;
  playerState?: number;
  volume?: number;
  muted?: boolean;
  playbackRate?: number;
  videoLoadedFraction?: number;
};

type Caption = { languageCode?: string; languageName?: string; displayName?: string; kind?: string };

const captionId = (caption: Caption) => `youtube:${caption.languageCode}:${caption.kind ?? ""}`;

/** The captions YouTube lists for a video. They are drawn in its own frame, so there is no file. */
export function readYoutubeCaptions(list: Caption[], selectedId: string | null): TrackInfo[] {
  return list
    .filter((caption) => caption.languageCode)
    .map((caption) => ({
      id: captionId(caption),
      label: caption.displayName || caption.languageName || caption.languageCode!,
      lang: caption.languageCode,
      kind: "subtitle",
      selected: captionId(caption) === selectedId,
      external: true,
    }));
}

/** What a message from YouTube's player changes in what Pier shows. */
export function readYoutubeInfo(snap: PlayerSnapshot, info: Info): PlayerSnapshot {
  const next = { ...snap };
  if (typeof info.duration === "number" && info.duration > 0) next.durationSec = info.duration;
  if (typeof info.currentTime === "number") next.positionSec = info.currentTime;
  if (typeof info.videoLoadedFraction === "number")
    next.bufferedSec = info.videoLoadedFraction * next.durationSec;
  if (typeof info.playbackRate === "number") next.rate = info.playbackRate;
  switch (info.playerState) {
    case 0:
      next.status = "ended";
      next.buffering = false;
      break;
    case 1:
      next.status = "playing";
      next.buffering = false;
      next.firstFrameReady = true;
      break;
    case 2:
      next.status = "paused";
      next.buffering = false;
      break;
    case 3:
      next.buffering = true;
      break;
  }
  return next;
}

/** Plays a YouTube video in YouTube's embedded player, run by Pier's own controls. */
export function createYoutubeBridge(): PlayerBridge {
  let snap: PlayerSnapshot = initialPlayerSnapshot();
  const listeners = new Set<(s: PlayerSnapshot) => void>();
  let host: HTMLElement | null = null;
  let frame: HTMLIFrameElement | null = null;
  let hello = 0;
  let silent = 0;
  let seeking = 0;
  let pauseFirst = false;
  let captions: Caption[] = [];
  let captionChoice: string | null = null;

  const emit = () => listeners.forEach((listener) => listener({ ...snap }));
  const post = (message: object) =>
    frame?.contentWindow?.postMessage(JSON.stringify({ id: 1, ...message }), FRAME_HOST);
  const command = (func: string, ...args: unknown[]) => post({ event: "command", func, args });

  const fail = (message: string) => {
    stopWaiting();
    snap = { ...snap, status: "error", buffering: false, errorCode: "source", errorMessage: message };
    emit();
  };

  const showCaptions = (id: string | null) =>
    command("setOption", "captions", "track", captions.find((c) => captionId(c) === id) ?? {});

  const onCaptions = (list: Caption[]) => {
    if (list.length === 0 || list.length === captions.length) return;
    captions = list;
    // YouTube may start with some of its own choosing.
    showCaptions(captionChoice);
    snap = { ...snap, subtitleTracks: readYoutubeCaptions(captions, captionChoice) };
    emit();
  };

  const stopWaiting = () => {
    window.clearInterval(hello);
    window.clearTimeout(silent);
    hello = 0;
    silent = 0;
  };

  const onReady = () => {
    if (!hello) return;
    stopWaiting();
    for (const name of ["onStateChange", "onError", "onApiChange"]) command("addEventListener", name);
    command("loadModule", "captions");
    command("setVolume", Math.round(Math.min(1, snap.volume) * 100));
    command(snap.muted ? "mute" : "unMute");
    if (pauseFirst) {
      snap = { ...snap, status: "paused", firstFrameReady: true };
      emit();
    } else command("playVideo");
  };

  const onMessage = (event: MessageEvent) => {
    if (!frame || event.source !== frame.contentWindow || event.origin !== FRAME_HOST) return;
    let message: { event?: string; info?: unknown };
    try {
      message = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
    } catch {
      return;
    }
    if (message.event === "onError") {
      const code = Number(message.info);
      fail(
        code === 100
          ? t("This YouTube video was removed or is private.")
          : code === 5
            ? t("YouTube stopped this video. Try again or pick another source.")
            : t("YouTube won't play this one outside its own app."),
      );
      return;
    }
    if (message.event === "apiInfoDelivery") {
      const list = (message.info as { captions?: { tracklist?: unknown } } | null)?.captions;
      if (Array.isArray(list?.tracklist)) onCaptions(list.tracklist as Caption[]);
      return;
    }
    if (message.event === "onReady" || message.event === "initialDelivery") onReady();
    const info =
      message.event === "onStateChange"
        ? { playerState: Number(message.info) }
        : message.event === "infoDelivery" || message.event === "initialDelivery"
          ? (message.info as Info | null)
          : null;
    if (!info || snap.status === "error") return;
    snap = readYoutubeInfo(snap, seeking ? { ...info, currentTime: undefined } : info);
    emit();
  };

  const removeFrame = () => {
    stopWaiting();
    window.clearTimeout(seeking);
    seeking = 0;
    frame?.remove();
    frame = null;
  };

  window.addEventListener("message", onMessage);

  return {
    attach(element) {
      host = element;
      if (frame) host.appendChild(frame);
    },
    detach() {
      frame?.remove();
      host = null;
    },
    async load(src: PlayerSource) {
      removeFrame();
      captions = [];
      captionChoice = null;
      snap = {
        ...snap,
        subtitleTracks: [],
        status: "loading",
        positionSec: 0,
        durationSec: 0,
        bufferedSec: 0,
        buffering: true,
        firstFrameReady: false,
        errorCode: null,
        errorMessage: null,
      };
      emit();
      const id = youtubeFrameId(src.url);
      if (!id) return fail(t("This stream has no playable source."));
      pauseFirst = src.startPaused === true;
      const params = new URLSearchParams({
        enablejsapi: "1",
        origin: window.location.origin,
        autoplay: pauseFirst ? "0" : "1",
        controls: "0",
        disablekb: "1",
        fs: "0",
        rel: "0",
        playsinline: "1",
        iv_load_policy: "3",
      });
      if (src.startAtSec && src.startAtSec > 1) params.set("start", String(Math.floor(src.startAtSec)));
      frame = document.createElement("iframe");
      frame.src = `${youtubeFrameUrl(id)}?${params}`;
      frame.title = src.title ?? "YouTube";
      frame.allow = "autoplay; encrypted-media; picture-in-picture";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.tabIndex = -1;
      // Clicks, keys and the remote stay with Pier's own controls.
      frame.style.cssText =
        "position:absolute;inset:0;width:100%;height:100%;border:0;background:black;pointer-events:none";
      host?.appendChild(frame);
      hello = window.setInterval(() => post({ event: "listening", channel: "widget" }), HELLO_MS);
      silent = window.setTimeout(
        () => fail(t("YouTube didn't answer. Check the connection and try again.")),
        SILENT_MS,
      );
    },
    async play() {
      command("playVideo");
    },
    pause() {
      command("pauseVideo");
    },
    seek(sec) {
      const at = Math.max(0, snap.durationSec ? Math.min(sec, snap.durationSec) : sec);
      window.clearTimeout(seeking);
      seeking = window.setTimeout(() => {
        seeking = 0;
        command("seekTo", at, true);
      }, SEEK_SETTLE_MS);
      snap = { ...snap, positionSec: at };
      emit();
    },
    setVolume(volume) {
      snap = { ...snap, volume };
      command("setVolume", Math.round(Math.min(1, volume) * 100));
      emit();
    },
    setMuted(muted) {
      snap = { ...snap, muted };
      command(muted ? "mute" : "unMute");
      emit();
    },
    setRate(rate) {
      command("setPlaybackRate", rate);
    },
    setSubtitleTrack(id) {
      captionChoice = id;
      showCaptions(id);
      snap = { ...snap, subtitleTracks: readYoutubeCaptions(captions, id) };
      emit();
    },
    // YouTube draws the captions, and keeps its sound tracks and picture to itself.
    setSubVisible() {},
    setAudioTrack() {},
    setSecondarySubtitleTrack() {},
    setSubDelay() {},
    setAudioDelay() {},
    setPanscan() {},
    setVideoZoom() {},
    setAspectOverride() {},
    setStretch() {},
    setVideoEq() {},
    setAnime4kShaders() {},
    addSubtitle: async () => false,
    getSelectedTrackCues: () => null,
    getSelectedTrackUrl: () => null,
    setAudioNormalize() {},
    screenshot: async () => ({ ok: false, error: t("Screenshots don't work on YouTube videos.") }),
    setAbLoop() {},
    async requestPiP() {},
    async exitPiP() {},
    async requestFullscreen() {
      await host?.requestFullscreen?.().catch(() => {});
    },
    async exitFullscreen() {
      await document.exitFullscreen?.().catch(() => {});
    },
    capabilities(): PlayerCapabilities {
      return {
        engine: "html5",
        pictureInPicture: false,
        airplay: false,
        chromecast: false,
        hdrPassthrough: false,
        hardwareDecode: true,
      };
    },
    subscribe(listener) {
      listeners.add(listener);
      listener({ ...snap });
      return () => {
        listeners.delete(listener);
      };
    },
    destroy() {
      removeFrame();
      window.removeEventListener("message", onMessage);
      listeners.clear();
      host = null;
    },
  };
}
