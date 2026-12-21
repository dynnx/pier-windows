import { Check, CircleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Avatar } from "@/components/together-modal/avatar";
import { useT } from "@/lib/i18n";
import type { Participant } from "@/lib/together/protocol";
import type { ToastPosition } from "@/lib/toast-position";

type ListenerAvatar = Pick<Participant, "name" | "avatar" | "color">;
type Toast = {
  id: number;
  text: string;
  tone: "success" | "error";
  listener?: ListenerAvatar;
  position: "center" | "right";
  overlayPosition?: ToastPosition;
  ms?: number;
  /** Puts things back the way they were. Only given when that really works. */
  undo?: () => void;
};

const POSITION_CLASSES: Record<ToastPosition, string> = {
  center: "inset-0 flex items-center justify-center px-6",
  top: "inset-x-0 top-16 flex justify-center px-6",
  "top-left": "left-6 top-16",
  "top-right": "right-6 top-16",
};

const SHOWN_MS = 2400;
const SHOWN_WITH_UNDO_MS = 6000;

const listeners = new Set<(t: Toast) => void>();
let seq = 0;

function showToast(toast: Omit<Toast, "id">): void {
  const next = { ...toast, id: ++seq };
  for (const fn of listeners) fn(next);
}

export function emitListToast(
  text: string,
  tone: Toast["tone"] = "success",
  overlayPosition?: ToastPosition,
  ms?: number,
): void {
  showToast({ text, tone, position: "center", overlayPosition, ms });
}

/** A message about something that can be reversed, with an Undo button. */
export function emitUndoToast(text: string, undo: () => void): void {
  showToast({ text, tone: "success", position: "center", undo });
}

export function emitListenAlongToast(
  text: string,
  tone: Toast["tone"] = "success",
  listener?: ListenerAvatar,
): void {
  showToast({ text, tone, listener, position: "right" });
}

export function ListToastHost() {
  const [toast, setToast] = useState<Toast | null>(null);
  const timerRef = useRef<number | null>(null);
  // Read from the page so a message can show without the settings wrapper around it.
  const studio = document.documentElement.dataset.themeLayout === "studio";
  const t = useT();

  useEffect(() => {
    const onToast = (t: Toast) => {
      setToast(t);
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(
        () => setToast(null),
        t.undo ? SHOWN_WITH_UNDO_MS : (t.ms ?? SHOWN_MS),
      );
    };
    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (!toast) return null;
  const placement = toast.overlayPosition ? POSITION_CLASSES[toast.overlayPosition] : undefined;
  const defaultPlacement =
    toast.position === "right" ? "right-4 max-w-[calc(100%-2rem)]" : "left-1/2 -translate-x-1/2";

  return createPortal(
    <div
      role={toast.tone === "error" ? "alert" : "status"}
      style={
        placement
          ? undefined
          : {
              bottom:
                "calc(1.5rem + var(--harbor-music-dock, 0px) + var(--harbor-viewport-bottom, 0px))",
            }
      }
      className={`pointer-events-none fixed z-[260] ${placement ?? `bottom-6 animate-popover-in ${defaultPlacement}`}`}
    >
      <div
        className={`pointer-events-auto flex items-center border border-edge-soft bg-elevated/95 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.7)] backdrop-blur-md ${
          studio
            ? `min-h-10 gap-3 rounded-[10px] py-2 ${toast.undo ? "ps-4 pe-2" : "px-4"}`
            : `gap-2.5 rounded-full py-1.5 ps-1.5 ${toast.undo ? "pe-1.5" : "pe-4"}`
        } ${placement ? "max-w-[calc(100vw-3rem)] animate-popover-in" : ""}`}
      >
        {toast.listener ? (
          <span aria-hidden="true" className="shrink-0">
            <Avatar
              name={toast.listener.name}
              src={toast.listener.avatar}
              color={toast.listener.color}
              size={28}
            />
          </span>
        ) : studio ? (
          toast.tone === "error" && (
            <CircleAlert
              size={16}
              strokeWidth={2}
              aria-hidden="true"
              className="shrink-0 text-danger"
            />
          )
        ) : (
          <span
            aria-hidden="true"
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${toast.tone === "error" ? "bg-danger/15 text-danger" : "bg-accent/15 text-accent"}`}
          >
            {toast.tone === "error" ? (
              <CircleAlert size={15} strokeWidth={2} />
            ) : (
              <Check size={13} strokeWidth={2.6} />
            )}
          </span>
        )}
        <span
          className={`${studio ? "text-[13.5px]" : "text-[12.5px]"} font-medium text-ink ${placement ? "min-w-0 [overflow-wrap:anywhere]" : ""}`}
        >
          {toast.text}
        </span>
        {toast.undo && (
          <button
            type="button"
            onClick={() => {
              toast.undo?.();
              setToast(null);
            }}
            className="shrink-0 rounded-md px-2.5 py-1 text-[13px] font-semibold text-ink transition-colors hover:bg-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
          >
            {t("Undo")}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
