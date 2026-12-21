import assert from "node:assert/strict";
import test from "node:test";
import {
  FILM_ORDER,
  FILMS,
  filmLanguageOf,
  filmsFor,
  LINE_COUNT,
  LINE_GAP,
  LINE_ON,
  lineAt,
  lineTokens,
  nativeFilmLanguage,
  playhead,
  sublingCode,
  watchAndLearn,
} from "../src/lib/first-run/films.ts";
import { learningOn, learningPatch, sublingPair } from "../src/lib/first-run/learning.ts";
import {
  needsWelcome,
  parseOnboardingFlags,
  WELCOME_VERSION,
  welcomeGate,
} from "../src/lib/onboarding.tsx";
import { mergeLoved } from "../src/lib/first-run/loved.ts";
import { LEARN_ROW, LOVED_ROW, orderHomeDefaults } from "../src/lib/home-defaults.ts";
import { SUBLING_TV_DEFAULTS } from "../src/lib/subling/tv/config.ts";
import { BP_ONBOARD_STEPS } from "../src/views/big-picture/onboarding/bp-onboard-steps.ts";
import type { HomeRow } from "../src/views/home/home-types.ts";

const meta = (id: string, name = id) => ({ id, name, type: "movie" as const });

test("every preview film has three lines in every language, with something to look up", () => {
  for (const lang of FILM_ORDER) {
    for (let i = 0; i < LINE_COUNT; i += 1) {
      const tokens = lineTokens(lang, i);
      assert.ok(tokens.length > 0, `${lang} line ${i}`);
      assert.ok(
        tokens.some((tk) => tk.gloss),
        `${lang} line ${i} has a word`,
      );
    }
  }
});

test("Japanese and Chinese lines carry readings over their words", () => {
  for (const lang of ["ja", "zh"] as const) {
    const parts = [0, 1, 2].flatMap((i) => lineTokens(lang, i)).flatMap((tk) => tk.parts);
    assert.ok(
      parts.some((p) => p.rt),
      lang,
    );
  }
  const english = [0, 1, 2].flatMap((i) => lineTokens("en", i)).flatMap((tk) => tk.parts);
  assert.ok(english.every((p) => !p.rt));
});

test("the lines follow the progress bar, with a gap between them", () => {
  assert.equal(lineAt(0), 0);
  assert.equal(lineAt(LINE_ON + 0.1), -1);
  assert.equal(lineAt(LINE_ON + LINE_GAP + 0.1), 1);
  assert.equal(lineAt((LINE_ON + LINE_GAP) * 2 + 0.1), 2);
  assert.equal(lineAt((LINE_ON + LINE_GAP) * 3 + 0.1), 0, "loops");
  const film = FILMS.ja;
  assert.ok(playhead(film, 2).at > playhead(film, 1).at);
  assert.ok(playhead(film, 1).at < playhead(film, 1).total);
});

test("the films to pick from never include the viewer's own language", () => {
  assert.equal(nativeFilmLanguage("ru"), "en");
  assert.equal(nativeFilmLanguage("ko"), "ko");
  for (const own of FILM_ORDER) assert.ok(!filmsFor(own).includes(own));
  assert.equal(filmLanguageOf("zh-CN"), "zh");
  assert.equal(filmLanguageOf("xx"), null);
  assert.equal(sublingCode("zh"), "zh-CN");
});

test("Watch and learn puts the language being learned first and leaves out your own", () => {
  const row = watchAndLearn("zh-CN", "en");
  assert.equal(row[0].id, FILMS.zh.imdb);
  assert.ok(!row.some((m) => m.id === FILMS.en.imdb));
  assert.equal(new Set(row.map((m) => m.id)).size, row.length);
  assert.ok(row.every((m) => m.background && m.poster));
});

test("saving with learning on turns Subling on for the film's language", () => {
  const settings = { sublingTv: SUBLING_TV_DEFAULTS, preferredSubLangs: ["Spanish", "English"] };
  const patch = learningPatch(settings, { native: "en", film: "ja", learning: true });
  assert.equal(patch.sublingInPlayer, true);
  assert.equal(patch.sublingTv?.on, true);
  assert.equal(patch.sublingTv?.learning, "ja");
  // The viewer's language is already in the list, so an older install keeps its own order.
  assert.deepEqual(patch.preferredSubLangs, ["Spanish", "English"]);
  const fresh = learningPatch(
    { ...settings, preferredSubLangs: ["English"] },
    {
      native: "es",
      film: "ja",
      learning: true,
    },
  );
  assert.deepEqual(fresh.preferredSubLangs, ["Spanish", "English"]);
  assert.deepEqual(sublingPair({ native: "en", film: "zh", learning: true }), {
    learning: "zh-CN",
    native: "en",
  });
});

