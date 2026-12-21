import { useEffect, useId, useRef, useSyncExternalStore } from "react";
import { useIsStudio } from "@/chrome/studio/use-studio";
import { isAndroidTv } from "@/lib/platform";
import { ModalShell } from "@/components/modal-shell";
import { buttonClass } from "@/components/studio";
import { useBigPicture } from "@/lib/big-picture";
import {
  answerDebridStop,
  debridStopButtons,
  getDebridStop,
  subscribeDebridStop,
} from "@/lib/debrid/stop-prompt";
import { debridStopText } from "@/lib/debrid/stopped";
import { useT } from "@/lib/i18n";
import { BpDebridStop } from "@/views/big-picture/bp-debrid-stop";

const DIRECT_NOTE =
  "Playing without debrid lets other people sharing this file see your IP address.";

/** What to do when debrid can't play a torrent. Mounted once, above every screen. */
export function DebridStopModal() {
  const state = useSyncExternalStore(subscribeDebridStop, getDebridStop);
  const tv = useBigPicture().active;
  if (!state.open) return null;
  return tv ? <BpDebridStop open={state} /> : <DesktopDebridStop open={state} />;
}

function DesktopDebridStop({
  open,
}: {
  open: Extract<ReturnType<typeof getDebridStop>, { open: true }>;
}) {
  const t = useT();
  // PARITY-DRIFT: the Google TV app never had the Studio version of this screen.
  const studio = useIsStudio() && !isAndroidTv();
  const titleId = useId();
  const mainRef = useRef<HTMLButtonElement | null>(null);
  const { request, back } = open;
  const canDirect = request.canDirect && !back;
  const { title, text } = debridStopText(
    request.stop,
    { inVideo: request.inVideo, canDirect, back },
    t,
  );

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  // The buttons change when the service is back.
  useEffect(() => mainRef.current?.focus({ preventScroll: true }), [back, request]);

  // The player behind it has its own keys. A focused button still gets Enter and Space.
  useEffect(() => {
    const keep = (e: KeyboardEvent) => {
      if (e.key !== "Escape") e.stopPropagation();
    };
    window.addEventListener("keydown", keep, true);
    return () => window.removeEventListener("keydown", keep, true);
  }, []);

  return (
    <ModalShell
      closing={false}
      backdropClassName="bg-black/55"
      onDismiss={() => answerDebridStop("close")}
      width={500}
      labelledBy={titleId}
    >
      <div className="px-6 pt-6">
        <h2 id={titleId} className="text-[17px] font-semibold tracking-tight text-ink">
          {title}
        </h2>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">{text}</p>
      </div>
      <div className={`flex flex-wrap items-center gap-2 px-6 pt-5 ${canDirect ? "" : "pb-6"}`}>
        {debridStopButtons(open).map(({ choice, label }, i) => (
          <button
            key={choice}
            ref={i === 0 ? mainRef : undefined}
            type="button"
            aria-busy={choice === "again" && open.busy ? true : undefined}
            onClick={() => answerDebridStop(choice)}
            className={
              studio
                ? buttonClass(i === 0 ? "primary" : "secondary")
                : i === 0
                  ? "harbor-press-pop h-9 rounded-md bg-ink px-4 text-[12.5px] font-semibold text-canvas transition-opacity hover:opacity-90"
                  : "harbor-press-pop h-9 rounded-md bg-elevated px-4 text-[12.5px] font-semibold text-ink-muted transition-colors hover:text-ink"
            }
          >
            {t(label)}
          </button>
        ))}
      </div>
      {canDirect && (
        <p className="px-6 pb-6 pt-4 text-[12px] leading-relaxed text-ink-subtle">
          {t(DIRECT_NOTE)}
        </p>
      )}
    </ModalShell>
  );
}
