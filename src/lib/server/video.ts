// Playback in the server version. The server looks at the file first: what the browser can play is
// passed on as it is, and the rest is turned into a stream it can play. Either way this is a normal
// <video>, with the subtitles from inside the file added.
import type HlsPlayer from "hls.js";
import type { ExoSubtitle } from "../player/exo-video";
import type { PlayerSource } from "../player/bridge";
import { callServer } from "./info";
import { streamNeeds } from "./streams";

type Cue = { start: number; end: number; text: string };
type Media = {
  id: string;
  kind: "file" | "hls" | "playlist" | "ts";
  src: string;
  duration?: number;
  subtitles?: { id: number; label?: string; lang?: string; codec: string; forced?: boolean; default?: boolean }[];
  note?: string;
};

type EmbeddedVideo = HTMLVideoElement & {
  embeddedSubtitles: () => ExoSubtitle[];
  selectEmbeddedSubtitle: (id: string | null) => void;
  embeddedCue: (at?: number) => { text: string; startSec: number };
};

export type ServerVideo = EmbeddedVideo & {
  /** Where to play this from, or null when it can't be played (the error is on the video). */
  viaServer: (src: PlayerSource) => Promise<PlayerSource | null>;
  /** Watches a stream for errors, and asks the server to convert it when the browser gives up. */
  watch: (hls: HlsPlayer, library: typeof HlsPlayer) => void;
};

const INSIDE = "server-";
const ASK_CUES_MS = 2500;
const NETWORK_TRIES = 6;

export function isServerVideo(video: HTMLVideoElement | null): video is ServerVideo {
  return video != null && "viaServer" in video;
}

/** True for the videos that can show the subtitles inside a file: the TV's and the server's. */
export function readsEmbedded(video: HTMLVideoElement | null): video is EmbeddedVideo {
  return video != null && "embeddedCue" in video;
}

function caps(): Record<string, boolean> {
  const can = (codec: string) => {
    try {
      return MediaSource.isTypeSupported(`video/mp4; codecs="${codec}"`);
    } catch {
      return false;
    }
  };
  return {
    hevc: can("hvc1.1.6.L120.90"),
    hevc10: can("hvc1.2.4.L153.B0"),
    h26410: can("avc1.6e0028"),
  };
}

const renewals = new Set<(url: string, headers: Record<string, string>) => Promise<unknown> | null>();

/** Gives the server a new sign-in for a file that is playing, because the old one is about to end. */
export async function renewServerMedia(
  url: string,
  headers: Record<string, string>,
): Promise<void> {
  await Promise.all([...renewals].map((renew) => renew(url, headers)));
}

/** A live channel for a plain video on the page, such as one tile of Multiview. Tell `end` when it goes. */
export async function openChannel(
  url: string,
  headers: Record<string, string> | undefined,
  convert: boolean,
): Promise<{ src: string; kind: Media["kind"]; end: () => void }> {
  const needs = streamNeeds(url);
  const media = await callServer<Media>("/api/media", {
    url,
    headers: headers ?? needs?.headers,
    addon: needs?.addon,
    live: true,
    caps: caps(),
    force: convert ? "convert" : undefined,
  });
  return {
    src: media.src,
    kind: media.kind,
    end: () => void callServer("/api/media/end", { id: media.id }, { keepalive: true }).catch(() => {}),
  };
}

