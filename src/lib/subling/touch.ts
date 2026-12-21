import type { SublingWindow } from "./host";

/**
 * Subling with a finger. The frame over the video lets everything through until the pointer is on
 * one of its parts, but a finger is nowhere until it touches. So a tap on a word or a button is
 * handed over here, and one beside them goes to the player. A drag that begins on the line moves the
 * line, and never the video.
 */

const TAP_PX = 12;
const TAP_MS = 700;
/** Less than this is still a tap with an unsteady finger. */
const DRAG_PX = 8;
const CONTROLS = "button, a, input, select, textarea, [role=slider], [role=menu], [role=dialog]";
const STAGE = "[data-player-click-stage]";

type Page = SublingWindow & typeof globalThis & { SL?: { root?(): Document | ShadowRoot } };
type Parts = {
  frame: () => HTMLIFrameElement | null;
  /** Is something of Subling's at this place of the frame? */
  hit: (x: number, y: number) => boolean;
  /** Subling takes the next touches itself, or lets them through again. */
  take: (on: boolean) => void;
  /** Its list or a card is open. */
  stays: () => boolean;
};
type Tap = { id: number; x: number; y: number; at: number; hit: boolean };

const tapped = (tap: Tap | null, event: PointerEvent) =>
  !!tap &&
  tap.id === event.pointerId &&
  Date.now() - tap.at < TAP_MS &&
  Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < TAP_PX;

function press(target: Element, view: Window & typeof globalThis, x: number, y: number): void {
  const init = { bubbles: true, cancelable: true, composed: true, view, clientX: x, clientY: y, detail: 1 };
  target.dispatchEvent(new view.MouseEvent("mousedown", { ...init, buttons: 1 }));
  if (target instanceof view.HTMLElement && target.matches("input, textarea, select")) target.focus();
  target.dispatchEvent(new view.MouseEvent("mouseup", init));
  target.dispatchEvent(new view.MouseEvent("click", init));
}

type DragStep = "pointerdown" | "pointermove" | "pointerup" | "pointercancel";

function drag(type: DragStep, target: Node, page: Page, id: number, x: number, y: number): void {
  const buttons = type === "pointerup" || type === "pointercancel" ? 0 : 1;
  target.dispatchEvent(
    new page.PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: id,
      pointerType: "touch",
      isPrimary: true,
      clientX: x,
      clientY: y,
      button: type === "pointermove" ? -1 : 0,
      buttons,
    }),
  );
}

/** Touches that begin on Harbor's side. */
export function touchOnPlayer({ frame, hit, take }: Parts): () => void {
  let tap: Tap | null = null;
  let dragging: Page | null = null;
  const place = (event: PointerEvent) => {
    const box = frame()?.getBoundingClientRect();
    return { x: event.clientX - (box?.left ?? 0), y: event.clientY - (box?.top ?? 0) };
  };
  const down = (event: PointerEvent) => {
    tap = null;
    dragging = null;
    if (event.pointerType !== "touch" || !event.isPrimary) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest(CONTROLS)) return;
    const { x, y } = place(event);
    if (!hit(x, y)) return;
    tap = { id: event.pointerId, x: event.clientX, y: event.clientY, at: Date.now(), hit: true };
    event.stopPropagation();
  };
  const move = (event: PointerEvent) => {
    if (!tap || event.pointerId !== tap.id) return;
    event.stopPropagation();
    const { x, y } = place(event);
    if (!dragging) {
      const [dx, dy] = [event.clientX - tap.x, event.clientY - tap.y];
      if (Math.hypot(dx, dy) < DRAG_PX) return;
      const page = frame()?.contentWindow as Page | null;
      const target = page?.SL?.root?.()?.elementFromPoint(x - dx, y - dy);
      if (!page || !target) return;
      dragging = page;
      drag("pointerdown", target, page, tap.id, x - dx, y - dy);
    }
    drag("pointermove", dragging.document, dragging, tap.id, x, y);
  };
  const up = (event: PointerEvent) => {
    if (!tap || event.pointerId !== tap.id) return;
    event.stopPropagation();
    if (dragging) {
      const { x, y } = place(event);
      const type = event.type === "pointercancel" ? "pointercancel" : "pointerup";
      drag(type, dragging.document, dragging, tap.id, x, y);
      dragging = null;
      return;
    }
    if (event.type === "pointercancel" || !tapped(tap, event)) return;
    const page = frame()?.contentWindow as Page | null;
    const { x, y } = place(event);
    const target = page?.SL?.root?.()?.elementFromPoint(x, y);
    if (page && target) press(target, page, x, y);
    take(true);
  };
  // Without this the browser also makes a mouse click of the tap, which would pause the video.
  const mine = (event: TouchEvent) => {
    if (!tap) return;
    event.stopPropagation();
    if (event.type !== "touchend" && event.type !== "touchcancel") return;
    if (event.cancelable) event.preventDefault();
    tap = null;
  };
  window.addEventListener("pointerdown", down, true);
  window.addEventListener("pointermove", move, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", up, true);
  window.addEventListener("touchstart", mine, { capture: true, passive: true });
  window.addEventListener("touchmove", mine, { capture: true, passive: true });
  window.addEventListener("touchcancel", mine, true);
  window.addEventListener("touchend", mine, { capture: true, passive: false });
  return () => {
    window.removeEventListener("pointerdown", down, true);
    window.removeEventListener("pointermove", move, true);
    window.removeEventListener("pointerup", up, true);
    window.removeEventListener("pointercancel", up, true);
    window.removeEventListener("touchstart", mine, true);
    window.removeEventListener("touchmove", mine, true);
    window.removeEventListener("touchcancel", mine, true);
    window.removeEventListener("touchend", mine, true);
  };
}

/** Touches inside the frame, while Subling has them. One beside its parts belongs to the player. */
export function touchInFrame(page: Page, { frame, hit, take, stays }: Parts): void {
  let tap: Tap | null = null;
  let wasOpen = false;
  page.addEventListener(
    "pointerdown",
    (event) => {
      tap = null;
      if (event.pointerType !== "touch" || !event.isPrimary) return;
      wasOpen = !!page.__slHarbor?.status().open;
      const { pointerId: id, clientX: x, clientY: y } = event;
      tap = { id, x, y, at: Date.now(), hit: hit(x, y) };
    },
    true,
  );
  page.addEventListener("pointerup", (event) => {
    const done = tap;
    tap = null;
    // A tap beside an open card only closes the card.
    if (!done || done.hit || wasOpen || !tapped(done, event)) return;
    if (!stays()) take(false);
    const under = frame();
    const box = under?.getBoundingClientRect();
    if (!under || !box) return;
    const [x, y] = [event.clientX + box.left, event.clientY + box.top];
    const target = document.elementsFromPoint(x, y).find((element) => element !== under);
    const control = target?.closest(CONTROLS) ?? target?.closest(STAGE);
    if (control) press(control, window, x, y);
  });
}
