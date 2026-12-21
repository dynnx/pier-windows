import type { Settings } from "@/lib/settings";
import { languageName } from "@/lib/subtitles/language";
import { sublingCode, type FilmLanguage } from "./films";

/** What the first run saves about subtitles and learning. */
export type LearningChoice = {
  /** The viewer's own language. */
  native: FilmLanguage;
  /** The language of the film they picked, which is what they would learn. */
  film: FilmLanguage;
  learning: boolean;
};

/**
 * The settings the choice changes. Learning turns Subling on for the film's language (in the
 * player and on the TV); not learning turns that off but leaves the player's Subling overlay as it
 * was, since it is on by default for everyone. The viewer's own language joins the front of
 * the subtitle list when it is missing, since that is what the preview showed.
 */
export function learningPatch(
  settings: Pick<Settings, "sublingTv" | "preferredSubLangs">,
  choice: LearningChoice,
): Partial<Settings> {
  const own = languageName(choice.native);
  // A list that already has the viewer's language keeps its order (an older install chose it).
  const preferredSubLangs = settings.preferredSubLangs.includes(own)
    ? settings.preferredSubLangs
    : [own, ...settings.preferredSubLangs];
  if (!choice.learning) {
    return { sublingTv: { ...settings.sublingTv, on: false }, preferredSubLangs };
  }
  return {
    sublingInPlayer: true,
    sublingTv: {
      ...settings.sublingTv,
      on: true,
      learning: sublingCode(choice.film),
      changed: true,
    },
    preferredSubLangs,
  };
}

/** The pair Subling itself is told about, or null when learning is off. */
export function sublingPair(choice: LearningChoice): { learning: string; native: string } | null {
  if (!choice.learning) return null;
  return { learning: sublingCode(choice.film), native: sublingCode(choice.native) };
}

/**
 * Learning-only parts of Pier (the Cards item, Watch and learn) follow Subling's learning switch,
 * which is off until someone turns it on. The player overlay (sublingInPlayer) is on by default,
 * so it says nothing about learning.
 */
export function learningOn(settings: Pick<Settings, "sublingTv">, kid: boolean): boolean {
  return !kid && settings.sublingTv.on;
}
