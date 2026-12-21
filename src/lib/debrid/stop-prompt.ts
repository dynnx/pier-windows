import type { DebridStore } from "./types";
import { debridIsDown, internetWorks, type DebridStop } from "./stopped";

export type DebridStopChoice = "again" | "pick" | "direct" | "close";

export type DebridStopRequest = {
  stop: DebridStop;
  /** A video is paused behind the dialog. */
  inVideo: boolean;
  /** This source can play without debrid and the settings let it. */
  canDirect: boolean;
  /** The yes is for saving the video, not for watching it. */
  saving?: boolean;
  canPick?: boolean;
  /** Asked quietly while the dialog is open. */
  services?: readonly Pick<DebridStore, "slug" | "account">[];
  /** Asks debrid again behind the dialog. It closes when that worked and says why when not. */
  tryAgain?: () => Promise<DebridStop | null>;
  /** Asks again at once: Play was pressed while debrid was still stopped. */
  askAtOnce?: boolean;
};

export type DebridStopState =
  | { open: false }
  | { open: true; request: DebridStopRequest; back: boolean; busy: boolean };

export const DEBRID_RECHECK_MS = 15_000;
const CHECK_TIMEOUT_MS = 12_000;

const closed: DebridStopState = { open: false };
let state: DebridStopState = closed;
let answer: ((choice: DebridStopChoice) => void) | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let turn = 0;
const listeners = new Set<() => void>();

function publish(next: DebridStopState): void {
  state = next;
  for (const listener of listeners) listener();
}

function stopChecking(): void {
  turn++;
  if (timer != null) clearInterval(timer);
  timer = null;
}

async function answersAgain(request: DebridStopRequest): Promise<boolean> {
  const services = request.services ?? [];
  if (request.stop.kind === "no-internet" && services.length === 0) return internetWorks();
  const replies = await Promise.all(
    services.map(async (service) => {
      try {
        const reply = await service.account(AbortSignal.timeout(CHECK_TIMEOUT_MS));
        return reply.ok || (reply.code !== "aborted" && !debridIsDown({ ...reply, slug: "" }));
      } catch {
        return false;
      }
    }),
  );
  return replies.some(Boolean);
}

function startChecking(request: DebridStopRequest): void {
  stopChecking();
  // Only these two pass by themselves. A wrong key or a missing file doesn't.
  if (request.stop.kind !== "offline" && request.stop.kind !== "no-internet") return;
  const mine = turn;
  let busy = false;
  timer = setInterval(() => {
    if (busy) return;
    busy = true;
    void answersAgain(request).then((back) => {
      busy = false;
      if (!back || mine !== turn || !state.open) return;
      stopChecking();
      publish({ open: true, request, back: true, busy: false });
    });
  }, DEBRID_RECHECK_MS);
}

/** Shows the dialog and waits for a button. It never starts anything by itself. */
export function askDebridStop(request: DebridStopRequest): Promise<DebridStopChoice> {
  const previous = answer;
  answer = null;
  previous?.("close");
  publish({ open: true, request, back: false, busy: false });
  startChecking(request);
  const choice = new Promise<DebridStopChoice>((resolve) => {
    answer = resolve;
  });
  if (request.askAtOnce) answerDebridStop("again");
  return choice;
}

async function askAgainBehind(
  request: DebridStopRequest,
  tryAgain: () => Promise<DebridStop | null>,
  back: boolean,
): Promise<void> {
  stopChecking();
  publish({ open: true, request, back, busy: true });
  const mine = answer;
  const stop = await tryAgain().catch((): DebridStop => ({ kind: "refused" }));
  if (!state.open || answer !== mine) return;
  if (stop) {
    const next = { ...request, stop };
    publish({ open: true, request: next, back: false, busy: false });
    startChecking(next);
    return;
  }
  answer = null;
  publish(closed);
  mine?.("again");
}

export function answerDebridStop(choice: DebridStopChoice): void {
  if (!state.open) return;
  if (choice === "direct" && (!state.request.canDirect || state.back)) return;
  if (choice === "again" && state.busy) return;
  if (choice === "again" && state.request.tryAgain) {
    void askAgainBehind(state.request, state.request.tryAgain, state.back);
    return;
  }
  const resolve = answer;
  answer = null;
  stopChecking();
  publish(closed);
  resolve?.(choice);
}

export function getDebridStop(): DebridStopState {
  return state;
}

export function subscribeDebridStop(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The buttons in order. The first one is the main one. */
export function debridStopButtons(open: {
  request: DebridStopRequest;
  back: boolean;
  busy?: boolean;
}): {
  choice: DebridStopChoice;
  label: string;
}[] {
  const { request, back, busy } = open;
  const pick = request.canPick === false ? [] : [{ choice: "pick", label: "Pick another source" } as const];
  if (back)
    return [{ choice: "again", label: busy ? "Trying again…" : request.inVideo ? "Resume" : "Play" } as const, ...pick];
  const again =
    request.stop.kind === "missing" || request.stop.kind === "no-account"
      ? []
      : [{ choice: "again", label: busy ? "Trying again…" : "Try again" } as const];
  const direct = request.canDirect
    ? [
        {
          choice: "direct",
          label: request.saving ? "Download without debrid" : "Play without debrid",
        } as const,
      ]
    : [];
  return [...again, ...pick, ...direct];
}
