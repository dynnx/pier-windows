import type { DownloadItem } from "./downloads-store";

// On a TV videos are saved one at a time, oldest first, and by themselves: what
// was still to come when Pier closed, the connection broke or the USB stick was
// pulled out goes on later. The store keeps such an item as "downloading" and
// says here what it is waiting for.

export type DownloadWait = "queue" | "playing" | "network" | "storage";

type Queued = Pick<DownloadItem, "id" | "status" | "kind" | "waiting" | "startedAt">;

/** What to save next: something new first, then what could not go on before. */
export function nextInQueue<T extends Queued>(items: Iterable<T>): T | null {
  const open = [...items]
    .filter((d) => d.status === "downloading" && d.kind !== "ebook" && d.waiting !== "playing")
    .sort((a, b) => a.startedAt - b.startedAt);
  return open.find((d) => d.waiting === "queue") ?? open.find((d) => !!d.waiting) ?? null;
}

/** What Rust answers when the video is no longer there under this address. */
export function linkIsGone(message: string): boolean {
  return /^HTTP (401|403|404|410|451)\b/.test(message);
}

const PLAIN: Record<string, string> = {
  "storage-full": "There is no room left. Delete something and try again.",
  "file-too-big": "This USB stick can't hold files this big. Pick a smaller version.",
  "copy-protected": "This video is copy protected and can't be saved.",
  "not-a-video-stream": "This source didn't send a video. Pick another one.",
  "channel-unavailable": "This source didn't send a video. Pick another one.",
  "torrents-off": "Torrents are off in Settings.",
  "debrid-only": "Torrents only go through your debrid service. Pick the download again.",
  "no-debrid":
    '"Never play without debrid" is on. Link a debrid service in Settings, or turn it off to play torrents without one.',
  "torrent-gone": "Nobody is sharing this torrent right now.",
};

/** The reason in words for the screen; null keeps the message as it is. */
export function plainProblem(message: string): string | null {
  if (PLAIN[message]) return PLAIN[message];
  return linkIsGone(message) ? "This link no longer works. Pick the download again." : null;
}
