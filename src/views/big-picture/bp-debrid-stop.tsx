import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  answerDebridStop,
  debridStopButtons,
  type DebridStopState,
} from "@/lib/debrid/stop-prompt";
import { debridStopText } from "@/lib/debrid/stopped";
import { SFX } from "@/lib/sfx";
import { pushBpBack } from "./bp-back";
import { useBpT } from "./bp-i18n";
import { ensureBigPictureTokens } from "./bp-tokens";
import { S_PILL_MAIN, S_PILL_QUIET, S_TEXT, S_TITLE } from "./player/bp-player-studio";
import { useBpStudio } from "./studio";
import { currentBpFocus, setBpFocus, type BpDir } from "./use-bp-focus";

const BTN = "clamp(52px, 6vh, 72px)";
const CHIP =
  "flex shrink-0 items-center justify-center gap-[clamp(6px,0.6vw,11px)] border border-[var(--bp-edge-2)] font-semibold text-ink";
const CHIP_STYLE: CSSProperties = {
  height: BTN,
  paddingInline: "clamp(22px, 2.2vh, 40px)",
  borderRadius: "var(--bp-r-md)",
  fontSize: "clamp(16px, 2.1vh, 23px)",
};

/** The TV version of the debrid dialog, for a remote: the first button has focus, Back closes it. */
export function BpDebridStop({ open }: { open: Extract<DebridStopState, { open: true }> }) {
  const t = useBpT();
  const studio = useBpStudio();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { request, back } = open;
  const canDirect = request.canDirect && !back;
  const { title, text } = debridStopText(
    request.stop,
    { inVideo: request.inVideo, canDirect, back },
    t,
  );

  useLayoutEffect(() => ensureBigPictureTokens(), []);

  const close = useCallback(() => {
    SFX.close();
    answerDebridStop("close");
  }, []);

  useEffect(
    () =>
      pushBpBack(() => {
        answerDebridStop("close");
        return true;
      }),
    [],
  );

  const step = useCallback((dir: BpDir): boolean => {
    const root = rootRef.current;
    if (!root) return false;
    const cells = Array.from(root.querySelectorAll<HTMLElement>("[data-bp-focusable]"));
    if (cells.length === 0) return false;
    if (dir === "up" || dir === "down") return true;
    const rtl = getComputedStyle(root).direction === "rtl";
    const forward = rtl ? dir === "left" : dir === "right";
    const at = cells.findIndex((el) => el.dataset.bpFocus === "true");
    const want = at < 0 ? 0 : at + (forward ? 1 : -1);
    const next = cells[Math.min(cells.length - 1, Math.max(0, want))];
    if (next && next !== cells[at]) setBpFocus(next, { dir });
    return true;
  }, []);

  useEffect(() => {
    const dirs: Record<string, BpDir> = {
      ArrowUp: "up",
      ArrowDown: "down",
      ArrowLeft: "left",
      ArrowRight: "right",
    };
    const onKey = (e: KeyboardEvent) => {
      const dir = dirs[e.key];
      if (dir) {
        e.preventDefault();
        e.stopImmediatePropagation();
        step(dir);
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopImmediatePropagation();
        const el = currentBpFocus(rootRef.current);
        if (el) {
          SFX.click();
          el.click();
        }
        return;
      }
      if (e.key === "Escape" || e.key === "Backspace") {
        e.preventDefault();
        e.stopImmediatePropagation();
        close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [step, close]);

  // Read before this dialog is in the page, so the remote goes back to where it was.
  const [before] = useState(() =>
    currentBpFocus(document.querySelector<HTMLElement>("[data-bp-root]")),
  );
  useEffect(
    () => () => {
      if (before?.isConnected) setBpFocus(before, { silent: true });
    },
    [before],
  );

  useEffect(() => {
    // The buttons change when the service is back.
    const first = rootRef.current?.querySelector<HTMLElement>("[data-bp-focusable]");
    if (first) setBpFocus(first, { silent: true });
  }, [back, request]);

  return createPortal(
    <div
      ref={rootRef}
      data-bp-root
      data-bp-studio={studio ? "" : undefined}
      data-bp-overlay="true"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[950] grid place-items-center px-[var(--bp-gutter)] text-ink"
      style={{
        background: studio
          ? "rgba(0, 0, 0, 0.7)"
          : "color-mix(in oklab, var(--bp-void) 88%, transparent)",
      }}
    >
      <div
        data-bp-dialog
        className={
          studio
            ? "relative flex w-[clamp(540px,57vw,1000px)] max-w-full flex-col gap-[clamp(16px,2.6vh,30px)] rounded-[var(--bps-r-dialog)] bg-elevated p-[clamp(22px,3.2vh,40px)] [animation:bp-rise_var(--bp-dur)_var(--bp-ease)_backwards] motion-reduce:[animation:none]"
            : "relative flex w-[clamp(540px,57vw,1000px)] max-w-full flex-col items-center gap-[clamp(14px,1.8vh,28px)] p-[clamp(24px,2.8vh,46px)] text-center [animation:bp-rise_var(--bp-dur)_var(--bp-ease)_backwards] motion-reduce:[animation:none]"
        }
        style={
          studio
            ? undefined
            : {
                borderRadius: "var(--bp-r-lg)",
                border: "1px solid var(--bp-edge-2)",
                background: "var(--bp-panel-2)",
                boxShadow: "0 40px 120px -30px rgba(0, 0, 0, 0.9)",
              }
        }
      >
        <div
          className={`flex flex-col gap-[clamp(5px,0.7vh,11px)] ${studio ? "" : "items-center"}`}
        >
          <h2
            className={studio ? S_TITLE : "font-display text-ink"}
            style={
              studio
                ? undefined
                : {
                    fontSize: "clamp(28px, 3.7vh, 40px)",
                    fontWeight: 500,
                    lineHeight: 1.1,
                    letterSpacing: "-0.015em",
                  }
            }
          >
            {title}
          </h2>
          <p
            className={studio ? S_TEXT : "text-ink-muted"}
            style={
              studio
                ? undefined
                : { maxWidth: "34ch", fontSize: "clamp(16px, 2.2vh, 23px)", lineHeight: 1.45 }
            }
          >
            {text}
          </p>
        </div>

        <div
          className={`flex flex-wrap items-center gap-[clamp(10px,1.2vh,20px)] ${studio ? "" : "justify-center"}`}
        >
          {debridStopButtons(open).map(({ choice, label }, i) => (
            <button
              key={choice}
              type="button"
              aria-busy={choice === "again" && open.busy ? true : undefined}
              data-bp-focusable
              data-bp-chip
              data-bp-autofocus={i === 0 ? "true" : undefined}
              onClick={() => answerDebridStop(choice)}
              className={studio ? (i === 0 ? S_PILL_MAIN : S_PILL_QUIET) : CHIP}
              style={studio ? undefined : CHIP_STYLE}
            >
              {t(label)}
            </button>
          ))}
        </div>
        {canDirect && (
          <p
            className={studio ? S_TEXT : "text-ink-muted"}
            style={studio ? undefined : { maxWidth: "46ch", fontSize: "clamp(14px, 1.8vh, 19px)" }}
          >
            {t("Playing without debrid lets other people sharing this file see your IP address.")}
          </p>
        )}
      </div>
    </div>,
    document.body,
  );
}
