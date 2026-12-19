import { useEffect, useRef } from "react";
import { createSwipe, sideScrollerUnder } from "./trackpad";

/** Places where two fingers sideways already mean something else. */
const OWN_SWIPES = "[data-player-click-stage], [data-harbor-manga-reader], [data-own-swipe]";
const DISTANCE = 170;

/** A round arrow that follows the fingers in from the edge, so it is clear what is about to happen. */
function backArrow() {
  let node: HTMLDivElement | null = null;
  return (part: number | null) => {
    if (part === null) {
      node?.remove();
      node = null;
      return;
    }
    if (!node) {
      node = document.createElement("div");
      node.setAttribute("aria-hidden", "true");
      node.style.cssText =
        "position:fixed;inset-inline-start:0;top:50%;z-index:2147483000;pointer-events:none;width:44px;height:44px;margin-top:-22px;border-radius:22px;display:grid;place-items:center;background:rgb(20 20 22 / .86);color:#fff";
      node.innerHTML =
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>';
      if (document.documentElement.dir === "rtl") node.style.scale = "-1 1";
      document.body.appendChild(node);
    }
    const side = document.documentElement.dir === "rtl" ? -1 : 1;
    node.style.translate = `${side * (-44 + 60 * part)}px 0`;
    node.style.opacity = String(Math.min(1, part * 1.6));
  };
}

/** Two fingers to the right on a trackpad go one page back, as in Safari. */
export function useSwipeBack(enabled: boolean, goBack: () => void): void {
  const back = useRef(goBack);
  back.current = goBack;
  useEffect(() => {
    if (!enabled) return;
    const show = backArrow();
    const backwards = () => (document.documentElement.dir === "rtl" ? "left" : "right");
    const swipe = createSwipe({
      distance: DISTANCE,
      allowed: (direction, e) => {
        const target = (e as WheelEvent).target;
        return (
          direction === backwards() &&
          target instanceof Element &&
          !target.closest(OWN_SWIPES) &&
          !sideScrollerUnder(target)
        );
      },
      onSwipe: () => back.current(),
      onProgress: (_, part) => show(part),
    });
    const onWheel = (e: WheelEvent) => {
      if (!e.defaultPrevented && swipe.wheel(e) && e.cancelable) e.preventDefault();
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("wheel", onWheel);
      swipe.dispose();
      show(null);
    };
  }, [enabled]);
}
