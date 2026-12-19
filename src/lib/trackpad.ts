// Two fingers on a trackpad. They arrive as wheel events, the same as a mouse wheel, so the first
// job is to tell the two apart: a mouse wheel keeps doing what it always did.

export type WheelInput = {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  ctrlKey?: boolean;
  wheelDeltaX?: number;
  wheelDeltaY?: number;
  /** WebKit on a Mac: natural scrolling is on, so the page follows the fingers. */
  webkitDirectionInvertedFromDevice?: boolean;
};

/** Without a wheel event for this long the fingers are off and the glide after them is over. */
export const TRACKPAD_GAP_MS = 160;
/** One notch of a mouse wheel on a Mac is always a multiple of this. */
const MAC_NOTCH = 4.000244140625;

export function fromTrackpad(e: WheelInput): boolean {
  if (e.deltaMode !== 0) return false;
  const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
  const delta = Math.abs(sideways ? e.deltaX : e.deltaY);
  if (delta === 0) return false;
  const ticks = Math.abs((sideways ? e.wheelDeltaX : e.wheelDeltaY) ?? 0);
  if (ticks >= 120 && ticks % 120 === 0) return false;
  if (!ticks && delta >= 100) return false;
  if (Number.isInteger(delta)) return true;
  const notches = delta / MAC_NOTCH;
  return Math.abs(notches - Math.round(notches)) > 0.001;
}

/** Where the fingers went: right and down are positive. */
export function fingerTravel(e: WheelInput): { x: number; y: number } {
  // Only a Mac says which way it scrolls. Elsewhere up and down stay as the wheel has them.
  if (e.webkitDirectionInvertedFromDevice === undefined) return { x: -e.deltaX, y: e.deltaY };
  const sign = e.webkitDirectionInvertedFromDevice ? -1 : 1;
  return { x: sign * e.deltaX, y: sign * e.deltaY };
}

const DECIDE_PX = 8;
/** Finger travel from silent to full, long enough that a quick flick is no shock. */
const FULL_VOLUME_PX = 1000;

export type TrackpadActions = {
  width: () => number;
  canSeek: () => boolean;
  /** `part` is how far the fingers went, as a part of the width. The first call says 0. */
  onScrub: (part: number) => void;
  onScrubEnd: (keep: boolean) => void;
  /** `part` is up, as a part of the whole range. The first call says 0. */
  onVolume: (part: number) => void;
  onPinch: (wider: boolean) => void;
};

/** Two fingers on the video: sideways to seek, up or down for the sound, pinch to fill. */
export function createTrackpadGestures(act: TrackpadActions) {
  let mode: "none" | "waiting" | "scrub" | "volume" | "pinch" | "nothing" = "none";
  let x = 0;
  let y = 0;
  let spread = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const finish = (keep: boolean) => {
    clearTimeout(timer);
    const was = mode;
    mode = "none";
    if (was === "scrub") act.onScrubEnd(keep);
  };

  return {
    /** True when the event was for these gestures, false when it belongs to the mouse wheel. */
    wheel(e: WheelInput): boolean {
      if (mode === "none") {
        if (!fromTrackpad(e)) return false;
        mode = e.ctrlKey ? "pinch" : "waiting";
        x = y = spread = 0;
      }
      clearTimeout(timer);
      timer = setTimeout(() => finish(true), TRACKPAD_GAP_MS);
      if (mode === "pinch") {
        // Windows and Chrome tell of a pinch as a wheel with Control held.
        spread -= e.deltaY;
        if (Math.abs(spread) > 12) {
          mode = "nothing";
          act.onPinch(spread > 0);
        }
        return true;
      }
      const moved = fingerTravel(e);
      x += moved.x;
      y += moved.y;
      if (mode === "waiting") {
        if (Math.abs(x) + Math.abs(y) < DECIDE_PX) return true;
        if (Math.abs(x) > Math.abs(y) * 1.2) mode = act.canSeek() ? "scrub" : "nothing";
        else mode = "volume";
        // Counted from where the direction was decided, so nothing jumps.
        x = y = 0;
      }
      if (mode === "scrub") act.onScrub(x / Math.max(act.width(), 1));
      else if (mode === "volume") act.onVolume(-y / FULL_VOLUME_PX);
      return true;
    },
    dispose: () => finish(false),
  };
}

export type SwipeDirection = "left" | "right";

/**
 * One swipe sideways. It fires once per swipe, never again for the glide that follows it, and at
 * once for a new swipe made during that glide.
 */
