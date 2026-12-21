import { useEffect, useRef } from "react";
import { Sparkles } from "lucide-react";
import { registerStudioRailAction } from "@/chrome/studio/rail-actions";
import { pushBackHandler } from "@/lib/back-intercept";
import { useView } from "@/lib/view";
import { isPierWeb } from "@/lib/web/flag";
import { AssistantRunnerContext } from "./assistant-context";
import { AssistantPage } from "./assistant-page";
import { AssistantPanel } from "./assistant-panel";
import { setAssistantMode, toggleAssistant, useAssistantUi } from "./ui-store";
import { useAssistantRunner } from "./use-assistant-run";

/**
 * The Assistant in the Studio look: the sparkle on the rail, the side panel and the full page.
 * Mounted once by App for the Studio layout. `hidden` is set while settings, the player or a
 * full-screen picker covers the app; the assistant keeps its state and any running reply.
 */
export function AssistantHost({ hidden }: { hidden: boolean }) {
  // Pier in a browser can't reach most AI services on its own, so it has no Assistant.
  return isPierWeb() ? null : <AssistantHostShown hidden={hidden} />;
}

function AssistantHostShown({ hidden }: { hidden: boolean }) {
  const runner = useAssistantRunner();
  const { mode } = useAssistantUi();
  const { topPath } = useView();
  const lastPath = useRef(topPath);

  useEffect(
    () =>
      registerStudioRailAction({
        id: "assistant",
        label: "Assistant",
        slot: "bottom",
        order: -10,
        active: mode !== "closed" && !hidden,
        icon: (active) => <Sparkles size={20} strokeWidth={active ? 2 : 1.75} />,
        onSelect: () => {
          if (hidden) setAssistantMode("panel");
          else toggleAssistant();
        },
      }),
    [mode, hidden],
  );

  // Going somewhere else in Harbor leaves the full page; the side panel stays beside the page.
  useEffect(() => {
    if (lastPath.current === topPath) return;
    lastPath.current = topPath;
    if (mode === "page") setAssistantMode("closed");
  }, [topPath, mode]);

  // Escape (or Back) closes the panel or the full page before it leaves the page underneath.
  useEffect(() => {
    if (mode === "closed" || hidden) return;
    return pushBackHandler(() => {
      setAssistantMode("closed");
      return true;
    });
  }, [mode, hidden]);

  // Desktop has no global Escape-to-go-back, so the assistant listens for Escape itself. It
  // waits its turn when a menu or dialog is open elsewhere, so that one closes first.
  useEffect(() => {
    if (mode === "closed" || hidden) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || e.isComposing) return;
      const overlays = document.querySelectorAll(
        '[role="dialog"], [role="menu"], [role="listbox"]',
      );
      for (const el of overlays) {
        if (!el.closest("[data-assistant-root]")) return;
      }
      e.preventDefault();
      setAssistantMode("closed");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, hidden]);

  return (
    <AssistantRunnerContext.Provider value={runner}>
      {!hidden && mode === "panel" && <AssistantPanel />}
      {!hidden && mode === "page" && <AssistantPage />}
    </AssistantRunnerContext.Provider>
  );
}
