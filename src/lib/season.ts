import { isFestiveSeason } from "@/lib/festive";
import type { Settings } from "@/lib/settings/types";

export type Season = "winter" | "halloween" | "summer";
export const SEASONS: readonly Season[] = ["winter", "halloween", "summer"];

/** The local date's season: winter keeps its snow until 6 January, Halloween is October, and
 *  summer runs from 21 June to the end of August. */
export function seasonOf(date = new Date()): Season | null {
  if (isFestiveSeason(date)) return "winter";
  const month = date.getMonth();
  if (month === 9) return "halloween";
  if (month === 6 || month === 7 || (month === 5 && date.getDate() >= 21)) return "summer";
  return null;
}

/** What to show: the viewer's own pick, or what the calendar says. */
export function shownSeason(
  settings: Pick<Settings, "festiveSnow" | "seasonPick">,
  date?: Date,
): Season | null {
  if (!settings.festiveSnow) return null;
  return settings.seasonPick === "auto" ? seasonOf(date) : settings.seasonPick;
}

/** The colors each season lends the living background. The first one stays beside any artwork. */
export const SEASON_COLORS: Record<Season, readonly string[]> = {
  winter: ["rgb(96 150 200)", "rgb(52 96 110)", "rgb(90 110 170)", "rgb(120 160 200)"],
  halloween: ["rgb(200 100 30)", "rgb(96 52 140)", "rgb(60 40 90)", "rgb(150 60 30)"],
  summer: ["rgb(220 140 70)", "rgb(190 80 90)", "rgb(40 120 130)", "rgb(200 120 60)"],
};