export function createSwipe(act: {
  /** Finger travel that counts as a swipe. */
  distance: number;
  /** Asked when the swipe begins. False leaves the whole movement to the page. */
  allowed: (direction: SwipeDirection, e: WheelInput) => boolean;
  onSwipe: (direction: SwipeDirection) => void;
  /** How far along the swipe is, from 0 to 1. Null once it is over. */
  onProgress?: (direction: SwipeDirection, part: number | null) => void;
}) {
  let mode: "none" | "waiting" | "swipe" | "done" | "page" = "none";
  let direction: SwipeDirection = "right";
  let x = 0;
  let y = 0;
  let slowest = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const over = () => {
    if (mode === "swipe") act.onProgress?.(direction, null);
    mode = "none";
  };

  return {
    /** True when the event was used up here. */
    wheel(e: WheelInput): boolean {
      clearTimeout(timer);
      timer = setTimeout(over, TRACKPAD_GAP_MS);
      const moved = fingerTravel(e);
      const speed = Math.abs(moved.x);
      if (mode === "done") {
        slowest = Math.min(slowest, speed);
        // The glide only gets slower. Faster again means the fingers are back.
        if (speed <= slowest * 2 + 12) return true;
        mode = "none";
      }
      if (mode === "none") {
        mode = !e.ctrlKey && fromTrackpad(e) ? "waiting" : "page";
        x = y = 0;
      }
      if (mode === "page") return false;
      x += moved.x;
      y += moved.y;
      if (mode === "waiting") {
        if (Math.abs(x) + Math.abs(y) < DECIDE_PX) return false;
        direction = x > 0 ? "right" : "left";
        if (Math.abs(x) <= Math.abs(y) * 1.5 || !act.allowed(direction, e)) {
          mode = "page";
          return false;
        }
        mode = "swipe";
      }
      const part = ((direction === "right" ? 1 : -1) * x) / act.distance;
      if (part >= 1) {
        act.onProgress?.(direction, null);
        mode = "done";
        slowest = speed;
        act.onSwipe(direction);
      } else act.onProgress?.(direction, Math.max(0, part));
      return true;
    },
    dispose() {
      clearTimeout(timer);
      over();
    },
  };
}

/** Something under the pointer that scrolls sideways itself: a row, a wide page, a strip. */
export function sideScrollerUnder(from: EventTarget | null): HTMLElement | null {
  for (let node = from instanceof Element ? from : null; node; node = node.parentElement) {
    if (!(node instanceof HTMLElement) || node.scrollWidth <= node.clientWidth + 1) continue;
    const overflow = getComputedStyle(node).overflowX;
    if (overflow === "auto" || overflow === "scroll") return node;
  }
  return null;
}

/**
 * A pinch on the element. `scale` counts from 1 at the start of the pinch. WebKit has events of its
 * own for it; Chrome and WebView2 send wheel events with Control held.
 */
export function listenPinch(
  element: HTMLElement,
  act: { onStart: () => void; onScale: (scale: number) => void; onEnd: () => void },
): () => void {
  const scaleOf = (e: Event) => (e as Event & { scale?: number }).scale ?? 1;
  const start = (e: Event) => {
    e.preventDefault();
    act.onStart();
  };
  const change = (e: Event) => {
    e.preventDefault();
    act.onScale(scaleOf(e));
  };
  const end = (e: Event) => {
    e.preventDefault();
    act.onEnd();
  };
  let sum = 0;
  let running = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wheel = (e: WheelEvent) => {
    if (!e.ctrlKey || e.defaultPrevented || (!running && !fromTrackpad(e))) return;
    // The window would make all of Pier bigger for the same pinch.
    e.preventDefault();
    e.stopPropagation();
    if (!running) {
      running = true;
      sum = 0;
      act.onStart();
    }
    sum -= e.deltaY;
    act.onScale(Math.exp(sum / 100));
    clearTimeout(timer);
    timer = setTimeout(() => {
      running = false;
      act.onEnd();
    }, TRACKPAD_GAP_MS);
  };
  element.addEventListener("gesturestart", start);
  element.addEventListener("gesturechange", change);
  element.addEventListener("gestureend", end);
  element.addEventListener("wheel", wheel, { passive: false });
  return () => {
    clearTimeout(timer);
    element.removeEventListener("gesturestart", start);
    element.removeEventListener("gesturechange", change);
    element.removeEventListener("gestureend", end);
    element.removeEventListener("wheel", wheel);
  };
}
