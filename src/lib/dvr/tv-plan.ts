import type { DvrPlan, DvrSession, DvrStartArgs } from "./types";

// What a TV asks the recorder for. A show starts a little early and stops a
// little late, because channels do.
export const BEFORE_MS = 60_000;
export const AFTER_MS = 5 * 60_000;

type Show = { title: string; startMs: number; endMs: number };
type Channel = { id: string; name: string; url: string };

export const planId = (channelId: string, startMs: number) => `${channelId}:${startMs}`;

const clean = (text: string) =>
  text
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, 80)
    .trim();

/** A name every file system takes, the same shape as on the desktop. */
export function recordingName(channel: string, show: string | null, atMs: number): string {
  const at = new Date(atMs);
  const two = (n: number) => String(n).padStart(2, "0");
  const stamp = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}${two(at.getMinutes())}`;
  const name = [clean(channel) || "TV", show ? clean(show) : ""].filter(Boolean).join(" - ");
  return `${name} (${stamp})`;
}

export function planShow(
  channel: Channel,
  show: Show,
  outputDir: string,
  headers?: Record<string, string>,
): DvrPlan {
  const startMs = show.startMs - BEFORE_MS;
  const endMs = show.endMs + AFTER_MS;
  return {
    id: planId(channel.id, show.startMs),
    startMs,
    endMs,
    show: {
      url: channel.url,
      outputDir,
      filename: recordingName(channel.name, show.title, show.startMs),
      durationSec: Math.round((endMs - startMs) / 1000),
      channelName: channel.name,
      programTitle: show.title,
      headers: headers ?? {},
    },
  };
}

export type RecordChoice = {
  id: string;
  /** Seconds; 0 goes on until it is stopped. */
  seconds: number;
  title: string | null;
  kind: "show" | "both" | "length" | "open";
  /** When a show ends, for the screen. */
  endMs?: number;
  label: string;
};

/** How long to record: what is on now first, then fixed lengths. */
export function recordChoices(
  current: Show | null,
  next: Show | null,
  nowMs: number,
): RecordChoice[] {
  const out: RecordChoice[] = [];
  const until = (endMs: number) => Math.round((endMs + AFTER_MS - nowMs) / 1000);
  if (current && current.endMs > nowMs) {
    out.push({
      id: "show",
      kind: "show",
      seconds: until(current.endMs),
      title: current.title,
      endMs: current.endMs,
      label: current.title,
    });
    if (next && next.endMs > current.endMs)
      out.push({
        id: "both",
        kind: "both",
        seconds: until(next.endMs),
        title: `${current.title} + ${next.title}`,
        endMs: next.endMs,
        label: next.title,
      });
  }
  for (const [minutes, label] of [
    [30, "30 minutes"],
    [60, "1 hour"],
    [120, "2 hours"],
    [180, "3 hours"],
  ] as const)
    out.push({ id: label, kind: "length", seconds: minutes * 60, title: current?.title ?? null, label });
  out.push({
    id: "open",
    kind: "open",
    seconds: 0,
    title: current?.title ?? null,
    label: "Until I stop it",
  });
  return out;
}

export function startArgs(
  from: { url: string; channel: string; headers?: Record<string, string> },
  choice: Pick<RecordChoice, "seconds" | "title">,
  outputDir: string,
  nowMs: number,
): DvrStartArgs {
  return {
    url: from.url,
    outputDir,
    filename: recordingName(from.channel, choice.title, nowMs),
    durationSec: choice.seconds,
    channelName: from.channel,
    programTitle: choice.title,
    headers: from.headers ?? {},
  };
}

/** The running recording of a channel. */
export function recordingOf(
  sessions: readonly DvrSession[],
  channelName: string,
): DvrSession | null {
  return (
    sessions.find((one) => one.state === "recording" && one.channelName === channelName) ?? null
  );
}

const PROBLEMS: Record<string, string> = {
  "copy-protected": "This channel is copy protected and can't be recorded.",
  "too-many-recordings": "Too many recordings are running. Stop one first.",
  "storage-full": "There is no room left. Delete something and try again.",
  over: "This show is already over.",
};

/** The recorder's reason as a sentence, as a key for the translations. */
export function recordProblem(message: string | null | undefined): string {
  return PROBLEMS[(message ?? "").replace(/^Error:\s*/, "")] ?? "The channel sent no picture.";
}
