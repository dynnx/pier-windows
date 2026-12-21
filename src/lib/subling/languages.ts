import { useSyncExternalStore } from "react";
import { languageName, normalizeLang } from "@/lib/subtitles/language";

/**
 * The languages chosen in Subling, for the rest of Pier: which subtitles to look for and which
 * one to start with. They live in Subling's own settings (storage area "sync", key "settings"),
 * where only what differs from its defaults is kept.
 */
export type SublingLanguages = { learning: string; native: string };
type Fields = Record<string, unknown>;

/** Subling's codes (public/subling/shared/langs.js), the ones people learn most first. */
export const SUBLING_LANGUAGES: ReadonlyArray<readonly [code: string, name: string]> = [
  ["es", "Spanish"],
  ["fr", "French"],
  ["de", "German"],
  ["it", "Italian"],
  ["ja", "Japanese"],
  ["ko", "Korean"],
  ["en", "English"],
  ["pt", "Portuguese"],
  ["zh-CN", "Chinese (Simplified)"],
  ["zh-TW", "Chinese (Traditional)"],
  ["ar", "Arabic"],
  ["bg", "Bulgarian"],
  ["ca", "Catalan"],
  ["hr", "Croatian"],
  ["cs", "Czech"],
  ["da", "Danish"],
  ["nl", "Dutch"],
  ["fi", "Finnish"],
  ["el", "Greek"],
  ["he", "Hebrew"],
  ["hi", "Hindi"],
  ["hu", "Hungarian"],
  ["id", "Indonesian"],
  ["ms", "Malay"],
  ["no", "Norwegian"],
  ["fa", "Persian"],
  ["pl", "Polish"],
  ["ro", "Romanian"],
  ["ru", "Russian"],
  ["sr", "Serbian"],
  ["sk", "Slovak"],
  ["sv", "Swedish"],
  ["th", "Thai"],
  ["tr", "Turkish"],
  ["uk", "Ukrainian"],
  ["vi", "Vietnamese"],
];
const DEFAULT_LEARNING = "es";

/** Subling's own guess when nobody chose: the computer's language. */
export function guessNative(locale = globalThis.navigator?.language ?? "en"): string {
  const base = locale.toLowerCase().split(/[-_]/)[0];
  if (base === "es") return "en";
  if (base === "zh") return /tw|hk|hant/i.test(locale) ? "zh-TW" : "zh-CN";
  return base || "en";
}

/**
 * Null until somebody chose: Subling's default is Spanish, which says nothing about what this
 * person wants to see. Spanish itself is not stored, so a finished setup counts as a choice.
 */
export function languagesOf(settings: unknown, guess = guessNative()): SublingLanguages | null {
  const { targetLang, nativeLang, onboarded } = (settings ?? {}) as Fields;
  const chosen = typeof targetLang === "string" && targetLang ? targetLang : null;
  if (!chosen && onboarded !== true) return null;
  const native = typeof nativeLang === "string" && nativeLang ? nativeLang : guess;
  return { learning: chosen ?? DEFAULT_LEARNING, native };
}

/** Subling's settings with these languages in them. Null: not learning. */
export function withLanguages(settings: unknown, next: SublingLanguages | null): Fields {
  const { targetLang: _target, nativeLang: _native, onboarded: _done, ...rest } =
    (settings ?? {}) as Fields;
  if (!next) return rest;
  return { ...rest, targetLang: next.learning, nativeLang: next.native, onboarded: true };
}

let current: SublingLanguages | null = null;
const listeners = new Set<() => void>();

export function setSublingLanguagesFrom(settings: unknown): void {
  const next = languagesOf(settings);
  if (next?.learning === current?.learning && next?.native === current?.native) return;
  current = next;
  for (const listener of listeners) listener();
}

export const sublingLanguages = (): SublingLanguages | null => current;

export function useSublingLanguages(): SublingLanguages | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    sublingLanguages,
    () => null,
  );
}

/** What Subling teaches in the player right now, or null when it is off there. */
export function learningLanguage(settings: { sublingInPlayer?: boolean }): string | null {
  return settings.sublingInPlayer ? (current?.learning ?? null) : null;
}

/**
 * Pier's subtitle languages with Subling's: the one being learned first, so it plays without
 * being asked for, and the person's own last, for the line underneath.
 */
export function withSublingLanguages(
  langs: string[],
  settings: { sublingInPlayer?: boolean },
): string[] {
  if (!settings.sublingInPlayer || !current) return langs;
  const learning = normalizeLang(current.learning);
  const native = normalizeLang(current.native);
  const rest = langs.filter((lang) => normalizeLang(lang) !== learning);
  const list = [languageName(learning), ...rest];
  if (native && !list.some((lang) => normalizeLang(lang) === native)) {
    list.push(languageName(native));
  }
  return list;
}

export function isLearning(lang: string | undefined, learning: string | null): boolean {
  const base = (code: string) => normalizeLang(code).split("-")[0];
  return !!lang && !!learning && base(lang) === base(learning);
}
