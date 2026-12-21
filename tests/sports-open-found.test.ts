import assert from "node:assert/strict";
import test from "node:test";
import type { SportsGame } from "../src/lib/sports/espn";
import {
  askForTeam,
  findGame,
  forgetAskedTeam,
  getAskedTeam,
  leaguesNamed,
} from "../src/lib/sports/open-found";
import type { SportsEventHit } from "../src/lib/sports/search-events";

const hit = (row: Record<string, string | null>): SportsEventHit => ({
  id: row.idEvent!,
  name: row.strEvent!,
  league: row.strLeague!,
  startMs: Date.parse(`${row.strTimestamp}Z`),
  row,
});
const falcons = hit({
  idEvent: "2475615",
  strEvent: "Atlanta Falcons vs New Orleans Saints",
  strLeague: "NFL",
  idLeague: "4391",
  strHomeTeam: "Atlanta Falcons",
  strAwayTeam: "New Orleans Saints",
  strTimestamp: "2027-01-04T01:20:00",
  strStatus: "NS",
});
const side = (name: string) => ({ id: "1", name, abbr: "", logo: "", score: "", winner: false });
const board = (home: string, away: string, startMs = falcons.startMs): SportsGame => ({
  id: `${home}-${away}`,
  league: "NFL",
  state: "pre",
  detail: "",
  startMs,
  home: side(home),
  away: side(away),
});

test("a game found by search opens the same game on its league's scoreboard", async () => {
  const asked: string[] = [];
  const found = await findGame(
    falcons,
    async (key) => {
      asked.push(key);
      return [
        board("Dallas Cowboys", "Los Angeles Rams"),
        board("Atlanta Falcons", "New Orleans Saints"),
      ];
    },
    true,
  );
  assert.deepEqual(asked, ["NFL@20270103@day"]);
  assert.equal(found?.game.id, "Atlanta Falcons-New Orleans Saints");
  assert.equal(found?.related, undefined);
});

test("an earlier meeting, a missing game or a failing scoreboard keeps the published page", async () => {
  const day = 24 * 60 * 60 * 1000;
  for (const slice of [
    async () => [board("Atlanta Falcons", "New Orleans Saints", falcons.startMs - 30 * day)],
    async () => [],
    async () => {
      throw new Error("offline");
    },
  ]) {
    const found = await findGame(falcons, slice, true);
    assert.equal(found?.game.id, "2475615");
    assert.equal(found?.game.source, "thesportsdb-hub");
    assert.equal(found?.related?.length, 1);
  }
});

test("no scoreboard is asked before the Sports notice is agreed to", async () => {
  const found = await findGame(falcons, async () => assert.fail("asked a scoreboard"), false);
  assert.equal(found?.game.id, "2475615");
});

test("a league Pier does not know keeps its own name", async () => {
  const gambia = hit({ ...falcons.row, idLeague: "5238", strLeague: "Gambia GFA League" } as never);
  const found = await findGame(gambia, async () => assert.fail("asked a scoreboard"), true);
  assert.equal(found?.game.league, "Gambia GFA League");
  assert.equal(leaguesNamed("", "English Premier League")[0]?.key, "EPL");
});

test("a team is asked for with its league, and forgotten again", () => {
  askForTeam({
    id: "1",
    leagueKey: "NFL",
    group: "football",
    name: "Atlanta Falcons",
    abbr: "ATL",
    logo: "",
  });
  assert.deepEqual(getAskedTeam(), { id: "1", name: "Atlanta Falcons", logo: "", league: "NFL" });
  forgetAskedTeam();
  assert.equal(getAskedTeam(), null);
});
