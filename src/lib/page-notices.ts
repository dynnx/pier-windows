// Alerts in the browser version. They always show inside the page; the browser's own notifications
// come on top while you are looking at something else, where the browser allows them.
import { t } from "./i18n";
import { harborServer } from "./server/info";

export type PageNotice = { id: string; title: string; body: string; image?: string; deepLink?: string };

const MOST = 4;
const CHANNEL = "harbor-page-notices";
const subscribers = new Set<() => void>();
let shown: PageNotice[] = [];
let others: BroadcastChannel | null = null;

function set(next: PageNotice[]): void {
  shown = next;
  subscribers.forEach((notify) => notify());
}

const add = (notice: PageNotice) =>
  set([...shown.filter((one) => one.id !== notice.id), notice].slice(-MOST));

/** One tab does the checking, and it may be one nobody looks at: the other tabs show it too. */
export function showPageNotice(notice: Omit<PageNotice, "id">): void {
  const whole = { ...notice, id: `${Date.now()}-${Math.random().toString(36).slice(2)}` };
  add(whole);
  others?.postMessage(whole);
}

export const pageNotices = (): PageNotice[] => shown;

export function dropPageNotice(id: string): void {
  if (shown.some((one) => one.id === id)) set(shown.filter((one) => one.id !== id));
}

export function subscribePageNotices(notify: () => void): () => void {
  subscribers.add(notify);
  if (!others && typeof BroadcastChannel !== "undefined") {
    others = new BroadcastChannel(CHANNEL);
    others.onmessage = (event: MessageEvent<PageNotice>) => add(event.data);
  }
  return () => {
    subscribers.delete(notify);
    if (subscribers.size) return;
    others?.close();
    others = null;
  };
}

/** Why alerts only show inside Pier here, or null when this browser can show them outside it too. */
export function alertsLimit(): string | null {
  if (!harborServer()) return null;
  if (!window.isSecureContext || !("Notification" in window))
    return t("Alerts show inside Pier while it is open. Notifications from the browser need https or localhost.");
  if (Notification.permission === "denied")
    return t("Alerts show inside Pier while it is open. This browser blocks notifications for this page.");
  return null;
}
