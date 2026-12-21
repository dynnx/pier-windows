import { lazy, Suspense, useEffect, useRef } from "react";
import { isBigPictureActive } from "@/lib/big-picture";
import { findHotkeyMatch, isTypingTarget } from "@/lib/hotkeys";
import { closeJump, openJump, useJumpOpen } from "@/lib/jump/jump-store";
import { tvFocus } from "@/lib/keyboard-navigation";
import { useActiveKid, useProfiles } from "@/lib/profiles";
import { useSearchActions, useSearchOpen } from "@/lib/search-context";
import { useSettings } from "@/lib/settings";
import { useExitPresence } from "@/lib/use-exit-presence";

const JumpPanel = lazy(() => import("./jump-panel").then((m) => ({ default: m.JumpPanel })));

/** A player in front, a dialog that is waiting for an answer, or a screen with its own controls. */
const BLOCKED_BY = [
  '[data-harbor-player]:not([data-docked="true"]):not([data-detached="true"])',
  '[data-harbor-multiview-active="true"]',
  "[data-harbor-manga-reader]",
  "[data-harbor-modal]",
  '[role="dialog"][aria-modal="true"]:not([data-search-overlay]):not([data-jump])',
].join(",");

/** Opens the jump bar with its key and gives the focus back when it closes. */
export function JumpHost() {
  const open = useJumpOpen();
  const { settings } = useSettings();
  const kid = useActiveKid();
  const { pickerOpen } = useProfiles();
  const searchOpen = useSearchOpen();
  const search = useSearchActions();
  const { mounted, closing } = useExitPresence(open, 120);
  const before = useRef<HTMLElement | null>(null);
  const off = !!kid || pickerOpen;

  useEffect(() => {
    if (off) {
      closeJump();
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || !document.hasFocus()) return;
      if (findHotkeyMatch(e, settings.hotkeys ?? {}, "Global") !== "globalJump") return;
      // A plain letter picked as the key still has to be typed into a field.
      if (isTypingTarget(e) && !e.ctrlKey && !e.metaKey && !e.altKey) return;
      if (open) {
        e.preventDefault();
        if (!e.repeat) closeJump();
        return;
      }
      if (isBigPictureActive() || document.querySelector(BLOCKED_BY)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (searchOpen) search.setOpen(false);
      openJump();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [off, open, search, searchOpen, settings.hotkeys]);

  useEffect(() => {
    if (!open) return;
    before.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      const last = before.current;
      before.current = null;
      if (last && last !== document.body && document.contains(last)) tvFocus(last);
    };
  }, [open]);

  if (!mounted || off) return null;
  return (
    <Suspense fallback={null}>
      <JumpPanel
        closing={closing}
        onClose={closeJump}
        onSearchAll={(query) => {
          closeJump();
          search.setQuery(query);
          search.setOpen(true);
        }}
      />
    </Suspense>
  );
}
