import { Channel, invoke } from "@tauri-apps/api/core";

export type DownloadProgress = {
  receivedBytes: number;
  totalBytes: number | null;
  ratio: number;
  /** Only on a TV: why nothing moves for now. */
  waiting?: "playing" | "network";
  /** Only on a TV: the file got another name than the one asked for. */
  path?: string;
};

export type DownloadHandle = {
  promise: Promise<void>;
  abort: () => void;
};

type DownloadEvent =
  | { kind: "started"; total: number | null; resumed: number; path?: string }
  | { kind: "waiting"; reason: "playing" | "network" }
  | { kind: "length"; received: number; seconds: number; whole: number }
  | { kind: "progress"; received: number; total: number | null }
  | { kind: "done"; received: number }
  | { kind: "error"; message: string }
  | { kind: "canceled"; received: number };

export function startDownload(
  id: string,
  url: string,
  destPath: string,
  onProgress: (p: DownloadProgress) => void,
  headers?: Record<string, string>,
  mediaKind?: "audio",
): DownloadHandle {
  let finish = (_error: Error | null) => {};
  // Channel events can arrive before the native command releases its writer.
  const terminal = new Promise<Error | null>((resolve) => {
    finish = resolve;
  });
  const fail = (error: unknown) =>
    finish(error instanceof Error ? error : new Error(String(error)));

  let last: DownloadProgress = { receivedBytes: 0, totalBytes: null, ratio: 0 };
  const emit = (received: number, total: number | null) => {
    last = {
      receivedBytes: received,
      totalBytes: total,
      ratio: total ? Math.min(1, received / total) : 0,
    };
    onProgress(last);
  };

  const channel = new Channel<DownloadEvent>();
  channel.onmessage = (ev) => {
    switch (ev.kind) {
      case "started":
        last = { receivedBytes: ev.resumed, totalBytes: ev.total, ratio: 0 };
        if (ev.total) last.ratio = Math.min(1, ev.resumed / ev.total);
        onProgress(ev.path ? { ...last, path: ev.path } : last);
        break;
      case "waiting":
        onProgress({ ...last, waiting: ev.reason });
        break;
      case "length":
        // A film in pieces has no size to go by, only how much of its length is here.
        last = {
          receivedBytes: ev.received,
          totalBytes: null,
          ratio: ev.whole > 0 ? Math.min(1, ev.seconds / ev.whole) : 0,
        };
        onProgress(last);
        break;
      case "progress":
        emit(ev.received, ev.total);
        break;
      case "done":
        emit(ev.received, ev.received);
        finish(null);
        break;
      case "canceled": {
        const e = new Error("Download canceled");
        e.name = "AbortError";
        fail(e);
        break;
      }
      case "error":
        fail(new Error(ev.message));
        break;
    }
  };

  const command = invoke("download_start", {
    id,
    url,
    dest: destPath,
    headers: headers && Object.keys(headers).length > 0 ? headers : null,
    onEvent: channel,
    mediaKind: mediaKind ?? null,
  });
  const promise = command.then(async () => {
    const error = await terminal;
    if (error) throw error;
  });

  return {
    promise,
    abort: () => {
      void invoke("download_cancel", { id }).catch(fail);
    },
  };
}
