import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n";
import { isWindowsDesktop } from "@/lib/platform";
import { useScreensaverActive } from "@/lib/screensaver/state";
import { useSettings } from "@/lib/settings";
import { useWindowFullscreen } from "@/lib/use-window-fullscreen";
import { useView } from "@/lib/view";
import { close, minimize, toggleMaximize, useMaximized, windowButton } from "@/lib/window";

const WIDTH = 138;
const HEIGHT = 32;
const CHECK_MS = 400;
const CONTROL =
  'a, button, input, select, textarea, [role="button"], [role="tab"], [role="menuitem"], [role="switch"]';

/**
 * Every look draws its own window buttons, low enough that full-window pages (search, onboarding,
 * the readers, sign-in) lie over them. Whenever none of them can be clicked, the standard Windows
 * ones take over in the corner, above everything, and whatever they would cover moves down.
 */
export function WindowsCaptionGuard() {
  const { settings } = useSettings();
  const fullscreen = useWindowFullscreen();
  const screensaver = useScreensaverActive();
  const { player } = useView();
  // The player has its own buttons, which hide together with its controls.
  const playing = !!player && !player.sportsDocked && !player.pipDocked;
  if (!isWindowsDesktop() || settings.useNativeTitleBar || fullscreen) return null;
  return <Guard idle={screensaver || playing} />;
}

function Guard({ idle }: { idle: boolean }) {
  const [covered, setCovered] = useState(false);
  useSnapButton(!idle);
  useClickThrough(!idle);

  useEffect(() => {
    if (idle) {
      setCovered(false);
      return;
    }
    let misses = 0;
    const check = () => {
      if (document.hidden) return;
      misses = ownCloseReachable() ? 0 : misses + 1;
      // A page that is only fading in or out must not make the buttons blink.
      if (misses === 0) setCovered(false);
      else if (misses > 1) setCovered(true);
    };
    const soon = () => {
      window.setTimeout(check, 60);
      window.setTimeout(check, 180);
    };
    soon();
    const timer = window.setInterval(check, CHECK_MS);
    window.addEventListener("pointerup", soon, true);
    window.addEventListener("keyup", soon, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pointerup", soon, true);
      window.removeEventListener("keyup", soon, true);
    };
  }, [idle]);

  useLayoutEffect(() => {
    if (!covered) return;
    const root = document.documentElement;
    root.dataset.windowsCaption = "";
    return () => {
      delete root.dataset.windowsCaption;
    };
  }, [covered]);

  return covered ? <WindowsCaption /> : null;
}

/** The standard Windows minimise, maximise and close buttons, in the window's corner. */
export function WindowsCaption() {
  const t = useT();
  const maxed = useMaximized();
  const ref = useRef<HTMLDivElement>(null);
  const strip = useMoveDown(ref);
  return createPortal(
    <div data-caption-buttons>
      {strip && (
        <div
          data-tauri-drag-region
          className="fixed top-0 z-[9500] bg-canvas"
          style={{ left: strip.left, width: strip.width, height: HEIGHT }}
        />
      )}
      <div
        ref={ref}
        data-tauri-drag-region="false"
        className={`fixed right-0 top-0 z-[9501] flex text-ink ${strip ? "" : "rounded-es-md bg-canvas/70"}`}
        style={{ width: WIDTH, height: HEIGHT }}
        // Pressing one must not take the focus, as with any other Windows window.
        onMouseDown={(e) => e.preventDefault()}
      >
        <CaptionButton label={t("chrome.minimize")} onClick={minimize} glyph={"\ue921"} />
        <CaptionButton
          label={maxed ? t("chrome.restore") : t("chrome.maximize")}
          onClick={toggleMaximize}
          glyph={maxed ? "\ue923" : "\ue922"}
        />
        <CaptionButton label={t("common.close")} onClick={close} glyph={"\ue8bb"} danger />
      </div>
    </div>,
    document.body,
  );
}

function CaptionButton({
  label,
  onClick,
  glyph,
  danger = false,
}: {
  label: string;
  onClick: () => void;
  glyph: string;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      onClick={onClick}
      data-window-button={windowButton(onClick)}
      className={`flex h-full flex-1 items-center justify-center leading-none transition-colors duration-100 last:rounded-none ${
        danger ? "hover:bg-[#c42b1c] hover:text-white" : "hover:bg-ink/10"
      }`}
      style={{ fontFamily: '"Segoe Fluent Icons", "Segoe MDL2 Assets"', fontSize: 10 }}
    >
      {glyph}
    </button>
  );
}

/** Moves a page down while its own buttons would lie under the caption. */
function useMoveDown(ref: React.RefObject<HTMLDivElement | null>) {
  const [strip, setStrip] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    let moved: HTMLElement | null = null;
    const release = () => {
      moved?.removeAttribute("data-below-caption");
      moved = null;
      setStrip(null);
    };
    const check = () => {
      if (moved && !showing(moved)) release();
      const page = pageUnderCaption(ref.current);
      if (!page || page === moved) return;
      release();
      const box = page.getBoundingClientRect();
      moved = page;
      page.setAttribute("data-below-caption", "");
      const left = Math.max(0, Math.min(box.left, window.innerWidth - WIDTH));
      setStrip({ left, width: window.innerWidth - left });
    };
    check();
    const timer = window.setInterval(check, CHECK_MS);
    const onResize = () => {
      release();
      check();
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("resize", onResize);
      release();
    };
  }, [ref]);
  return strip;
}

