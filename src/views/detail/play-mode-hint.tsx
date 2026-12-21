import { X } from "lucide-react";
import { useOnboarding } from "@/lib/onboarding";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { useT } from "@/lib/i18n";

/**
 * Once, on the first title opened: a quiet line under the action row saying Play picks the stream
 * itself. It sits in the row's flow (the row wraps, and the line takes a line of its own) so it never
 * covers the synopsis. Pressing anything in the row, or ×, dismisses it for good.
 */
export function PlayModeHint({ children }: { children: React.ReactNode }) {
  const t = useT();
  const { settings } = useSettings();
  const { isDismissed, dismiss } = useOnboarding();
  const { openSettings } = useView();
  const visible = settings.instantPlay && !isDismissed("play-mode-hint");

  return (
    <>
      <span
        className="inline-flex"
        onClickCapture={() => {
          if (visible) dismiss("play-mode-hint");
        }}
      >
        {children}
      </span>
      {visible && (
        <p className="animate-nudge-in order-last flex basis-full items-center gap-1.5 text-[12px] leading-5 text-ink-subtle">
          <span>{t("Play picks the best stream for you.")}</span>
          <button
            type="button"
            onClick={() => openSettings("player", "play", "Play button behavior")}
            className="font-medium text-ink-muted underline-offset-2 transition-colors hover:text-ink hover:underline"
          >
            {t("Change")}
          </button>
          <button
            type="button"
            onClick={() => dismiss("play-mode-hint")}
            aria-label={t("Dismiss")}
            className="flex h-5 w-5 items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-raised hover:text-ink"
          >
            <X size={11} />
          </button>
        </p>
      )}
    </>
  );
}
