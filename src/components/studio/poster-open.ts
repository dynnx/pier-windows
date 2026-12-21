import { prefersReducedMotion } from "./motion";

const WAIT_MS = 900;
const MOVE_MS = 340;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/** The poster picture under a click, or null when the click was on something else. */
function posterAt(target: EventTarget | null): HTMLImageElement | null {
  if (!(target instanceof Element) || target.closest("[data-studio-title-poster], [role='menu']")) {
    return null;
  }
  const card = target.closest("button, a, [role='button'], [data-media-card]");
  const img = card?.querySelector<HTMLImageElement>("img");
  if (!img?.complete || !img.naturalWidth) return null;
  const { width, height } = img.getBoundingClientRect();
  return width >= 90 && height > width * 1.2 ? img : null;
}

/** Carries the poster from where it was clicked to its place on the title page. */
function fly(src: string, from: DOMRect, poster: HTMLElement): void {
  const to = poster.getBoundingClientRect();
  if (to.width < 2) return;
  const ghost = document.createElement("img");
  ghost.src = src;
  ghost.alt = "";
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "fixed",
    left: `${to.left}px`,
    top: `${to.top}px`,
    width: `${to.width}px`,
    height: `${to.height}px`,
    objectFit: "cover",
    borderRadius: getComputedStyle(poster).borderRadius,
    transformOrigin: "0 0",
    pointerEvents: "none",
    zIndex: "400",
  });
  document.body.append(ghost);
  poster.style.visibility = "hidden";
  const done = () => {
    poster.style.visibility = "";
    ghost.remove();
  };
  const move = ghost.animate(
    [
      {
        transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`,
      },
      { transform: "none" },
    ],
    { duration: MOVE_MS, easing: EASE },
  );
  move.onfinish = done;
  move.oncancel = done;
}

/** Posters open up into their title page. Studio only, and off when the system asks for less motion. */
export function installPosterOpen(): () => void {
  let frame = 0;
  const onClick = (event: MouseEvent) => {
    cancelAnimationFrame(frame);
    if (document.documentElement.dataset.themeLayout !== "studio" || prefersReducedMotion()) return;
    const img = posterAt(event.target);
    if (!img) return;
    const before = new Set(document.querySelectorAll("[data-studio-title-poster]"));
    const from = img.getBoundingClientRect();
    const src = img.currentSrc || img.src;
    const until = performance.now() + WAIT_MS;
    const look = () => {
      const poster = [...document.querySelectorAll<HTMLElement>("[data-studio-title-poster]")].find(
        (el) => !before.has(el) && el.getBoundingClientRect().width > 2,
      );
      if (poster) fly(src, from, poster);
      else if (performance.now() < until) frame = requestAnimationFrame(look);
    };
    frame = requestAnimationFrame(look);
  };
  window.addEventListener("click", onClick, true);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("click", onClick, true);
  };
}
