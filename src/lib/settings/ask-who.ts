import { readActiveSource, SHARED_KEY } from "./profile-store";
import type { Settings } from "./types";

type Interval = Settings["profilePromptInterval"];

/** The question comes before anyone is chosen, so the settings everybody shares decide. */
function sharedBlob(): Record<string, unknown> | null {
  if (readActiveSource().linked) return null;
  try {
    const held: unknown = JSON.parse(localStorage.getItem(SHARED_KEY) ?? "null");
    return held && typeof held === "object" && !Array.isArray(held)
      ? (held as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** When this device asks who's watching, also while a profile with settings of its own is open. */
export function askWhoInterval(settings: Settings): Interval {
  const blob = sharedBlob();
  if (!blob) return settings.profilePromptInterval ?? "launch";
  const held = blob.profilePromptInterval;
  if (held === "launch" || held === "15m" || held === "30m" || held === "never") return held;
  return blob.skipProfileScreen === true ? "never" : "launch";
}

export function setAskWhoInterval(
  update: (patch: Partial<Settings>) => void,
  profilePromptInterval: Interval,
): void {
  const blob = sharedBlob();
  if (blob) {
    try {
      const stamp = typeof blob._savedAt === "number" ? blob._savedAt + 1 : 0;
      localStorage.setItem(
        SHARED_KEY,
        JSON.stringify({ ...blob, profilePromptInterval, _savedAt: Math.max(Date.now(), stamp) }),
      );
    } catch {
      // Storage is full; the settings that are open still get it.
    }
  }
  update({ profilePromptInterval });
}

/** On or off from another device. A device that asks every so often keeps doing that. */
export function followAskWho(
  settings: Settings,
  update: (patch: Partial<Settings>) => void,
  on: boolean,
): void {
  if ((askWhoInterval(settings) !== "never") === on) return;
  setAskWhoInterval(update, on ? "launch" : "never");
}
