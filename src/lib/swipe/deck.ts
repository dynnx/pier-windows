/**
 * Swipe to choose, as plain rules: two people answer the same titles, and the first title both said
 * yes to is the match. No screen and no network in here.
 */

export type SwipeCard = {
  id: string;
  type: "movie" | "series";
  name: string;
  year?: string;
  poster: string;
};

export type Person = 0 | 1;
type Votes = Readonly<Record<string, boolean>>;

export type SwipeGame = {
  id: string;
  cards: readonly SwipeCard[];
  votes: readonly [Votes, Votes];
  /** The id of the first title both liked. */
  match: string | null;
};

export const DECK_SIZE = 30;
/** Cards one person answers before handing over, so nobody waits long and nobody sees a yes. */
export const ROUND = 5;

type Candidate = {
  id: string;
  type: string;
  name: string;
  poster?: string | null;
  year?: string | null;
};

/** The titles for one game: each once, each with a poster, in the order given. */
export function buildDeck(candidates: readonly Candidate[], size = DECK_SIZE): SwipeCard[] {
  const ids = new Set<string>();
  const names = new Set<string>();
  const deck: SwipeCard[] = [];
  for (const { id, type, name, poster, year } of candidates) {
    if (deck.length >= size) break;
    if ((type !== "movie" && type !== "series") || !id || !name.trim() || !poster) continue;
    // The same film can come from two lists under two ids.
    const key = `${type}:${name.trim().toLowerCase()}:${year ?? ""}`;
    if (ids.has(id) || names.has(key)) continue;
    ids.add(id);
    names.add(key);
    deck.push({ id, type, name, poster, ...(year ? { year } : {}) });
  }
  return deck;
}

/** One from each list in turn, so a deck of films and shows is not all films first. */
export function interleave<T>(a: readonly T[], b: readonly T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }
  return out;
}

export function startGame(id: string, cards: readonly SwipeCard[]): SwipeGame {
  return { id, cards, votes: [{}, {}], match: null };
}

/** The first answer counts. Unknown titles, second answers and anything after a match do nothing. */
export function vote(game: SwipeGame, person: Person, cardId: string, like: boolean): SwipeGame {
  if (game.match || Object.hasOwn(game.votes[person], cardId)) return game;
  if (!game.cards.some((card) => card.id === cardId)) return game;
  const mine = { ...game.votes[person], [cardId]: like };
  const other = game.votes[person === 0 ? 1 : 0];
  return {
    ...game,
    votes: person === 0 ? [mine, other] : [other, mine],
    match: like && Object.hasOwn(other, cardId) && other[cardId] ? cardId : null,
  };
}

/** Takes back the last answer of `person`, but never one that already made the match. */
export function undoVote(game: SwipeGame, person: Person): SwipeGame {
  if (game.match) return game;
  const last = game.cards.filter((card) => Object.hasOwn(game.votes[person], card.id)).pop();
  if (!last) return game;
  const { [last.id]: _, ...mine } = game.votes[person];
  return { ...game, votes: person === 0 ? [mine, game.votes[1]] : [game.votes[0], mine] };
}

export function answered(game: SwipeGame, person: Person): number {
  return Object.keys(game.votes[person]).length;
}

export function nextCard(game: SwipeGame, person: Person): SwipeCard | null {
  if (game.match) return null;
  return game.cards.find((card) => !Object.hasOwn(game.votes[person], card.id)) ?? null;
}

export function matchedCard(game: SwipeGame): SwipeCard | null {
  return game.cards.find((card) => card.id === game.match) ?? null;
}

/** Both went through everything and never agreed. */
export function noMatch(game: SwipeGame): boolean {
  return !game.match && !nextCard(game, 0) && !nextCard(game, 1);
}

/**
 * Whose turn it is on a shared screen. Whoever ends a round also starts the next one, which halves
 * how often the screen changes hands.
 */
export function turnOf(game: SwipeGame): Person {
  for (let start = 0, round = 0; start < game.cards.length; start += ROUND, round++) {
    const end = Math.min(start + ROUND, game.cards.length);
    const first: Person = round % 2 === 0 ? 0 : 1;
    if (answered(game, first) < end) return first;
    const second: Person = first === 0 ? 1 : 0;
    if (answered(game, second) < end) return second;
  }
  return 0;
}

/** How far a card has to travel, or how fast it has to leave, to count as an answer. */
export function swipeAnswer(dx: number, velocity: number, width: number): boolean | null {
  const far = Math.abs(dx) > Math.min(140, width * 0.3);
  const flung =
    Math.abs(velocity) > 0.55 && Math.abs(dx) > 30 && Math.sign(velocity) === Math.sign(dx);
  return far || flung ? dx > 0 : null;
}
