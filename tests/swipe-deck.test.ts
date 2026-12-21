import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDeck,
  interleave,
  matchedCard,
  nextCard,
  noMatch,
  ROUND,
  startGame,
  swipeAnswer,
  turnOf,
  undoVote,
  vote,
  type SwipeGame,
} from "../src/lib/swipe/deck";
import {
  beginSwipe,
  closeSwipe,
  openSwipe,
  subscribeSwipe,
  swipeFromPhone,
  swipeShared,
  swipeVote,
} from "../src/lib/swipe/swipe-store";

const title = (n: number) => ({
  id: `tt${n}`,
  type: "movie",
  name: `Title ${n}`,
  poster: `p${n}.jpg`,
  year: "2020",
});
const deck = (count: number) => buildDeck(Array.from({ length: count }, (_, n) => title(n)));

test("a deck has each title once, only with a poster, and only films and shows", () => {
  const cards = buildDeck([
    title(1),
    title(1),
    { ...title(2), name: "title 1 " },
    { ...title(3), poster: undefined },
    { ...title(4), type: "channel" },
    { ...title(5), type: "series" },
  ]);
  assert.deepEqual(
    cards.map((c) => c.id),
    ["tt1", "tt5"],
  );
  assert.equal(buildDeck(Array.from({ length: 80 }, (_, n) => title(n))).length, 30);
});

test("films and shows take turns", () => {
  assert.deepEqual(interleave([1, 2, 3], [9]), [1, 9, 2, 3]);
});

test("the first title both like is the match, whoever answers last", () => {
  let game = startGame("g", deck(6));
  game = vote(game, 0, "tt0", false);
  game = vote(game, 0, "tt1", true);
  game = vote(game, 0, "tt2", true);
  assert.equal(game.match, null);
  game = vote(game, 1, "tt0", true);
  assert.equal(game.match, null);
  game = vote(game, 1, "tt2", true);
  assert.equal(matchedCard(game)?.id, "tt2");
  assert.equal(nextCard(game, 0), null);
  assert.equal(vote(game, 1, "tt1", true), game, "a match is final");
});

test("second answers and unknown titles are dropped", () => {
  const game = vote(startGame("g", deck(3)), 0, "tt0", false);
  assert.equal(vote(game, 0, "tt0", true), game);
  assert.equal(vote(game, 1, "nope", true), game);
  assert.equal(vote(game, 1, "toString", true), game);
});

test("undo takes back only your own last answer", () => {
  let game = vote(startGame("g", deck(3)), 0, "tt0", true);
  game = vote(game, 0, "tt1", false);
  game = vote(game, 1, "tt0", false);
  game = undoVote(game, 0);
  assert.equal(nextCard(game, 0)?.id, "tt1");
  assert.equal(nextCard(game, 1)?.id, "tt1");
});

test("it ends without a match when nobody agrees", () => {
  let game = startGame("g", deck(2));
  for (const id of ["tt0", "tt1"]) {
    assert.equal(noMatch(game), false);
    game = vote(vote(game, 0, id, true), 1, id, false);
  }
  assert.equal(noMatch(game), true);
});

test("one screen changes hands once per round", () => {
  let game: SwipeGame = startGame("g", deck(ROUND * 3 + 2));
  const turns: number[] = [];
  while (!noMatch(game)) {
    const who = turnOf(game);
    if (turns.at(-1) !== who) turns.push(who);
    game = vote(game, who, nextCard(game, who)!.id, false);
  }
  assert.deepEqual(turns, [0, 1, 0, 1, 0]);
});

test("a drag counts when it goes far or leaves fast, and not when it comes back", () => {
  assert.equal(swipeAnswer(150, 0, 320), true);
  assert.equal(swipeAnswer(-150, 0, 320), false);
  assert.equal(swipeAnswer(40, 0.9, 320), true);
  assert.equal(swipeAnswer(40, -0.9, 320), null);
  assert.equal(swipeAnswer(40, 0.1, 320), null);
});

test("a phone can answer only its own side of the game that is running", () => {
  let changes = 0;
  const stop = subscribeSwipe(() => changes++);
  openSwipe();
  beginSwipe(deck(3), false);
  assert.equal(swipeShared(), null, "taking turns shares nothing");
  beginSwipe(deck(3), true);
  const { id } = swipeShared()!;
  swipeFromPhone("old game", { cardId: "tt0", like: true });
  assert.deepEqual(swipeShared()!.answered, []);
  swipeFromPhone(id, { cardId: "tt0", like: true });
  assert.deepEqual(swipeShared()!.answered, ["tt0"]);
  assert.equal(swipeShared()!.match, null);
  swipeVote(0, "tt0", true);
  assert.equal(swipeShared()!.match, "tt0");
  closeSwipe();
  assert.equal(swipeShared(), null);
  assert.ok(changes > 4);
  stop();
});
