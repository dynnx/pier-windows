import { useEffect } from "react";
import { modalOverlayClose, modalOverlaySync } from "@/lib/modal-overlay";
import { isLinuxDesktop, isMacDesktop, isWindowsDesktop } from "@/lib/platform";

export function useMpvEmbed(params: { engine: "html5" | "mpv"; embedActive: boolean }) {
  const { engine, embedActive } = params;

  useEffect(() => {
    // The video is a native surface under the page on every desktop, and a look may paint the page.
    const needsTransparentWebView = isLinuxDesktop() || isMacDesktop() || isWindowsDesktop();
    if (engine !== "mpv" || !embedActive || !needsTransparentWebView) return;
    document.documentElement.dataset.mpvEmbed = "1";
    return () => {
      delete document.documentElement.dataset.mpvEmbed;
    };
  }, [engine, embedActive]);

  useEffect(() => {
    if (engine !== "mpv" || !embedActive) return;
    let unMove: (() => void) | null = null;
    let unResize: (() => void) | null = null;
    void (async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const win = getCurrentWindow();
        unMove = await win.onMoved(() => void modalOverlaySync());
        unResize = await win.onResized(() => void modalOverlaySync());
      } catch {}
    })();
    return () => {
      unMove?.();
      unResize?.();
      void modalOverlayClose();
    };
  }, [engine, embedActive]);
}
