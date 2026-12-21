import "./_localstorage-stub.ts";
// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import assert from "node:assert/strict";
// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import test from "node:test";
import type { SportsGame } from "../src/lib/sports/espn-types.ts";
import { dayTimeline, pickLead, shortList } from "../src/lib/sports/front-page.ts";
import { stripGames, stripLeagues } from "../src/lib/sports/score-strip.ts";
import { teamColor } from "../src/lib/sports/team-profile.ts";
import { loadStoredSettings } from "../src/lib/settings/load.ts";

const HOUR = 3_600_000;
const NOW = new Date(2026, 11, 19, 15, 0).getTime();
const side = (id: string) => ({
  id,
  name: `Team ${id}`,
  abbr: id,
  logo: "",
  score: "1",
  winner: false,
});
const game = (id: string, state: string, hours: number, extra = {}) =>
  ({
    id,
    league: "NBA",
    state,
    detail: "",
    startMs: NOW + hours * HOUR,
    away: side(`a${id}`),
    home: side(`h${id}`),
    ...extra,
  }) as SportsGame;
const follow = (id: string) => ({
  id,
  leagueKey: "NBA",
  group: "basketball",
  name: `Team ${id}`,
  abbr: id,
  logo: "",
});
const ids = (games: SportsGame[]) => games.map((item) => item.id);

test("today runs by time, with what is on between what is over and what is next", () => {
  const day = dayTimeline(
    [
      game("late", "pre", 5),
      game("soon", "pre", 1),
      game("done", "post", -4),
      game("live", "in", -1),
      game("overnight", "in", -17),
      game("delayed", "pre", -0.5),
      game("tomorrow", "pre", 20),
      game("yesterday", "post", -20),
      game("tba", "pre", 2, { dateOnly: "2026-12-19" }),
      game("saved", "in", -2, { savedAt: 1 }),
    ],
    [],
    NOW,
  );
  assert.deepEqual(ids(day.earlier), ["done"]);
  assert.deepEqual(ids(day.now), ["overnight", "saved", "live", "delayed"]);
  assert.deepEqual(ids(day.later), ["soon", "late"]);
  assert.deepEqual(ids(day.anytime), ["tba"]);
});

test("the big game is yours when it is on, else any live one, else the next", () => {
  const live = game("1", "in", -1);
  const mine = game("2", "in", -1);
  const next = game("3", "pre", 3);
  assert.equal(pickLead([live, mine], [next], [follow("h2")], NOW)?.id, "2");
  assert.equal(pickLead([live], [next], [follow("h3")], NOW)?.id, "1");
  assert.equal(pickLead([], [next, game("4", "pre", 5)], [follow("h4")], NOW)?.id, "4");
  assert.equal(pickLead([{ ...live, savedAt: 1 }], [next], [], NOW)?.id, "3");
  assert.equal(pickLead([], [], [], NOW), undefined);
});

test("a short list never drops a followed team", () => {
  const games = Array.from({ length: 12 }, (_, i) => game(String(i), "pre", i));
  assert.deepEqual(ids(shortList(games, [follow("h9")], 3)), ["0", "1", "2", "9"]);
  assert.equal(shortList(games.slice(0, 5), [], 3).length, 5);
});

test("the score strip puts your teams first and asks your leagues first", () => {
  assert.deepEqual(stripLeagues([follow("1")], ["NFL", "NBA"]), ["NBA", "NFL"]);
  const games = [
    game("other-later", "pre", 1),
    game("mine-done", "post", -3),
    game("other-live", "in", -1),
    game("mine-next", "pre", 2),
    game("mine-live", "in", -1),
    game("mine-tomorrow", "pre", 24),
  ];
  const teams = ["hmine-done", "hmine-next", "hmine-live", "hmine-tomorrow"].map(follow);
  assert.deepEqual(ids(stripGames(games, teams, NOW)), [
    "mine-live",
    "other-live",
    "mine-next",
    "mine-done",
  ]);
});

test("a team's color skips black, white, gray and anything that is not a color", () => {
  assert.equal(teamColor("a71930", "000000"), "#a71930");
  assert.equal(teamColor("000000", "FB4F14"), "#fb4f14");
  assert.equal(teamColor("ffffff", "#c4ced4", "url(x)", null), undefined);
});

test("new settings start off, and the close game alert follows the reminders", () => {
  const load = (saved: object) => {
    localStorage.setItem("harbor.settings", JSON.stringify(saved));
    const { sportsScoreStrip, sportsCloseGameAlerts } = loadStoredSettings();
    return [sportsScoreStrip, sportsCloseGameAlerts];
  };
  assert.deepEqual(load({}), [false, false]);
  assert.deepEqual(load({ sportsTeamReminders: true }), [false, true]);
  assert.deepEqual(load({ sportsTeamReminders: true, sportsCloseGameAlerts: false }), [
    false,
    false,
  ]);
  assert.deepEqual(load({ sportsScoreStrip: "yes", sportsCloseGameAlerts: 1 }), [false, false]);
});
