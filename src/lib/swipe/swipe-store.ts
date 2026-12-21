import { useSyncExternalStore } from "react";
import {
  matchedCard,
  startGame,
  undoVote,
  vote,
  type Person,
  type SwipeCard,
  type SwipeGame,
} from "./deck";

/** The one game this computer runs. A phone only sends answers; they are judged here. */
export type SwipeState = {
  open: boolean;
  game: SwipeGame | null;
  /** The second person uses a phone instead of taking turns at this screen. */
  phone: boolean;
  /** That phone has the titles on its screen. */
  joined: boolean;
  /** Someone pressed Play on the phone. The screen here starts it. */
  playAsked: boolean;
};

/** What a connected phone gets: the titles, its own answers so far, and how it ended. */
export type SwipeShared = {
  id: string;
  cards: SwipeCard[];
  answered: string[];
  match: string | null;
};

const CLOSED: SwipeState = {
  open: false,
  game: null,
  phone: false,
  joined: false,
  playAsked: false,
};
let state = CLOSED;
const listeners = new Set<() => void>();

function set(next: SwipeState) {
  if (next === state) return;
  state = next;
  for (const listener of listeners) listener();
}

export function subscribeSwipe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useSwipe = (): SwipeState =>
  useSyncExternalStore(
    subscribeSwipe,
    () => state,
    () => CLOSED,
  );

export const openSwipe = () => set({ ...CLOSED, open: true });
export const closeSwipe = () => set(CLOSED);
export const resetSwipe = () => set({ ...CLOSED, open: state.open });

export function beginSwipe(cards: readonly SwipeCard[], phone: boolean): void {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  set({ ...CLOSED, open: true, game: startGame(id, cards), phone });
}

/** Carry on in turns when no phone turns up. */
export const swipeWithoutPhone = () => set({ ...state, phone: false, joined: false });

export function swipeVote(person: Person, cardId: string, like: boolean): void {
  if (!state.game) return;
  const game = vote(state.game, person, cardId, like);
  if (game !== state.game) set({ ...state, game });
}

export function swipeUndo(person: Person): void {
  if (!state.game) return;
  const game = undoVote(state.game, person);
  if (game !== state.game) set({ ...state, game });
}

/** From the phone. An answer for an older game, or when no phone is playing, is dropped. */
export function swipeFromPhone(gameId: string, answer?: { cardId: string; like: boolean }): void {
  if (!state.phone || state.game?.id !== gameId) return;
  if (!state.joined) set({ ...state, joined: true });
  if (answer) swipeVote(1, answer.cardId, answer.like);
}

export function swipePlayFromPhone(gameId: string): void {
  if (state.phone && state.game?.id === gameId && state.game.match)
    set({ ...state, playAsked: true });
}

export function swipeShared(): SwipeShared | null {
  const { game, phone } = state;
  if (!game || !phone) return null;
  return {
    id: game.id,
    cards: [...game.cards],
    answered: Object.keys(game.votes[1]),
    match: matchedCard(game)?.id ?? null,
  };
}
