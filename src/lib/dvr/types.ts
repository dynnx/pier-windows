export type DvrSession = {
  id: string;
  outputPath: string;
  channelName: string;
  programTitle: string | null;
  startedAtMs: number;
  plannedDurationSec: number;
  bytesWritten: number;
  elapsedSec: number;
  state: "recording" | "done" | "error";
  error: string | null;
};

export type DvrStartArgs = {
  url: string;
  outputDir: string;
  filename: string;
  durationSec: number;
  channelName: string;
  programTitle: string | null;
  /** Only Pier Server reads these: it fetches the channel itself. */
  headers?: Record<string, string>;
  channelId?: string;
  poster?: string;
  later?: { startsAtMs: number; endsAtMs: number };
};

/** A recording Pier Server starts by itself. */
export type PlannedRecording = {
  id: string;
  channelName: string;
  programTitle: string | null;
  startsAtMs: number;
  endsAtMs: number;
  state: "waiting" | "recording" | "missed";
  note: string | null;
};
