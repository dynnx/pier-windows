import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { SportsReminderLoop } from "@/components/sports-reminder-loop";
import { useActiveKid } from "@/lib/profiles";
import { setSportsBanner, type SportsAlert } from "@/lib/sports/alert-sink";
import { useSportsEnabled } from "@/lib/sports/enabled";
import { useBpStudio } from "../studio";

const SHOWN_MS = 8_000;
const MOST = 4;

/**
 * Games and channels someone follows, told over whatever is on, the player included. It is drawn
 * only: the remote never lands on it. Google TV app only (bp-tv-app.tsx).
 */
export function BpSportsAlerts() {
  const enabled = useSportsEnabled();
  const kid = useActiveKid() !== null;
  return enabled && !kid ? <Alerts /> : null;
}

function Alerts() {
  const studio = useBpStudio();
  const [queue, setQueue] = useState<SportsAlert[]>([]);
  const shown = queue[0];

  useEffect(() => {
    setSportsBanner((alert) => setQueue((all) => [...all, alert].slice(0, MOST)));
    return () => setSportsBanner(null);
  }, []);

  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setQueue((all) => all.slice(1)), SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);

  return (
    <>
      <SportsReminderLoop scores />
      {shown &&
        createPortal(
          <div
            role="status"
            data-bp-sports-alert
            className={`pointer-events-none fixed end-[4vw] top-[5vh] z-[1450] flex w-[clamp(280px,25vw,480px)] flex-col gap-[clamp(6px,1vh,14px)] bg-elevated px-[clamp(16px,1.5vw,28px)] py-[clamp(12px,1.8vh,24px)] text-ink ${
              studio
                ? "rounded-[16px]"
                : "rounded-[clamp(14px,1.6vh,22px)] shadow-[0_24px_70px_-20px_rgba(0,0,0,0.9)]"
            }`}
          >
            {shown.sides ? (
              shown.sides.map((side, i) => (
                <span
                  key={i}
                  className="flex items-center gap-[clamp(10px,0.9vw,16px)] text-[clamp(16px,2.2vh,26px)] font-semibold leading-tight"
                >
                  {side.logo && (
                    <img
                      src={side.logo}
                      alt=""
                      className="h-[1.4em] w-[1.4em] shrink-0 object-contain"
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate">{side.name}</span>
                  <span
                    className={`tabular-nums ${side.changed ? "text-accent" : ""}`}
                  >
                    {side.score}
                  </span>
                </span>
              ))
            ) : (
              <span className="text-[clamp(16px,2.2vh,26px)] font-semibold leading-tight">
                {shown.title}
              </span>
            )}
            <span className="truncate text-[clamp(13px,1.7vh,20px)] font-medium text-ink-muted">
              {shown.body}
            </span>
          </div>,
          document.body,
        )}
    </>
  );
}
