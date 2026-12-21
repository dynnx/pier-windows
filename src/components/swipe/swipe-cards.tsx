import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { swipeAnswer, type SwipeCard } from "@/lib/swipe/deck";
import { useReducedMotion } from "@/lib/use-reduced-motion";

const FLY_MS = 190;

/**
 * The title on top with the next one under it, and the two answers. The same on this computer and on
 * a phone. Drag it, press a button, or use the left and right arrow keys.
 */
export function SwipeCards({
  card,
  next,
  keys,
  onAnswer,
  children,
}: {
  card: SwipeCard;
  next: SwipeCard | null;
  keys?: boolean;
  onAnswer: (id: string, like: boolean) => void;
  /** Sits right above the picture. */
  children?: ReactNode;
}) {
  const t = useT();
  const still = useReducedMotion();
  const top = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; at: number; lastX: number; speed: number } | null>(
    null,
  );
  const leaving = useRef(false);
  const timer = useRef(0);
  const [lean, setLean] = useState(0);
  const [held, setHeld] = useState(false);

  // A new title starts in the middle, whatever the last one was doing.
  useEffect(() => {
    leaving.current = false;
    drag.current = null;
    setHeld(false);
    setLean(0);
    return () => window.clearTimeout(timer.current);
  }, [card.id]);

  const answer = useCallback(
    (like: boolean) => {
      if (leaving.current) return;
      leaving.current = true;
      drag.current = null;
      if (still) {
        onAnswer(card.id, like);
        return;
      }
      const width = top.current?.offsetWidth ?? 300;
      setHeld(false);
      setLean((like ? 1 : -1) * width * 1.6);
      timer.current = window.setTimeout(() => onAnswer(card.id, like), FLY_MS);
    },
    [card.id, onAnswer, still],
  );

  useEffect(() => {
    if (!keys) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) answer(e.key === "ArrowRight");
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [answer, keys]);

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const now = performance.now();
    const took = Math.max(1, now - d.at);
    d.speed = d.speed * 0.4 + ((e.clientX - d.lastX) / took) * 0.6;
    d.lastX = e.clientX;
    d.at = now;
    setLean(e.clientX - d.x);
  };
  const onPointerEnd = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setHeld(false);
    // Held still before letting go: the speed from before that no longer counts.
    const speed = performance.now() - d.at > 80 ? 0 : d.speed;
    const like =
      e.type === "pointerup"
        ? swipeAnswer(e.clientX - d.x, speed, top.current?.offsetWidth ?? 300)
        : null;
    if (like == null) setLean(0);
    else answer(like);
  };

  const strength = Math.min(1, Math.abs(lean) / 110);
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-5">
      {children}
      <div className="relative aspect-[2/3] min-h-0 w-auto max-w-full flex-[0_1_540px] select-none">
        {next && (
          <span key={next.id} className={`absolute inset-0 opacity-35 ${SWIPE_ART}`}>
            <img
              src={next.poster}
              alt=""
              draggable={false}
              className="h-full w-full object-cover"
            />
          </span>
        )}
        <div
          key={card.id}
          ref={top}
          data-swipe-card
          onPointerDown={(e) => {
            if (e.button !== 0 || leaving.current) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = {
              x: e.clientX,
              y: e.clientY,
              at: performance.now(),
              lastX: e.clientX,
              speed: 0,
            };
            setHeld(true);
          }}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          style={{
            transform: lean
              ? `translateX(${lean}px) rotate(${still ? 0 : lean / 28}deg)`
              : undefined,
            transition:
              held || still ? "none" : `transform ${FLY_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
          }}
          className={`absolute inset-0 touch-none bg-elevated ${SWIPE_ART} ${
            held ? "cursor-grabbing" : "cursor-grab"
          }`}
        >
          <span className="absolute inset-0 flex items-center justify-center px-6 text-center text-[18px] text-ink-muted">
            {card.name}
          </span>
          <img
            src={card.poster}
            alt=""
            draggable={false}
            onError={(e) => {
              e.currentTarget.style.visibility = "hidden";
            }}
            className="absolute inset-0 h-full w-full object-cover"
          />
          {lean !== 0 && (
            <span
              aria-hidden
              style={{ opacity: strength }}
              className="absolute inset-0 flex items-center justify-center bg-black/55 text-[34px] font-semibold text-white"
            >
              {lean > 0 ? t("Yes") : t("No")}
            </span>
          )}
        </div>
      </div>
      <div className="w-full shrink-0 text-center" aria-live="polite">
        <p className={`truncate text-[22px] leading-snug text-ink ${SWIPE_TITLE}`}>{card.name}</p>
        <p className="mt-1 text-[13px] text-ink-subtle">
          {[t(card.type === "movie" ? "jump.movie" : "jump.show"), card.year]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div className="flex shrink-0 gap-3" dir="ltr">
        {[false, true].map((like) => (
          <button
            key={String(like)}
            type="button"
            onClick={() => answer(like)}
            className="inline-flex h-11 min-w-32 items-center justify-center gap-2.5 rounded-full px-6 text-[16px] font-medium text-ink transition-[background-color,transform] duration-150 hover:bg-ink/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 active:scale-[0.97] motion-reduce:active:scale-100"
          >
            {!like && keys && (
              <kbd aria-hidden className="font-sans text-ink-subtle">
                ←
              </kbd>
            )}
            {like ? t("Yes") : t("No")}
            {like && keys && (
              <kbd aria-hidden className="font-sans text-ink-subtle">
                →
              </kbd>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Titles in Studio's display face, or whatever the other looks use for theirs. */
export const SWIPE_TITLE = "font-medium [font-family:var(--studio-font-title,var(--font-display))]";
/** Every picture here: the same corners, and a thin inner edge so dark art keeps its outline. */
const SWIPE_ART =
  "overflow-hidden rounded-[6px] after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-inset after:ring-white/10";
/** The white button. One on a screen at most. */
export const SWIPE_MAIN =
  "inline-flex h-11 items-center justify-center rounded-full bg-ink px-8 text-[15px] font-semibold text-canvas transition-[opacity,transform] duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas active:scale-[0.97] disabled:opacity-45 motion-reduce:active:scale-100";
export const SWIPE_QUIET =
  "inline-flex h-9 items-center justify-center rounded-full px-4 text-[13.5px] font-medium text-ink-muted transition-colors hover:bg-ink/10 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60";

/** What both screens show once there is a match. */
export function SwipeMatch({
  card,
  onPlay,
  children,
}: {
  card: SwipeCard;
  onPlay: () => void;
  children?: ReactNode;
}) {
  const t = useT();
  return (
    <div
      className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-5"
      role="status"
    >
      <p className="shrink-0 text-[14px] text-ink-muted">{t("You both said yes")}</p>
      <div
        className={`relative aspect-[2/3] min-h-0 w-auto max-w-full flex-[0_1_460px] ${SWIPE_ART}`}
      >
        <img src={card.poster} alt="" draggable={false} className="h-full w-full object-cover" />
      </div>
      <div className="w-full shrink-0 text-center">
        <p className={`line-clamp-2 text-[30px] leading-tight text-ink ${SWIPE_TITLE}`}>
          {card.name}
        </p>
        {card.year && <p className="mt-1 text-[13px] text-ink-subtle">{card.year}</p>}
      </div>
      <button type="button" data-swipe-main onClick={onPlay} className={`${SWIPE_MAIN} shrink-0`}>
        {t("Play")}
      </button>
      {children}
    </div>
  );
}
