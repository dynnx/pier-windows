import { useEffect, useLayoutEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BookmarksButton } from "@/components/bookmarks-popover";
import { DownloadsButton } from "@/components/downloads-popover";
import { Tooltip } from "@/components/studio/tooltip";
import { MacDots } from "@/chrome/hybrid-title-bar";
import { RecordingPill } from "@/chrome/recording-pill";
import { SleepTimerButton } from "@/chrome/sleep-timer-button";
import { WindowControlButton as Control, WindowControlGlyph } from "@/chrome/window-control-button";
import { useBigPicture } from "@/lib/big-picture";
import { findHotkeyMatch, shouldHandleGlobalKeyboardEvent } from "@/lib/hotkeys";
import { useT } from "@/lib/i18n";
import { usePlaylists } from "@/lib/iptv/playlists-store";
import { isWindowsDesktop, osClass } from "@/lib/platform";
import { useSearchActions } from "@/lib/search-context";
import { useSettings } from "@/lib/settings";
import { useWindowFullscreen } from "@/lib/use-window-fullscreen";
import { useView } from "@/lib/view";
import { close, minimize, toggleMaximize, useMaximized } from "@/lib/window";
import { useStudioTop } from "./rail-open";
import { StudioTopNav, StudioTopTools } from "./studio-top-nav";
import { useTopStripDrag } from "./top-strip-drag";

const IS_TAURI = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/**
 * Studio's title bar: no bar at all, only the window buttons and back/forward arrows at the top
 * left (traffic lights on a Mac), and the few live indicators at the top right. Pages scroll
 * under it; once they do, a soft canvas fill fades in so the arrows stay readable.
 */
