import "./_localstorage-stub.ts";
// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import assert from "node:assert/strict";
// @ts-expect-error Node test types are intentionally outside the browser-only tsconfig.
import test from "node:test";
import type { SportsGame } from "../src/lib/sports/espn-types.ts";
import {
  closeGameLink,
  closeGamesToTell,
  closeGameText,
  isCloseGame,
  readCloseGames,
  writeCloseGames,
} from "../src/lib/sports/close-game.ts";
import { gameKey } from "../src/lib/sports/hub-cache.ts";
import { kindForDeepLink } from "../src/lib/notice-center/notice-store.ts";
import { parseHarborOpen } from "../src/lib/deep-link.ts";

const side = (id: string, name: string, score: string) => ({
  id,
  name,
  abbr: name,
  logo: "",
  score,
  winner: false,
});
const game = (league: string, detail: string, away: string, home: string, extra = {}) =>
  ({
    id: "77",
    league,
    state: "in",
    detail,
    startMs: Date.now() - 3_600_000,
    away: side("1", "Falcons", away),
    home: side("2", "Browns", home),
    ...extra,
  }) as SportsGame;

test("each sport has its own idea of late and close", () => {
  const cases: [string, string, string, string, string, boolean][] = [
    ["football", "NFL", "4:59 - 4th", "20", "27", true],
    ["football", "NFL", "4:59 - 4th", "17", "27", false],
    ["football", "NFL", "5:30 - 4th", "20", "20", false],
    ["football", "NFL", "2:00 - 3rd", "20", "20", false],
    ["football", "NFL", "7:00 - OT", "20", "20", true],
    ["football", "NFL", "End of 4th", "20", "20", true],
    ["football", "NFL", "End of 4th", "20", "23", false],
    ["football", "NFL", "Halftime", "20", "20", false],
    ["basketball", "NBA", "2:40 - 4th", "101", "106", true],
    ["basketball", "NBA", "42.1 - 4th", "101", "104", true],
    ["basketball", "NBA", "42.1 - 4th", "101", "107", false],
    ["basketball", "NBA", "2:40 - 2nd", "50", "50", false],
    ["basketball", "NCAAB", "2:40 - 2nd", "70", "71", true],
    ["hockey", "NHL", "4:10 - 3rd", "2", "3", true],
    ["hockey", "NHL", "4:10 - 3rd", "1", "3", false],
    ["hockey", "NHL", "Shootout", "3", "3", true],
    ["soccer", "EPL", "81'", "1", "1", true],
    ["soccer", "EPL", "90'+4'", "2", "1", true],
    ["soccer", "EPL", "45'+2'", "1", "1", false],
    ["soccer", "EPL", "88'", "3", "1", false],
    ["soccer", "EPL", "HT", "0", "0", false],
    ["baseball", "MLB", "Bot 9th", "4", "5", true],
    ["baseball", "MLB", "Top 3rd", "4", "4", false],
    ["baseball", "MLB", "Top 8th", "1", "5", false],
    ["golf", "PGA", "Round 4", "1", "1", false],
  ];
  for (const [group, league, detail, away, home, want] of cases)
    assert.equal(
      isCloseGame(game(league, detail, away, home), group),
      want,
      `${league} ${detail} ${away}-${home}`,
    );
});

test("a game that is over, saved from before or without a score is never close", () => {
  assert.equal(
    isCloseGame(game("NFL", "0:10 - 4th", "20", "20", { state: "post" }), "football"),
    false,
  );
  assert.equal(
    isCloseGame(game("NFL", "0:10 - 4th", "20", "20", { savedAt: 1 }), "football"),
    false,
  );
  assert.equal(isCloseGame(game("NFL", "0:10 - 4th", "", ""), "football"), false);
});

test("a followed team's close game is told once", () => {
  const close = game("NFL", "1:00 - 4th", "20", "21");
  const team = {
    id: "1",
    leagueKey: "NFL",
    group: "football",
    name: "Falcons",
    abbr: "",
    logo: "",
  };
  assert.deepEqual(closeGamesToTell([close, close], [team], {}), [close]);
  assert.deepEqual(closeGamesToTell([close], [{ ...team, id: "9", name: "Bears" }], {}), []);
  writeCloseGames({ [gameKey(close)]: { game: close, at: Date.now() } });
  const told = readCloseGames();
  assert.deepEqual(closeGamesToTell([close], [team], told), []);
  // The link in the notification finds the same game again.
  const link = parseHarborOpen(closeGameLink(close));
  assert.equal(link?.type, "sports");
  assert.equal(told[link!.id].game.id, "77");
  assert.equal(kindForDeepLink(closeGameLink(close)), "alert");
  // Two days later it is forgotten.
  assert.deepEqual(readCloseGames(Date.now() + 3 * 86_400_000), {});
});

test("hidden scores stay hidden, the tie included", () => {
  const say = (text: string) => text;
  const tied = game("NFL", "1:00 - 4th", "20", "20");
  const open = closeGameText(tied, false, say);
  assert.equal(open.title, "Tied late");
  assert.match(open.body, /20/);
  const hidden = closeGameText(tied, true, say);
  assert.deepEqual(hidden, { title: "Close game", body: "Falcons · Browns" });
  assert.deepEqual(closeGameText(game("NFL", "1:00 - 4th", "20", "21"), true, say), hidden);
});