/** The fixed page whose topmost buttons reach into the caption's corner. */
function pageUnderCaption(caption: HTMLElement | null): HTMLElement | null {
  const left = window.innerWidth - WIDTH;
  for (let x = left + 4; x < window.innerWidth; x += 13) {
    for (let y = 3; y < HEIGHT; y += 9) {
      const top = document
        .elementsFromPoint(x, y)
        .find((el) => !caption?.contains(el) && !el.closest("[data-caption-buttons]"));
      const control = top?.closest(CONTROL);
      if (!control) continue;
      // A card or a banner that fills the page behind the buttons is not a button to save.
      if (control.getBoundingClientRect().height > 90) continue;
      let page: HTMLElement | null = null;
      for (let el: Element | null = control; el; el = el.parentElement)
        if (el instanceof HTMLElement && getComputedStyle(el).position === "fixed") page = el;
      if (page) return page;
    }
  }
  return null;
}

function showing(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  const style = getComputedStyle(el);
  return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
}

function ownButtons(kind: "close" | "maximize"): HTMLElement[] {
  return [
    ...document.querySelectorAll<HTMLElement>(
      `[data-window-button="${kind}"]${kind === "close" ? ", [data-harbor-window-close]" : ""}`,
    ),
  ];
}

/** True when nothing that can be seen lies over the middle of it. */
function reachable(el: HTMLElement): boolean {
  const box = el.getBoundingClientRect();
  if (!box.width || !box.height) return false;
  for (const at of document.elementsFromPoint(box.left + box.width / 2, box.top + box.height / 2)) {
    if (el.contains(at)) return true;
    if (at.contains(el)) continue;
    if (paints(at)) return false;
  }
  return false;
}

/** The catcher under an open menu is invisible, and the buttons still show through it. */
function paints(el: Element): boolean {
  if (/^(img|video|canvas|iframe|svg|path)$/i.test(el.tagName)) return true;
  const style = getComputedStyle(el);
  return (
    !/^(transparent|rgba\(.*, 0\))$/.test(style.backgroundColor) ||
    style.backgroundImage !== "none" ||
    style.backdropFilter !== "none"
  );
}

function ownCloseReachable(): boolean {
  return ownButtons("close").some((el) => !el.closest("[data-caption-buttons]") && reachable(el));
}

/** The buttons show through the clear layer behind a dialog or a menu, so they work through it too. */
function useClickThrough(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    let pressed: HTMLElement | null = null;
    const down = (e: PointerEvent) => {
      pressed = null;
      if (e.button !== 0) return;
      if (e.target instanceof Element && e.target.closest(CONTROL)) return;
      const under = document
        .elementsFromPoint(e.clientX, e.clientY)
        .map((el) => el.closest<HTMLElement>("[data-window-button]"))
        .find((el) => el !== null);
      if (under && reachable(under)) pressed = under;
    };
    const up = (e: PointerEvent) => {
      const button = pressed;
      pressed = null;
      if (!button?.isConnected) return;
      const box = button.getBoundingClientRect();
      const inside =
        e.clientX >= box.left &&
        e.clientX < box.right &&
        e.clientY >= box.top &&
        e.clientY < box.bottom;
      if (inside) button.click();
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
    };
  }, [active]);
}

/** Tells Windows 11 where the maximise button is, for its snap layouts menu. */
function useSnapButton(active: boolean): void {
  useEffect(() => {
    let last = "";
    let lit: HTMLElement | null = null;
    let stopped = false;
    const light = (on: boolean) => {
      lit?.removeAttribute("data-snap-hover");
      lit = on ? (ownButtons("maximize").find(reachable) ?? null) : null;
      lit?.setAttribute("data-snap-hover", "");
    };
    const send = (rect: Record<"x" | "y" | "width" | "height", number> | null) => {
      const key = JSON.stringify(rect);
      if (key === last) return;
      last = key;
      void invoke("snap_button_place", { rect }).catch(() => {});
    };
    const place = () => {
      const button = active ? ownButtons("maximize").find(reachable) : undefined;
      if (!button) return send(null);
      const box = button.getBoundingClientRect();
      const scale = window.devicePixelRatio;
      send({
        x: Math.round(box.left * scale),
        y: Math.round(box.top * scale),
        width: Math.round(box.width * scale),
        height: Math.round(box.height * scale),
      });
    };
    place();
    const timer = active ? window.setInterval(place, CHECK_MS) : 0;
    const onResize = () => requestAnimationFrame(place);
    window.addEventListener("resize", onResize);
    const unlisten = listen<boolean>("harbor://snap-button-hover", (e) => {
      if (!stopped) light(e.payload);
    });
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener("resize", onResize);
      light(false);
      send(null);
      void unlisten.then((off) => off()).catch(() => {});
    };
  }, [active]);
}
