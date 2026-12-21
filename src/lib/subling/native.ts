import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { GITHUB_HOSTS, gitHubHosts } from "@/lib/cloud/config";
import { harborServer } from "@/lib/server/info";
import { serverSubling } from "@/lib/server/subling";
import type { Ears, EarsCheck, EarsEvent } from "./made";

/** What Subling asks of the computer (src-tauri/src/subling.rs). In a plain browser, for development,
 * its data sits in localStorage and there are no pictures or sound. In the server version,
 * lib/server/subling.ts does these. */

export type FetchRequest = {
  id: string;
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string | null;
  redirect?: string;
};

export type FetchReply = {
  status: number;
  statusText: string;
  headers: [string, string][];
  url: string;
  redirected: boolean;
  body: string;
};

export type MediaSource = { url: string; headers?: Record<string, string> };

const DEV_KEY = "harbor.subling.storage";

const devKey = (profile: string | null) => (profile ? `${DEV_KEY}.${profile}` : DEV_KEY);

/** The main store, or the one of a profile that has its own (owner.ts). */
export async function loadStorage(profile: string | null = null): Promise<string | null> {
  if (!isTauri()) return localStorage.getItem(devKey(profile));
  return await invoke<string | null>("subling_storage_load", { profile });
}

export async function saveStorage(content: string, profile: string | null = null): Promise<void> {
  if (!isTauri()) {
    localStorage.setItem(devKey(profile), content);
    return;
  }
  await invoke("subling_storage_save", { content, profile });
}

export async function sublingFetch(request: FetchRequest): Promise<FetchReply> {
  if (harborServer()) return await serverSubling.fetch(request);
  const hosts = gitHubHosts();
  const real = new URL(GITHUB_HOSTS.api).origin;
  if (hosts !== GITHUB_HOSTS && new URL(request.url).origin === real)
    return await pretendFetch(request, hosts.api + request.url.slice(real.length));
  if (!isTauri()) throw new Error("Only in the app");
  const { id, url, method, headers, body, redirect } = request;
  return await invoke<FetchReply>("subling_fetch", {
    args: { id, url, method, headers, body, redirect, userAgent: navigator.userAgent },
  });
}

/** Development only: Subling's sync with the same pretend GitHub as the Pier account. */
async function pretendFetch(request: FetchRequest, url: string): Promise<FetchReply> {
  const { method, headers, body } = request;
  const bytes = body ? Uint8Array.from(atob(body), (c) => c.charCodeAt(0)) : undefined;
  const res = await fetch(url, { method, headers, body: bytes });
  const reply = new Uint8Array(await res.arrayBuffer());
  return {
    status: res.status,
    statusText: res.statusText,
    headers: [...res.headers],
    url: request.url,
    redirected: res.redirected,
    body: btoa(Array.from(reply, (byte) => String.fromCharCode(byte)).join("")),
  };
}

export function abortFetch(id: string): void {
  if (harborServer()) serverSubling.abort(id);
  else if (isTauri()) void invoke("subling_fetch_abort", { id }).catch(() => {});
}

export async function detectLanguage(text: string): Promise<unknown> {
  if (harborServer()) return serverSubling.detect(text);
  if (!isTauri()) return { isReliable: false, languages: [] };
  return await invoke("subling_detect_language", { text });
}

export async function cutFrame(media: MediaSource, time: number, maxW: number): Promise<string> {
  if (harborServer()) return await serverSubling.frame(media, time, maxW);
  return await invoke<string>("subling_frame", {
    source: media.url,
    headers: media.headers ?? null,
    time,
    maxW,
  });
}

export async function cutAudio(
  media: MediaSource,
  start: number,
  end: number,
  audioIndex: number,
): Promise<string> {
  if (harborServer()) return await serverSubling.audio(media, start, end, audioIndex);
  return await invoke<string>("subling_audio", {
    source: media.url,
    headers: media.headers ?? null,
    start,
    end,
    audioIndex,
  });
}

export type EmbeddedCue = { start: number; end: number; text: string };

/** Lines of a subtitle inside a remote MKV, read through its index without loading the video. */
export async function embeddedLines(
  media: MediaSource,
  streamIndex: number,
  from: number,
  length: number,
): Promise<EmbeddedCue[]> {
  if (harborServer()) return await serverSubling.lines(media, streamIndex, from, length);
  return await invoke<EmbeddedCue[]>("subling_embedded_lines", {
    source: media.url,
    headers: media.headers ?? null,
    streamIndex,
    from,
    length,
  });
}

/** This computer's speech recognition (Apple's, or Whisper on Windows) over the sound of what
 * plays (src-tauri/src/subling_made.rs). */
export const macEars: Ears = {
  async check(language) {
    if (!isTauri()) return { why: "platform" };
    return await invoke<EarsCheck>("subling_made_check", { language }).catch(() => ({
      why: "platform",
    }));
  },
  async start({ id, media, audioIndex, language, live, start, allow }, tell) {
    const events = new Channel<EarsEvent>();
    events.onmessage = tell;
    const args = {
      id,
      source: media.url,
      headers: media.headers ?? null,
      audioIndex,
      language,
      live,
      start,
      allow,
    };
    await invoke("subling_made_start", { args, events });
  },
  allow(id, seconds) {
    void invoke("subling_made_allow", { id, seconds }).catch(() => {});
  },
  stop(id) {
    void invoke("subling_made_stop", { id }).catch(() => {});
  },
};

/** The Whisper files on this computer, in bytes. 0 without any, and always on a Mac. */
export async function speechModelSize(): Promise<number> {
  return await invoke<number>("subling_made_model_size").catch(() => 0);
}

/** "busy": subtitles are being made with them. */
export async function removeSpeechModel(): Promise<"removed" | "busy" | "failed"> {
  try {
    await invoke("subling_made_model_remove");
    return "removed";
  } catch (error) {
    return error === "busy" ? "busy" : "failed";
  }
}
