// Live TV that Pier Server records on its own disk, also while no page is open.
import { callServer, serverCan } from "@/lib/server/info";
import type { ServerNotice } from "@/lib/server/socket";
import { showServerRecordings } from "./finished";
import type { DvrSession, DvrStartArgs, PlannedRecording } from "./types";

type Overview = {
  sessions: DvrSession[];
  planned: PlannedRecording[];
  finished: {
    id: string;
    title: string;
    channel: string;
    startedAtMs: number;
    seconds: number;
    bytes: number;
  }[];
};

export const recordsOnServer = (): boolean => serverCan("recordings");

const recordingId = (path: string) => path.slice("recording://".length);

/** The address of a finished recording as a file to keep on this device. */
export const recordingFile = (path: string): string =>
  `/files/recordings/${encodeURIComponent(recordingId(path))}/file?download=1`;

export async function readServerRecordings(): Promise<Overview> {
  const now = await callServer<Overview>("/api/recordings");
  showServerRecordings(
    now.finished.map(({ id, title, channel, startedAtMs, seconds, bytes }) => ({
      path: `recording://${id}`,
      title: title || channel,
      channel,
      startedAtMs,
      seconds,
      bytes,
    })),
  );
  return now;
}

const about = (args: DvrStartArgs) => ({
  url: args.url,
  headers: args.headers,
  channelName: args.channelName,
  programTitle: args.programTitle,
  channelId: args.channelId,
  poster: args.poster,
});

/** Starts now, or leaves it with the server when the show begins later. */
export async function startOnServer(args: DvrStartArgs): Promise<string> {
  const { id } = args.later
    ? await callServer<{ id: string }>("/api/recordings/plan", { ...about(args), ...args.later })
    : await callServer<{ id: string }>("/api/recordings/start", {
        ...about(args),
        durationSec: args.durationSec,
      });
  return id;
}

export const stopOnServer = (id: string): Promise<unknown> =>
  callServer("/api/recordings/stop", { id });
export const unplanOnServer = (id: string): Promise<unknown> =>
  callServer("/api/recordings/unplan", { id });
export const removeOnServer = (path: string): Promise<unknown> =>
  callServer("/api/recordings/remove", { id: recordingId(path) });

export function onServerRecordings(listener: (notice: ServerNotice) => void): () => void {
  const hear = (event: Event) => listener((event as CustomEvent<ServerNotice>).detail);
  window.addEventListener("harbor:server-recordings", hear);
  return () => window.removeEventListener("harbor:server-recordings", hear);
}
