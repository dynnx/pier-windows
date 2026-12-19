import { t } from "@/lib/i18n";
import { safeFetchWithTimeout } from "@/lib/safe-fetch";

type Row = {
  url?: string;
  ytId?: string;
  infoHash?: string;
  name?: string;
  title?: string;
  description?: string;
  behaviorHints?: Record<string, unknown>;
};

const CHECK_MS = 6_000;
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** The video a YouTubio title stands for: `yt_id:<video>`, with `:1:1` behind it for an episode. */
export function youtubeIdFrom(id: string | null | undefined): string | null {
  const found = /^yt_id:([A-Za-z0-9_-]{11})(?::|$)/.exec(id ?? "");
  return found ? found[1] : null;
}

function googleVideo(url: string | undefined): URL | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return /(^|\.)googlevideo\.com$/i.test(parsed.hostname) ? parsed : null;
  } catch {
    return null;
  }
}

/** YouTube's sound on its own. Some add-ons list it as if it were a video. */
export function isYoutubeSound(url: string | undefined): boolean {
  return /^audio\//i.test(googleVideo(url)?.searchParams.get("mime") ?? "");
}

/** A link only YouTube or the add-on hands out, which can stop working before it is opened. */
export function isBorrowedYoutubeLink(url: string | undefined): boolean {
  if (googleVideo(url)) return true;
  return /^https?:\/\/[^/]+\/stream\/https%3A%2F%2F[^/]*googlevideo\.com/i.test(url ?? "");
}

/** An add-on's rows for one title, without the ones that are only sound, and with one Pier plays
 *  itself when the title is a YouTube video. */
export function tidyYoutubeRows<T extends Row>(rows: readonly T[], requestedId: string): T[] {
  const id =
    rows.find((row) => row.ytId && VIDEO_ID.test(row.ytId))?.ytId ?? youtubeIdFrom(requestedId);
  if (!id && !rows.some((row) => isYoutubeSound(row.url))) return rows as T[];
  const out: T[] = [];
  let dropped: T | null = null;
  for (const row of rows) {
    if (isYoutubeSound(row.url)) {
      dropped ??= row;
      continue;
    }
    if (row.ytId && !row.url && !row.infoHash) {
      out.push({ ...row, description: t("Plays in Pier") });
      continue;
    }
    out.push(id && isBorrowedYoutubeLink(row.url) ? { ...row, ytId: id } : row);
  }
  if (dropped && id && !out.some((row) => row.ytId && !row.url)) {
    out.push({
      ...dropped,
      url: undefined,
      ytId: id,
      name: "YouTube",
      title: undefined,
      description: t("Plays in Pier"),
      behaviorHints: undefined,
    });
  }
  return out;
}

/** Whether a borrowed link still gives anything. Only a plain refusal counts against it. */
export async function borrowedLinkWorks(
  url: string,
  headers: Record<string, string> | undefined,
  signal: AbortSignal,
): Promise<boolean> {
  try {
    const response = await safeFetchWithTimeout(
      url,
      { headers: { ...headers, Range: "bytes=0-1" }, signal },
      CHECK_MS,
    );
    return response.ok;
  } catch {
    return true;
  }
}