test("saving with learning off turns learning off and leaves the player overlay alone", () => {
  const settings = {
    sublingTv: { ...SUBLING_TV_DEFAULTS, on: true },
    preferredSubLangs: [] as string[],
  };
  const patch = learningPatch(settings, { native: "fr", film: "ja", learning: false });
  assert.equal("sublingInPlayer" in patch, false);
  assert.equal(patch.sublingTv?.on, false);
  assert.equal(patch.preferredSubLangs?.length, 1);
  assert.equal(sublingPair({ native: "fr", film: "ja", learning: false }), null);
});

test("learning-only parts never show for a kid", () => {
  const on = { sublingTv: { ...SUBLING_TV_DEFAULTS, on: true } };
  assert.equal(learningOn(on, false), true);
  assert.equal(learningOn(on, true), false);
  // Fresh settings: the overlay is on by default, but nobody is learning anything yet.
  assert.equal(learningOn({ sublingTv: SUBLING_TV_DEFAULTS }, false), false);
});

test("Because you loved these has no repeats, no loved titles and nothing already owned", () => {
  const merged = mergeLoved(
    [
      [meta("a"), meta("b"), meta("loved2"), meta("c")],
      [meta("b"), meta("x", "A"), meta("owned"), meta("d")],
    ],
    ["loved1", "loved2", "owned"],
  );
  const ids = merged.map((m) => m.id);
  assert.deepEqual(ids, ["a", "b", "c", "d"]);
  assert.equal(mergeLoved([[meta("a")]], [], 0).length, 0);
});

test("the new Home rows sit with the catalogs, after Because you watched", () => {
  const row = (key: string): HomeRow => ({
    key,
    type: "movie",
    name: key,
    metas: [],
    page: 1,
    hasMore: false,
  });
  const order = orderHomeDefaults([
    row(LEARN_ROW),
    row("tmdb-popular-movies"),
    row(LOVED_ROW),
    row("because-you-watched"),
  ]).map((r) => r.key);
  assert.deepEqual(order, ["because-you-watched", LOVED_ROW, LEARN_ROW, "tmdb-popular-movies"]);
});

test("Google TV setup watches a film right after picking the language", () => {
  const ids = BP_ONBOARD_STEPS.map((s) => s.id);
  assert.equal(ids[0], "language");
  assert.equal(ids[1], "watch");
});

const desktop = { kid: false, classic: false, bigPicture: false };

test("an install over Harbor or Pier 1.5 data with no welcome marker opens the welcome once", () => {
  // What an older Harbor or Pier leaves in harbor.onboarding: onboarded, no welcome marker.
  const old = parseOnboardingFlags(
    JSON.stringify({ onboarded: true, nudges: { "content-advisory": true, tmdb: true } }),
  );
  assert.equal(old.onboarded, true);
  assert.equal(needsWelcome(old), true);
  assert.equal(
    welcomeGate({ ...desktop, onboarded: true, welcomed: !needsWelcome(old) }),
    "welcome",
  );
  // The old answers stay as they were.
  assert.equal(old.nudges.tmdb, true);
  // Kids profiles and Pier classic still skip it on that same data.
  assert.equal(welcomeGate({ ...desktop, kid: true, onboarded: true, welcomed: false }), "none");
  assert.equal(
    welcomeGate({ ...desktop, classic: true, onboarded: true, welcomed: false }),
    "none",
  );
  assert.equal(
    welcomeGate({ ...desktop, bigPicture: true, onboarded: true, welcomed: false }),
    "none",
  );
});

test("once the welcome marker is saved it never opens again", () => {
  const done = parseOnboardingFlags(
    JSON.stringify({ onboarded: true, nudges: {}, welcome: WELCOME_VERSION }),
  );
  assert.equal(needsWelcome(done), false);
  assert.equal(welcomeGate({ ...desktop, onboarded: true, welcomed: !needsWelcome(done) }), "none");
  // A fresh install has neither, and a fresh kid still gets the original setup.
  const fresh = parseOnboardingFlags(null);
  assert.equal(needsWelcome(fresh), true);
  assert.equal(
    welcomeGate({ ...desktop, kid: true, onboarded: false, welcomed: false }),
    "classic",
  );
});
