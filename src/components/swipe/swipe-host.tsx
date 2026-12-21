import { lazy, Suspense, useEffect, useRef } from "react";
import { tvFocus } from "@/lib/keyboard-navigation";
import { useParental } from "@/lib/parental";
import { useActiveKid, useProfiles } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";
import { closeSwipe, useSwipe } from "@/lib/swipe/swipe-store";

const SwipePanel = lazy(() => import("./swipe-panel").then((m) => ({ default: m.SwipePanel })));

/** Shows Swipe to choose, only for a profile that may open films or shows, and ends it with it. */
export function SwipeHost() {
  const { open } = useSwipe();
  const { settings } = useSettings();
  const { locked, hiddenTabs } = useParental();
  const { activeProfile, pickerOpen } = useProfiles();
  const kid = useActiveKid();
  const before = useRef<HTMLElement | null>(null);
  const allowed = {
    movies: !(locked && hiddenTabs.movies),
    shows: !(locked && hiddenTabs.shows),
    anime: !settings.hideContent.anime && !hiddenTabs.anime,
  };
  const off = !!kid || pickerOpen || (!allowed.movies && !allowed.shows);
  const profile = activeProfile?.id;

  useEffect(() => closeSwipe, [profile]);
  useEffect(() => {
    if (off && open) closeSwipe();
  }, [off, open]);
  useEffect(() => {
    if (!open) return;
    before.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      const last = before.current;
      before.current = null;
      // The list it was chosen from is gone by now, so the button that opens that list stands in.
      const back =
        last && last !== document.body && document.contains(last)
          ? last
          : document.querySelector<HTMLElement>('[data-rail-foot] button[aria-haspopup="menu"]');
      if (back) tvFocus(back);
    };
  }, [open]);

  if (!open || off) return null;
  return (
    <Suspense fallback={null}>
      <SwipePanel allowed={allowed} />
    </Suspense>
  );
}
