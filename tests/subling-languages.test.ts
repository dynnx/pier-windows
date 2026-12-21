import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { afterEach } from "node:test";
import type { TrackInfo } from "../src/lib/player/bridge";
import { pickAutomaticSubtitle, trackPreferences } from "../src/lib/player/track-preferences";
import {
  languagesOf,
  setSublingLanguagesFrom,
  SUBLING_LANGUAGES,
  withLanguages,
  withSublingLanguages,
} from "../src/lib/subling/languages";
import { tracksForSubling } from "../src/lib/subling/player-tracks";
import { desiredSubtitleIsEmbedded } from "../src/lib/subtitles/track-selection";

const track = (id: string, lang: string, codec: string, more: Partial<TrackInfo> = {}) =>
  ({ id, lang, label: id, codec, selected: false, ...more }) as TrackInfo;
const online = (id: string, lang: string) =>
  track(id, lang, "subrip", {
    external: true,
    prepared: true,
    autoSelectionEligible: true,
    url: `https://subs.example/${id}.srt`,
  });
const settings = {
  preferredSubLangs: ["English"],
  preferredLanguages: ["English"],
  preferredAudioLangs: ["English"],
  trackBlockWords: [],
  sublingInPlayer: true,
  preferEmbeddedSubs: false,
  forcedSubsWhenNativeAudio: false,
} as never;
const set = (more: object) => ({ ...(settings as object), ...more }) as never;
const film = { meta: { id: "tt1", type: "movie", genres: [] } } as never;
// "Close": French sound, English as text and French only as pictures.
const inside = [
  track("ru", "rus", "subrip"),
  track("en", "eng", "ass"),
  track("fr", "fre", "hdmv_pgs_subtitle"),
];
const french = { targetLang: "fr", nativeLang: "en" };
const pick = (tracks: TrackInfo[], s: never = settings) => {
  const { subLangs, allow } = trackPreferences(film, s, null);
  return pickAutomaticSubtitle(tracks, track("a", "fre", "aac"), subLangs, s, allow)?.id;
};

afterEach(() => setSublingLanguagesFrom(undefined));

test("Nobody is taught Spanish because it is Subling's default", () => {
  assert.equal(languagesOf(undefined, "en"), null);
  assert.equal(languagesOf({ theme: "dark" }, "en"), null);
  assert.deepEqual(languagesOf({ targetLang: "fr" }, "en"), { learning: "fr", native: "en" });
  // Subling does not store a choice equal to its default.
  assert.deepEqual(languagesOf({ onboarded: true }, "en"), { learning: "es", native: "en" });
});

test("A ready-made choice keeps Subling's other settings", () => {
  const next = withLanguages({ theme: "dark" }, { learning: "fr", native: "en" });
  assert.deepEqual(next, { theme: "dark", ...french, onboarded: true });
  assert.deepEqual(withLanguages(next, null), { theme: "dark" });
});

test("The language being learned comes first, in the search too", () => {
  assert.deepEqual(withSublingLanguages(["German"], settings), ["German"]);
  setSublingLanguagesFrom(french);
  assert.deepEqual(withSublingLanguages(["English"], settings), ["French", "English"]);
  assert.deepEqual(withSublingLanguages(["German", "French"], settings), [
    "French",
    "German",
    "English",
  ]);
  assert.deepEqual(withSublingLanguages(["English"], set({ sublingInPlayer: false })), ["English"]);
});

test("Japanese is kept for a learner, also outside anime", () => {
  setSublingLanguagesFrom({ targetLang: "ja", nativeLang: "en" });
  assert.deepEqual(trackPreferences(film, settings, null).subLangs, ["Japanese", "English"]);
});

test("French starts by itself, and as text once there is some", () => {
  assert.equal(pick(inside), "en");
  setSublingLanguagesFrom(french);
  assert.equal(pick(inside), "fr");
  const all = [...inside, online("en-net", "en"), online("fr-net", "fr")];
  assert.equal(pick(all), "fr-net");
  assert.equal(pick(all, set({ preferEmbeddedSubs: true })), "fr-net");
  assert.equal(desiredSubtitleIsEmbedded(inside, ["French", "English"], true, true), false);
});

test("'Signs only' does not take away the lines being learned", () => {
  setSublingLanguagesFrom(french);
  assert.equal(pick(inside, set({ forcedSubsWhenNativeAudio: true })), "fr");
});

test("Subling reads the text one while a picture one is chosen", () => {
  const chosen = { ...inside[2], selected: true };
  const ids = (tracks: TrackInfo[]) =>
    tracksForSubling(tracks, { learning: "fr", native: "en" }).map((t) => t.id);
  assert.deepEqual(ids([inside[1], chosen, online("fr-net", "fr"), online("en-net", "en")]), [
    "fr-net",
    "en-net",
  ]);
  assert.deepEqual(ids([inside[1], chosen]), ["fr"]);
});

test("Every language offered is one Subling knows by that code", () => {
  const known = readFileSync("public/subling/shared/langs.js", "utf8");
  for (const [code, name] of SUBLING_LANGUAGES) assert.ok(known.includes(`['${code}', '${name}'`));
});