export function StudioTopbar({ connecting = false }: { connecting?: boolean }) {
  const { canGoBack, goBack, canGoForward, goForward, view, setView, topKind, player } = useView();
  const { settings } = useSettings();
  const { setOpen: setSearchOpen } = useSearchActions();
  const liveHasSources = usePlaylists().length > 0;
  const fullscreen = useWindowFullscreen();
  const maxed = useMaximized();
  const t = useT();
  const fillRef = useRef<HTMLDivElement>(null);

  const inSettings = view === "settings";
  const onLiveRoot = topKind === "live" && liveHasSources;
  // Live TV keeps the rail in the Studio look, so its root no longer hides it.
  const railHidden = connecting || inSettings || topKind === "picker";
  const look = useStudioTop();
  // The menu itself, when it sits at the top instead of in the rail.
  const playing = !!player && !player.sportsDocked && !player.pipDocked;
  const bigPicture = useBigPicture().active;
  const top = connecting || topKind === "picker" || playing || bigPicture ? null : look;
  const customChrome = IS_TAURI && !settings.useNativeTitleBar;
  const hybridBar = customChrome && settings.hybridTitleBar && !fullscreen;
  const mac = osClass() === "macos";
  const showDots = customChrome && !hybridBar && mac && !fullscreen;
  // The menu leaves room for the window buttons while they are on screen.
  useLayoutEffect(() => {
    if (!showDots) return;
    const root = document.documentElement;
    root.dataset.macDots = "";
    return () => {
      delete root.dataset.macDots;
    };
  }, [showDots]);
  // Windows' title bar is there all the time, so the pages start below it.
  const barAbove = hybridBar && isWindowsDesktop();
  useLayoutEffect(() => {
    if (!barAbove) return;
    const root = document.documentElement;
    root.dataset.titleBar = "";
    return () => {
      delete root.dataset.titleBar;
    };
  }, [barAbove]);
  useTopStripDrag(customChrome && !hybridBar && !fullscreen);
  const showWinControls = customChrome && !settings.hybridTitleBar && !mac;
  const searchHotkey = !connecting && !inSettings && topKind !== "picker";

  // The search field lives in the rail here, so the global shortcut is bound by the bar.
  useEffect(() => {
    if (!searchHotkey) return;
    const hotkeys = settings.hotkeys ?? {};
    const onKey = (e: KeyboardEvent) => {
      if (!shouldHandleGlobalKeyboardEvent(e)) return;
      if (findHotkeyMatch(e, hotkeys, "Global") !== "globalSearchFocus") return;
      e.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searchHotkey, settings.hotkeys, setSearchOpen]);

  useEffect(() => {
    const fill = fillRef.current;
    if (!fill) return;
    let frame = 0;
    let main: HTMLElement | null = document.querySelector(".harbor-layer-active main");
    let scrolled = false;
    const update = () => {
      frame = 0;
      const next = (main?.scrollTop ?? 0) > 24;
      if (next === scrolled) return;
      scrolled = next;
      fill.style.opacity = next ? "1" : "0";
    };
    const onScroll = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || target.tagName !== "MAIN") return;
      if (target !== main) {
        if (!target.closest(".harbor-layer-active")) return;
        main = target;
      }
      if (!frame) frame = requestAnimationFrame(update);
    };
    fill.style.opacity = "0";
    frame = requestAnimationFrame(update);
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", onScroll, true);
    };
  }, [topKind]);

  const backEnabled = canGoBack || onLiveRoot;
  const onBack = () => {
    if (canGoBack) goBack();
    else if (onLiveRoot) setView("home");
  };
  const showArrows = !connecting && topKind !== "picker";
  const drag = IS_TAURI && !fullscreen ? { "data-tauri-drag-region": true } : {};

  return (
    <>
      {/* Above the rail (z-60), which fills the corner the traffic lights sit in. */}
      {showDots && (
        <div
          data-studio-mac-dots
          className={`fixed start-0 top-0 h-[var(--studio-bar-h)] ${
            connecting || railHidden ? "" : "studio-panel-dots"
          } ${connecting ? "z-[131]" : "z-[61]"}`}
        >
          <MacDots />
        </div>
      )}
      <header
        data-studio-topbar={top ?? ""}
        data-tv-top-chrome={top ? "" : undefined}
        className={`pointer-events-none fixed inset-x-0 ${hybridBar ? "top-9" : "top-0"} ${
          connecting ? "z-[130]" : "z-[55]"
        } h-[var(--studio-bar-h)]`}
      >
        <div
          ref={fillRef}
          data-studio-topbar-fill
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-canvas/90 opacity-0 backdrop-blur-md transition-opacity duration-300 ease-out"
        />
        <div {...drag} className="relative flex h-full items-center justify-between gap-3">
          <div
            {...drag}
            data-topbar-start
            className="pointer-events-auto flex h-full min-w-0 items-center"
          >
            {showArrows && (
              <div
                className={`flex items-center gap-0.5 ${
                  showDots
                    ? "ms-[max(81px,var(--studio-arrows-x))]"
                    : railHidden
                      ? "ms-3"
                      : "ms-[var(--studio-arrows-x)]"
                }`}
              >
                <Tooltip label={t("common.back")} side="bottom">
                  <button
                    type="button"
                    onClick={onBack}
                    disabled={!backEnabled}
                    aria-label={t("common.back")}
                    className="grid h-7 w-7 place-items-center rounded-md text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink disabled:pointer-events-none disabled:opacity-35"
                  >
                    <ChevronLeft size={18} strokeWidth={1.9} className="dir-icon" aria-hidden />
                  </button>
                </Tooltip>
                <Tooltip label={t("Forward")} side="bottom">
                  <button
                    type="button"
                    onClick={goForward}
                    disabled={!canGoForward}
                    aria-label={t("Forward")}
                    className="grid h-7 w-7 place-items-center rounded-md text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink disabled:pointer-events-none disabled:opacity-35"
                  >
                    <ChevronRight size={18} strokeWidth={1.9} className="dir-icon" aria-hidden />
                  </button>
                </Tooltip>
              </div>
            )}
          </div>
          {/* Pages can dock a compact toolbar here once they scroll (e.g. the library filters). */}
          {top ? (
            <StudioTopNav look={top} />
          ) : (
            <div data-studio-topbar-slot className="flex h-full min-w-0 flex-1 items-center" />
          )}
          <div
            {...drag}
            data-topbar-end
            className="pointer-events-auto flex h-full items-center gap-1.5 pe-3"
          >
            {!inSettings && !connecting && (
              <div className="hidden items-center gap-1.5 min-[900px]:flex">
                <RecordingPill />
                {settings.navbarSleepTimer && <SleepTimerButton />}
                <DownloadsButton />
                <BookmarksButton />
              </div>
            )}
            {top && <StudioTopTools />}
            {showWinControls && (
              <div className="ms-1 flex shrink-0 items-center gap-2">
                <Control label={t("chrome.minimize")} onClick={minimize}>
                  <WindowControlGlyph kind="minimize" />
                </Control>
                <Control
                  label={maxed ? t("chrome.restore") : t("chrome.maximize")}
                  onClick={toggleMaximize}
                >
                  <WindowControlGlyph kind="maximize" maximized={maxed} />
                </Control>
                <Control label={t("common.close")} onClick={close} danger>
                  <WindowControlGlyph kind="close" />
                </Control>
              </div>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
