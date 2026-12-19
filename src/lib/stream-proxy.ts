import { invoke } from "@tauri-apps/api/core";
import { harborServer } from "@/lib/server/info";
import { noteStream } from "@/lib/server/streams";
import type { RegisterArgs, RegisterResult } from "@/lib/generated/stream-proxy-ipc";
import { joinedAddress } from "@/lib/video-sites/streams";

export type ProxyResult = {
  sessionId: string;
  url: string;
};

const pendingRelease = new Map<string, number>();
/** The sound registered beside a picture, let go together with it. */
const soundSessions = new Map<string, string>();

export async function registerStreamProxy(
  url: string,
  headers?: Record<string, string>,
  opts?: {
    transcode?: boolean;
    prebufferBytes?: number;
    fragmentedMp4?: boolean;
    audioUrl?: string;
  },
): Promise<ProxyResult> {
  if (harborServer()) {
    // The server converts by itself when it has to, so there is nothing else left to try.
    if (opts?.transcode) throw new Error("The server already converts what this browser can't play.");
    noteStream(url, {
      headers: headers ?? {},
      ...(opts?.audioUrl ? { audio: { url: opts.audioUrl, headers: headers ?? {} } } : {}),
    });
    return { sessionId: "server", url };
  }
  const args: RegisterArgs = { url, headers: headers ?? {} };
  if (opts?.transcode) {
    args.transcode = true;
    args.profile = {
      force_h264: false,
      force_aac: false,
      fragmented_mp4: opts.fragmentedMp4 === true,
    };
  }
  if (opts?.audioUrl) {
    args.audioUrl = opts.audioUrl;
  }
  if (opts?.prebufferBytes && opts.prebufferBytes > 0) {
    args.prebufferBytes = opts.prebufferBytes;
  }
  const r = await invoke<RegisterResult>("proxy_register", { args });
  return { sessionId: r.session_id, url: r.url };
}

/** Registers a resolved source. With the sound in a file of its own the player gets one address for
 *  both, each behind the relay so both are asked for with the headers they need. */
export async function proxyLink(
  link: {
    url: string;
    audioUrl?: string;
    headers?: Record<string, string>;
    transcode?: boolean;
  },
): Promise<ProxyResult> {
  const { url, audioUrl, headers } = link;
  if (!audioUrl) return registerStreamProxy(url, headers, { transcode: link.transcode });
  // The server fetches both and joins them itself.
  if (harborServer()) return registerStreamProxy(url, headers, { audioUrl });
  const picture = await registerStreamProxy(url, headers);
  try {
    const sound = await registerStreamProxy(audioUrl, headers);
    soundSessions.set(picture.sessionId, sound.sessionId);
    return { sessionId: picture.sessionId, url: joinedAddress(picture.url, sound.url) };
  } catch (error) {
    await unregisterStreamProxy(picture.sessionId).catch(() => {});
    throw error;
  }
}

export async function unregisterStreamProxy(sessionId: string): Promise<void> {
  if (harborServer()) return;
  const sound = soundSessions.get(sessionId);
  if (sound) {
    soundSessions.delete(sessionId);
    await invoke("proxy_unregister", { sessionId: sound }).catch(() => {});
  }
  await invoke("proxy_unregister", { sessionId });
}

export function retainStreamProxy(sessionId: string): void {
  const timer = pendingRelease.get(sessionId);
  if (timer == null) return;
  window.clearTimeout(timer);
  pendingRelease.delete(sessionId);
}

export function releaseStreamProxy(sessionId: string): void {
  retainStreamProxy(sessionId);
  const timer = window.setTimeout(() => {
    pendingRelease.delete(sessionId);
    void unregisterStreamProxy(sessionId).catch(() => {});
  }, 1500);
  pendingRelease.set(sessionId, timer);
}
