import { useEffect, useState } from "react";
import { useLocalDay } from "@/hooks/use-local-day";
import { useMediaQuery } from "@/lib/use-media-query";
import { shownSeason, type Season } from "@/lib/season";
import { useSettings } from "@/lib/settings";
import "./festive-overlay.css";

/** The season drifting behind the page. It never takes a click and never covers a word. */
export function FestiveOverlay() {
  const { settings } = useSettings();
  const season = shownSeason(settings, useLocalDay(settings.festiveSnow));
  const still = useMediaQuery("(prefers-reduced-motion: reduce)");
  const watched = useWindowInFront(!!season && !still);
  if (!season || still) return null;
  return (
    <div className="festive-overlay" aria-hidden="true" data-paused={watched ? undefined : ""}>
      {LAYERS[season].map((layer) => (
        <div key={layer} className={layer} />
      ))}
    </div>
  );
}

const LAYERS: Record<Season, readonly string[]> = {
  winter: [
    "festive-snow festive-snow-far",
    "festive-snow festive-snow-mid",
    "festive-snow festive-snow-near",
  ],
  halloween: ["season-moon", "season-bats season-bats-far", "season-bats season-bats-near"],
  summer: ["season-glow season-glow-far", "season-glow season-glow-near"],
};

/** Snow nobody is looking at should not cost battery: it waits while another window is in front. */
function useWindowInFront(active: boolean): boolean {
  const [front, setFront] = useState(true);
  useEffect(() => {
    if (!active) return;
    const look = () => setFront(!document.hidden && document.hasFocus());
    look();
    window.addEventListener("focus", look);
    window.addEventListener("blur", look);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.removeEventListener("focus", look);
      window.removeEventListener("blur", look);
      document.removeEventListener("visibilitychange", look);
    };
  }, [active]);
  return front;
}
