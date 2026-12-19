import { useEffect, useRef, type RefObject } from "react";
import { createSwipe, listenPinch, sideScrollerUnder, type SwipeDirection } from "./trackpad";

/** Two fingers in a reader: a swipe turns the page, a pinch makes it bigger or smaller. */
export function useReaderTrackpad(
  ref: RefObject<HTMLElement | null>,
  params: {
    enabled: boolean;
    /** Null where pages are not turned sideways, so the page scrolls as always. */
    onTurn: ((direction: SwipeDirection) => void) | null;
    /** The size now; null where a pinch does nothing. */
    size: number | null;
    onSize: (size: number, done: boolean) => void;
  },
): void {
  const latest = useRef(params);
  latest.current = params;
  const turns = params.onTurn !== null;
  const { enabled } = params;

  useEffect(() => {
    const element = ref.current;
    if (!element || !enabled) return;
    let from = 1;
    let size = 1;
    let frame = 0;
    const stopPinch = listenPinch(element, {
      onStart: () => {
        from = size = latest.current.size ?? 1;
      },
      onScale: (scale) => {
        if (latest.current.size === null) return;
        size = from * scale;
        frame ||= requestAnimationFrame(() => {
          frame = 0;
          latest.current.onSize(size, false);
        });
      },
      onEnd: () => {
        cancelAnimationFrame(frame);
        frame = 0;
        if (latest.current.size !== null) latest.current.onSize(size, true);
      },
    });
    const swipe = createSwipe({
      distance: 60,
      allowed: (direction, e) => {
        if (!latest.current.onTurn) return false;
        // A page made wider than the window moves first. It turns from its edge.
        const wide = sideScrollerUnder((e as WheelEvent).target);
        if (!wide) return true;
        if (!element.contains(wide)) return true;
        const left = wide.scrollLeft;
        const room = wide.scrollWidth - wide.clientWidth;
        const rtl = getComputedStyle(wide).direction === "rtl";
        const fromLeft = rtl ? left + room : left;
        return direction === "right" ? fromLeft <= 1 : fromLeft >= room - 1;
      },
      onSwipe: (direction) => latest.current.onTurn?.(direction),
    });
    const onWheel = (e: WheelEvent) => {
      if (e.defaultPrevented || !swipe.wheel(e)) return;
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
    };
    if (turns) element.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      cancelAnimationFrame(frame);
      stopPinch();
      element.removeEventListener("wheel", onWheel);
      swipe.dispose();
    };
  }, [ref, enabled, turns]);
}
