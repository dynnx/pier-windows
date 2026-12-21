import { seasonOf, type Season } from "@/lib/season";
import type { Settings } from "@/lib/settings/types";
import { setItemWithRecovery } from "@/lib/storage-recovery";

const STORAGE_KEY = "harbor.season-ask";

/** One season as it comes round, so each is offered once a year: "winter-2026" runs from
 *  1 December 2026 to 6 January 2027. */
export function seasonKey(season: Season, date = new Date()): string {
  const year = season === "winter" && date.getMonth() === 0 ? date.getFullYear() - 1 : date.getFullYear();
  return `${season}-${year}`;
}

export function readAsked(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter((key) => typeof key === "string") : [];
  } catch {
    return [];
  }
}

export function markAsked(key: string): void {
  // Only the last few matter; a season comes round once a year.
  const asked = [...readAsked().filter((k) => k !== key), key].slice(-8);
  setItemWithRecovery(STORAGE_KEY, JSON.stringify(asked));
}

/** The season to offer today: one is on the calendar, its look is off and it was not offered yet. */
export function seasonToOffer(
  settings: Pick<Settings, "festiveSnow">,
  asked: readonly string[],
  date = new Date(),
): Season | null {
  const season = seasonOf(date);
  if (!season || settings.festiveSnow) return null;
  return asked.includes(seasonKey(season, date)) ? null : season;
}

/** What "Turn on" switches on: the season's look, plus its Home card where it has one. */
export function seasonTurnOn(season: Season): Partial<Settings> {
  const look: Partial<Settings> = { festiveSnow: true, seasonPick: "auto" };
  if (season === "winter") return { ...look, festiveCountdown: true, christmasBanner: "small" };
  if (season === "halloween") return { ...look, spooktoberBanner: "small" };
  return look;
}
