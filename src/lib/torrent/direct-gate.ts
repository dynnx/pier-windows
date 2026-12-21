import { isPierWeb } from "@/lib/web/flag";
import {
  readActiveSettingsRaw,
  readActiveSource,
  readSettingsSecrets,
} from "@/lib/settings/profile-store";

/**
 * Other people in a torrent see the internet address of whoever joins it. With a debrid account
 * linked nothing joins one (the engine on this device or a streaming server) unless somebody
 * pressed "Play without debrid" for that one video. Saved answers from before don't count then.
 */

/** A torrent was stopped because it may only play through debrid, and no service is linked. */
export const DEBRID_ONLY = "debrid-only";

const DEBRID_KEYS = ["rdKey", "tbKey", "adKey", "pmKey", "dlKey"] as const;

type Saved = Partial<Record<(typeof DEBRID_KEYS)[number], unknown>> & {
  neverWithoutDebrid?: boolean;
};

function saved(): Saved {
  try {
    return (JSON.parse(readActiveSettingsRaw() ?? "{}") as Saved | null) ?? {};
  } catch {
    return {};
  }
}

const filled = (value: unknown): boolean => typeof value === "string" && value.trim() !== "";

export function debridLinked(): boolean {
  const settings = saved();
  if (DEBRID_KEYS.some((key) => filled(settings[key]))) return true;
  try {
    const { profileId, linked } = readActiveSource();
    const secrets = readSettingsSecrets(profileId, linked) as Record<string, unknown>;
    return DEBRID_KEYS.some((key) => filled(secrets[key]));
  } catch {
    return false;
  }
}

/** The "Never play without debrid" switch. */
export function neverWithoutDebrid(): boolean {
  // A browser can't join a torrent swarm, so Pier in a browser plays through debrid only.
  return isPierWeb() || saved().neverWithoutDebrid === true;
}

export function needsDirectYes(): boolean {
  return neverWithoutDebrid() || debridLinked();
}

export function videoKey(
  meta: { id: string },
  episode?: { season?: number | null; episode?: number | null } | null,
): string {
  return `${meta.id}|${episode?.season ?? ""}|${episode?.episode ?? ""}`;
}

// Kept in memory only: the next video, and the next start of Pier, ask debrid first again.
let yes: { video: string; hash: string } | null = null;

const clean = (hash: string): string => hash.trim().toLowerCase();

/** "Play without debrid" was pressed for this video and this torrent. */
export function agreeToDirect(video: string, hash: string): void {
  yes = { video, hash: clean(hash) };
}

/** A video is starting. The yes given for another one ends here. */
export function noteVideo(video: string): void {
  if (yes && yes.video !== video) yes = null;
}

// Downloads said yes to. Kept apart from the one video's yes, so watching something else
// doesn't stop a download, and also in memory only.
const downloads = new Set<string>();

/** "Download without debrid" was agreed to for this torrent. */
export function agreeToDownload(hash: string): void {
  downloads.add(clean(hash));
}

/** Nothing may join the swarm of a torrent this says no to. */
export function directAllowedFor(hash: string | null | undefined): boolean {
  if (neverWithoutDebrid()) return false;
  if (!debridLinked()) return true;
  return !!hash && (yes?.hash === clean(hash) || downloads.has(clean(hash)));
}

export function __resetDirectYesForTest(): void {
  yes = null;
  downloads.clear();
}
