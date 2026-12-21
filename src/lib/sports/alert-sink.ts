import { hasDesktopNotifyPermission, sendDesktopNotification } from "@/lib/calendar";

// Where sports news is shown: a banner on a television, a notification on a computer.

export type AlertSide = { name: string; logo: string; score: string; changed: boolean };
export type SportsAlert = { title: string; body: string; sides?: AlertSide[] };

let banner: ((alert: SportsAlert) => void) | null = null;

/** While set, every alert goes there instead of to the system. */
export function setSportsBanner(show: ((alert: SportsAlert) => void) | null): void {
  banner = show;
}

export async function sendSportsAlert(alert: SportsAlert): Promise<boolean> {
  if (banner) {
    banner(alert);
    return true;
  }
  return (
    (await hasDesktopNotifyPermission()) && (await sendDesktopNotification(alert.title, alert.body))
  );
}
