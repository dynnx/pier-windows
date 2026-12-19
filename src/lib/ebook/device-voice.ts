import { detectByText } from "@/lib/subling/detect";
import { narrationWindow, type NarrationPosition } from "./narration-window";

/** The parts of a SpeechSynthesisVoice that decide which one reads. */
export type DeviceVoice = { voiceURI: string; name: string; lang: string; default: boolean };

/**
 * Chrome goes silent about fifteen seconds into one request when its voice comes over the
 * internet, and says nothing about it, so a paragraph is handed over a sentence or two at a time.
 */
const SPOKEN_AT_ONCE = 160;

/** The next thing to say and what follows it, or null at the end of the chapter. */
export function nextSpoken(
  paragraphs: string[],
  start: NarrationPosition,
): { index: number; text: string; next: NarrationPosition } | null {
  let { index, offset } = start;
  for (; index < paragraphs.length; index += 1, offset = 0) {
    const { parts, next } = narrationWindow([paragraphs[index]], { index: 0, offset }, SPOKEN_AT_ONCE);
    if (!parts.length) continue;
    return {
      index,
      text: parts[0].text.trim(),
      next: next ? { index, offset: next.offset } : { index: index + 1, offset: 0 },
    };
  }
  return null;
}

const base = (language: string) => language.toLowerCase().split(/[-_]/)[0];

/** The language a chapter is written in, when there is enough text to tell. */
export function writtenIn(paragraphs: string[]): string {
  const { isReliable, languages } = detectByText(paragraphs.join("\n").slice(0, 4000));
  return isReliable ? (languages[0]?.language ?? "") : "";
}

// Apple and Windows put joke voices and very old ones next to the good ones.
const POOR =
  /^(albert|bad news|bahh|bells|boing|bubbles|cellos|eddy|flo|fred|good news|grandma|grandpa|jester|junior|kathy|organ|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox)\b|espeak|compact/i;
const GOOD = /natural|neural|premium|enhanced|siri|google/i;
const quality = (voice: DeviceVoice) => (GOOD.test(voice.name) ? 2 : POOR.test(voice.name) ? 0 : 1);

/** The voices as they are listed: the pleasant ones first within each language. */
export const sortedDeviceVoices = <V extends DeviceVoice>(voices: V[]): V[] =>
  [...voices].sort(
    (a, b) => base(a.lang).localeCompare(base(b.lang)) || quality(b) - quality(a) || Number(b.default) - Number(a.default),
  );

/**
 * Who reads: the voice that was picked, else the best one for the language of the text, in the
 * reader's own accent if there is a choice, else the device's usual voice.
 */
export function readingVoice<V extends DeviceVoice>(
  voices: V[],
  picked: string,
  language: string,
  home: string,
): V | undefined {
  const chosen = voices.find((voice) => voice.voiceURI === picked);
  if (chosen) return chosen;
  const wanted = base(language || home);
  const score = (voice: V) =>
    quality(voice) * 4 + Number(voice.lang.replace("_", "-") === home) * 2 + Number(voice.default);
  const speaks = voices.filter((voice) => base(voice.lang) === wanted).sort((a, b) => score(b) - score(a));
  return speaks[0] ?? voices.find((voice) => voice.default) ?? voices[0];
}
