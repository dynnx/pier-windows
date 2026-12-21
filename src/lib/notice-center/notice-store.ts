import { useSyncExternalStore } from "react";
import { activeProfileId } from "@/lib/active-profile-id";

/**
 * Notices Harbor raised on this device: new releases, reminders, finished downloads, updates.
 * They join the account notifications in the bell so nothing shown as a system notification is lost
 * once it fades. Kept in local storage, newest first, capped so it never grows without end.
 */

export type LocalNoticeKind =
  | "release"
  | "reminder"
  | "episode"
  | "download"
  | "download-failed"
  | "update"
  | "alert";

/** What opening the notice does. A deep link wins when both are set. */
export type LocalNoticeAction = "downloads" | "update" | "calendar";

export type LocalNotice = {
  id: string;
  kind: LocalNoticeKind;
  title: string;
  body?: string;
  image?: string;
  deepLink?: string;
  action?: LocalNoticeAction;
  createdAt: number;
  read: boolean;
};

/** Before notices were kept per profile they all shared this key; it is moved once. */
const LEGACY_KEY = "harbor.notices.v1";
const CAP = 100;
/** The same notice raised again within this window is folded into the first one. */
const REPEAT_MS = 60_000;

/** Each profile keeps its own notices so one profile never sees another's activity. */
function keyFor(profileId: string): string {
  return `${LEGACY_KEY}:${profileId}`;
}

const listeners = new Set<() => void>();
let loadedFor = currentProfile();
let notices: LocalNotice[] = load(loadedFor);

function currentProfile(): string {
  try {
    return activeProfileId();
  } catch {
    return "default";
  }
}

function load(profileId: string): LocalNotice[] {
  try {
    const key = keyFor(profileId);
    let stored = localStorage.getItem(key);
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy !== null) {
      // Hand the old shared list to the profile that is open now, once.
      if (stored === null) {
        localStorage.setItem(key, legacy);
        stored = legacy;
      }
      localStorage.removeItem(LEGACY_KEY);
    }
    const raw: unknown = JSON.parse(stored ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (one): one is LocalNotice =>
          !!one &&
          typeof one === "object" &&
          typeof (one as LocalNotice).id === "string" &&
          typeof (one as LocalNotice).title === "string" &&
          typeof (one as LocalNotice).createdAt === "number",
      )
      .slice(0, CAP);
  } catch {
    return [];
  }
}

/** Reloads the list when the active profile changed since it was read. */
function syncProfile(): boolean {
  const profile = currentProfile();
  if (profile === loadedFor) return false;
  loadedFor = profile;
  notices = load(profile);
  return true;
}

if (typeof window !== "undefined") {
  window.addEventListener("harbor:active-profile-changed", () => {
    if (syncProfile()) for (const listener of listeners) listener();
  });
}

function commit(next: LocalNotice[]): void {
  notices = next.slice(0, CAP);
  try {
    localStorage.setItem(keyFor(loadedFor), JSON.stringify(notices));
  } catch {
    /* Storage full or blocked: the notices still show for this session. */
  }
  for (const listener of listeners) listener();
}

let seq = 0;

/** Adds a notice and returns its id. Never throws, so callers can fire and forget. */
export function recordNotice(input: Omit<LocalNotice, "id" | "createdAt" | "read">): string {
  try {
    syncProfile();
    const now = Date.now();
    const title = input.title.trim().slice(0, 300);
    if (!title) return "";
    const body = input.body?.trim().slice(0, 600) || undefined;
    const repeat = notices.find(
      (one) => one.title === title && one.body === body && now - one.createdAt < REPEAT_MS,
    );
    if (repeat) return repeat.id;
    seq += 1;
    const notice: LocalNotice = {
      ...input,
      title,
      body,
      id: `local:${now.toString(36)}:${seq}`,
      createdAt: now,
      read: false,
    };
    commit([notice, ...notices]);
    return notice.id;
  } catch {
    return "";
  }
}

/** Guesses the kind of a notice raised through the shared system notification helper. */
export function kindForDeepLink(deepLink?: string): LocalNoticeKind {
  return deepLink?.startsWith("harbor://detail/") && !deepLink.startsWith("harbor://detail/sports/")
    ? "release"
    : "alert";
}

export function markNoticesRead(ids?: readonly string[]): void {
  syncProfile();
  const only = ids ? new Set(ids) : null;
  if (!notices.some((one) => !one.read && (!only || only.has(one.id)))) return;
  commit(notices.map((one) => (!only || only.has(one.id) ? { ...one, read: true } : one)));
}

export function removeNotices(ids: readonly string[]): void {
  syncProfile();
  const drop = new Set(ids);
  if (!notices.some((one) => drop.has(one.id))) return;
  commit(notices.filter((one) => !drop.has(one.id)));
}

export function clearNotices(): void {
  syncProfile();
  if (notices.length) commit([]);
}

export function noticesSnapshot(): LocalNotice[] {
  return notices;
}

export function subscribeNotices(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLocalNotices(): LocalNotice[] {
  return useSyncExternalStore(subscribeNotices, noticesSnapshot, noticesSnapshot);
}