export function createServerVideo(): ServerVideo {
  const video = document.createElement("video") as ServerVideo;
  const nativeError = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "error")!;
  let asked: PlayerSource | null = null;
  let media: Media | null = null;
  let turn = 0;
  let failure: { code: number; message: string } | null = null;
  let converted = false;

  let chosen: number | null = null;
  let cues: Cue[] = [];
  let next = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const fail = (message: string, code = 4) => {
    failure = { code, message };
    video.dispatchEvent(new Event("error"));
  };

  const end = () => {
    clearTimeout(timer);
    chosen = null;
    cues = [];
    next = 0;
    if (media) void callServer("/api/media/end", { id: media.id }, { keepalive: true }).catch(() => {});
    media = null;
  };

  const renew = (url: string, headers: Record<string, string>) => {
    if (asked?.url !== url) return null;
    asked = { ...asked, headers };
    return media && callServer("/api/media/headers", { id: media.id, headers });
  };

  const open = async (src: PlayerSource, force?: "convert"): Promise<Media | null> => {
    const mine = ++turn;
    end();
    const needs = streamNeeds(src.url);
    const answer = await callServer<Media>("/api/media", {
      url: src.url,
      headers: src.headers ?? needs?.headers,
      audio: needs?.audio,
      addon: needs?.addon,
      live: src.isLive === true,
      caps: caps(),
      force,
    });
    if (mine !== turn) {
      void callServer("/api/media/end", { id: answer.id }).catch(() => {});
      return null;
    }
    media = answer;
    if (answer.note) console.info(`[harbor-server] ${answer.note}`);
    return answer;
  };

  const askCues = async () => {
    clearTimeout(timer);
    const track = chosen;
    const { id } = media ?? {};
    if (track === null || !id) return;
    try {
      const answer = await callServer<{ cues: Cue[]; next: number }>(
        `/media/${id}/subs/${track}?after=${next}`,
      );
      if (chosen !== track || media?.id !== id) return;
      cues.push(...answer.cues);
      next = answer.next;
    } catch {
      /* asked again below */
    }
    if (chosen === track && media?.id === id) timer = setTimeout(askCues, ASK_CUES_MS);
  };

  /** The browser said it could play this, and then could not. */
  const convert = async (hls: HlsPlayer) => {
    if (!asked || converted) return fail("This browser can't play this video.", 3);
    converted = true;
    const at = video.currentTime;
    const playing = !video.paused;
    const subtitle = chosen;
    try {
      const answer = await open(asked, "convert");
      if (!answer) return;
      hls.config.startPosition = at;
      hls.loadSource(answer.src);
      if (subtitle !== null) video.selectEmbeddedSubtitle(`${INSIDE}${subtitle}`);
      if (playing) void video.play().catch(() => {});
    } catch (error) {
      fail((error as Error).message);
    }
  };

  const extra: Partial<ServerVideo> = {
    async viaServer(src) {
      failure = null;
      converted = false;
      asked = src;
      let url: URL;
      try {
        url = new URL(src.url, location.href);
      } catch {
        return src;
      }
      // A torrent, a recording and a saved video live on the server; it knows these three names.
      if (!/^(https?|torrent|recording|saved):$/.test(url.protocol) || url.origin === location.origin) {
        turn += 1;
        end();
        return src;
      }
      try {
        const answer = await open(src);
        if (!video.isConnected) {
          end();
          return null;
        }
        return answer && { ...src, url: answer.src, headers: undefined };
      } catch (error) {
        fail((error as Error).message || "The server could not open this video.");
        return null;
      }
    },
    watch(hls, { Events, ErrorTypes }) {
      let tries = 0;
      let recovered = false;
      hls.on(Events.FRAG_BUFFERED, () => {
        tries = 0;
      });
      hls.on(Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === ErrorTypes.NETWORK_ERROR) {
          tries += 1;
          if (tries > NETWORK_TRIES) return fail("The server stopped sending this video.", 2);
          setTimeout(() => {
            if (hls.media) hls.startLoad();
          }, 500 * tries);
        } else if (data.type === ErrorTypes.MEDIA_ERROR && !recovered) {
          recovered = true;
          hls.recoverMediaError();
        } else void convert(hls);
      });
    },
    embeddedSubtitles: () =>
      (media?.subtitles ?? []).map((track) => ({
        id: `${INSIDE}${track.id}`,
        title: track.label || undefined,
        lang: track.lang || undefined,
        codec: track.codec,
        forced: track.forced === true,
        default: track.default === true,
      })),
    selectEmbeddedSubtitle(id) {
      const track = id?.startsWith(INSIDE) ? Number(id.slice(INSIDE.length)) : null;
      if (track === chosen) return;
      chosen = track;
      cues = [];
      next = 0;
      void askCues();
    },
    embeddedCue(at = video.currentTime) {
      const now = cues.filter((cue) => at >= cue.start && at < cue.end);
      return { text: now.map((cue) => cue.text).join("\n"), startSec: now[0]?.start ?? 0 };
    },
  };
  for (const [name, value] of Object.entries(extra)) Object.defineProperty(video, name, { value });
  Object.defineProperty(video, "error", { get: () => failure ?? nativeError.get!.call(video) });
  // The player empties the video when it closes or changes; the server can stop working then too.
  const closed = closing(video);
  window.addEventListener("pagehide", end, { signal: closed });
  renewals.add(renew);
  closed.addEventListener("abort", () => renewals.delete(renew));
  return video;
}

/** Ends once the video is taken off the page. */
function closing(video: ServerVideo): AbortSignal {
  const stop = new AbortController();
  video.addEventListener("emptied", () => {
    setTimeout(() => {
      if (video.isConnected) return;
      stop.abort();
      void video.viaServer({ url: "about:blank" });
    }, 1000);
  });
  return stop.signal;
}
