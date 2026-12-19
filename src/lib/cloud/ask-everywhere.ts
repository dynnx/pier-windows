import type { SyncItems } from "@/lib/tv-link/sync";

/**
 * "Use on all my devices" for the question who's watching. It is an order given once, in the list
 * of profiles so that every device reads it whoever is watching. Each follows it one time; a
 * change made on a device afterwards stays there.
 */
export const ASK_KEY = "device|askWho";
const KEY = "harbor.github.askWho.v1";

/** The newest order this device gave or followed. Without `on` it is only remembered as followed. */
type Order = { at: number; on?: boolean };

function load(): Order {
  try {
    const held = JSON.parse(localStorage.getItem(KEY) ?? "") as Partial<Order> | null;
    if (typeof held?.at !== "number" || !Number.isFinite(held.at)) return { at: 0 };
    return typeof held.on === "boolean" ? { at: held.at, on: held.on } : { at: held.at };
  } catch {
    return { at: 0 };
  }
}

function save(order: Order): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(order));
  } catch {
    // The next round finds out the same again.
  }
}

/** The other devices do as this one from the next round on. */
export function askEverywhere(on: boolean, now = Date.now()): void {
  save({ at: Math.max(now, load().at + 1), on });
}

/** Another account gets no orders from this one, and signing in again doesn't repeat an old one. */
export function forgetAskOrder(): void {
  const { at } = load();
  if (at > 0) save({ at });
}

/** What is newer here than in the file, and what to do here when the file is newer. */
export function askRound(theirs: SyncItems): { news: SyncItems; follow: (() => boolean) | null } {
  const held = load();
  const there = theirs[ASK_KEY];
  const at = there?.at ?? 0;
  const on = there?.v;
  if (at > held.at && typeof on === "boolean")
    return {
      news: {},
      follow: () => {
        save({ at, on });
        return on;
      },
    };
  return {
    news: held.on !== undefined && held.at > at ? { [ASK_KEY]: { at: held.at, v: held.on } } : {},
    follow: null,
  };
}
