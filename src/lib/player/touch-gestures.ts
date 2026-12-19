// Fingers on the video, the same as in the iPhone app: double tap to skip, swipe along to seek, swipe
// up or down for sound and brightness, pinch to fill, hold for the faster speed.
export type Side = "left" | "middle" | "right";
export type Touch = { id: number; x: number; y: number };

export type TouchGestureActions = {
  size: () => { width: number; height: number };
  canSeek: () => boolean;
  /** One tap, once it is clear that no second one follows. */
  onTap: () => void;
  onDoubleTap: (side: Side) => void;
  /** `part` is how far the finger went, as a part of the width. The first call says 0. */
  onScrub: (part: number) => void;
  onScrubEnd: (keep: boolean) => void;
  /** `part` is up minus down, as a part of the height. The first call says 0. */
  onSlide: (side: "left" | "right", part: number) => void;
  onPinch: (wider: boolean) => void;
  onHold: () => void;
  onHoldEnd: () => void;
};

const TAP_GAP_MS = 260;
const HOLD_MS = 450;
const DECIDE_PX = 10;
/** The edges belong to the system: back swipe, notifications, home. */
const EDGE_X = 24;
const EDGE_Y = 28;

type Mode = "waiting" | "scrub" | "left" | "right" | "pinch" | "hold" | "nothing";

export function createTouchGestures(act: TouchGestureActions) {
  const down = new Map<number, Touch>();
  let mode: Mode = "nothing";
  let start: Touch = { id: -1, x: 0, y: 0 };
  let origin = start;
  let spread = 0;
  let pinched = false;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let tapTimer: ReturnType<typeof setTimeout> | undefined;
  let lastTap: { at: number; side: Side } | null = null;

  const sideOf = (x: number): Side => {
    const third = act.size().width / 3;
    return x < third ? "left" : x > third * 2 ? "right" : "middle";
  };
  const distance = () => {
    const [a, b] = [...down.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const stop = (keep: boolean) => {
    clearTimeout(holdTimer);
    if (mode === "scrub") act.onScrubEnd(keep);
    if (mode === "hold") act.onHoldEnd();
    mode = "nothing";
  };

  const tap = (touch: Touch, at: number) => {
    const side = sideOf(touch.x);
    if (lastTap && at - lastTap.at < TAP_GAP_MS && lastTap.side === side) {
      clearTimeout(tapTimer);
      // Each further tap on the same side counts again. In the middle a third tap is a new first one.
      lastTap = side === "middle" ? null : { at, side };
      act.onDoubleTap(side);
      return;
    }
    clearTimeout(tapTimer);
    lastTap = { at, side };
    tapTimer = setTimeout(act.onTap, TAP_GAP_MS);
  };

  return {
    start(touch: Touch) {
      down.set(touch.id, touch);
      if (down.size === 1) {
        mode = "waiting";
        start = origin = touch;
        clearTimeout(holdTimer);
        holdTimer = setTimeout(() => {
          if (mode !== "waiting") return;
          mode = "hold";
          act.onHold();
        }, HOLD_MS);
      } else if (down.size === 2) {
        stop(false);
        mode = "pinch";
        pinched = false;
        spread = distance();
      } else stop(false);
    },
    move(touch: Touch) {
      if (!down.has(touch.id)) return;
      down.set(touch.id, touch);
      const { width, height } = act.size();
      if (mode === "pinch") {
        if (pinched || down.size !== 2 || spread < 1) return;
        const scale = distance() / spread;
        if (scale > 1.12 || scale < 0.9) {
          pinched = true;
          act.onPinch(scale > 1);
        }
        return;
      }
      if (touch.id !== start.id) return;
      if (mode === "waiting") {
        const dx = touch.x - start.x;
        const dy = touch.y - start.y;
        if (Math.abs(dx) <= DECIDE_PX && Math.abs(dy) <= DECIDE_PX) return;
        clearTimeout(holdTimer);
        // Counted from where the direction was decided, so nothing jumps.
        origin = touch;
        const inside =
          start.x >= EDGE_X && start.x <= width - EDGE_X && start.y >= EDGE_Y && start.y <= height - EDGE_Y;
        if (!inside) mode = "nothing";
        else if (Math.abs(dx) > Math.abs(dy)) mode = act.canSeek() ? "scrub" : "nothing";
        else mode = start.x > width / 2 ? "right" : "left";
      }
      if (mode === "scrub") act.onScrub((touch.x - origin.x) / Math.max(width, 1));
      else if (mode === "left" || mode === "right")
        act.onSlide(mode, (origin.y - touch.y) / Math.max(height * 0.7, 1));
    },
    end(touch: Touch, at: number) {
      if (!down.delete(touch.id)) return;
      const tapped = mode === "waiting";
      if (mode === "pinch") {
        if (down.size === 0) mode = "nothing";
        return;
      }
      if (touch.id !== start.id) return;
      stop(true);
      if (tapped) tap(touch, at);
    },
    cancel() {
      down.clear();
      stop(false);
    },
    dispose() {
      clearTimeout(tapTimer);
      down.clear();
      stop(false);
    },
  };
}

/** A swipe over the whole width is two minutes, or a quarter of a long film, ten minutes at most. */
export function scrubSpan(duration: number): number {
  return Math.min(Math.max(duration * 0.25, 120), 600);
}
