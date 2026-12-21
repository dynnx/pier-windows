import { useSyncExternalStore } from "react";
import { cleanLink } from "@/lib/addon-formats/grayjay/config";

// Video sites a paired iPhone sent. Each waits for the person in front of this TV, who is shown
// what it may contact before it is added.

const KEY = "harbor.sites.waiting.v1";
const MOST = 24;

export type WaitingSite = { address: string; name: string };

const listeners = new Set<() => void>();
let held: WaitingSite[] | null = null;

export function waitingSites(): WaitingSite[] {
  if (held) return held;
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    held = (Array.isArray(raw) ? raw : []).filter(
      (one): one is WaitingSite => typeof one?.address === "string" && typeof one.name === "string",
    );
  } catch {
    held = [];
  }
  return held;
}

function keep(next: WaitingSite[]): void {
  held = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Full storage: it waits until the app is closed.
  }
  listeners.forEach((notify) => notify());
}

/** False for something that isn't a web address. */
export function holdSite(link: string, name: string): boolean {
  const address = cleanLink(link);
  if (!address) return false;
  keep([{ address, name }, ...waitingSites().filter((w) => w.address !== address)].slice(0, MOST));
  return true;
}

export function dropWaitingSite(address: string): void {
  if (waitingSites().some((w) => w.address === address))
    keep(waitingSites().filter((w) => w.address !== address));
}

export function useWaitingSites(): WaitingSite[] {
  return useSyncExternalStore((notify) => {
    listeners.add(notify);
    return () => void listeners.delete(notify);
  }, waitingSites);
}
