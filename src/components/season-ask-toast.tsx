import { Ghost, Snowflake, Sun, X } from "lucide-react";
import { useState } from "react";
import { useLocalDay } from "@/hooks/use-local-day";
import { useT } from "@/lib/i18n";
import { useOnboarding } from "@/lib/onboarding";
import { markAsked, readAsked, seasonKey, seasonToOffer, seasonTurnOn } from "@/lib/season-ask";
import { useSettings } from "@/lib/settings";

const ICON = { winter: Snowflake, halloween: Ghost, summer: Sun } as const;

/** The seasonal look is off until asked for: once a season, when it comes round, this offers it. */
export function SeasonAskToast() {
  const { settings, update } = useSettings();
  const { onboarded } = useOnboarding();
  const t = useT();
  const today = useLocalDay(true);
  const [asked, setAsked] = useState(readAsked);
  const season = onboarded ? seasonToOffer(settings, asked, today) : null;
  if (!season) return null;

  const answer = (on: boolean) => {
    const key = seasonKey(season, today);
    markAsked(key);
    setAsked((list) => [...list, key]);
    if (on) update(seasonTurnOn(season));
  };
  const Icon = ICON[season];
  const question =
    season === "winter"
      ? t("Snow and the Midwinter card, for the holidays?")
      : season === "halloween"
        ? t("Halloween colors and the Spooktober card?")
        : t("Warm summer colors on Home?");

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[250] flex justify-center px-6">
      <div
        role="dialog"
        aria-label={t("Seasonal look")}
        data-season-ask={season}
        className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-edge bg-surface/98 py-2.5 ps-3 pe-2 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.75)] animate-popover-in"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-elevated text-ink">
          <Icon size={18} strokeWidth={2} aria-hidden />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[13.5px] font-semibold text-ink">{question}</span>
          <span className="text-[12px] text-ink-muted">
            {t("You can change it any time in Settings.")}
          </span>
        </div>
        <button
          type="button"
          onClick={() => answer(true)}
          className="ms-2 inline-flex h-9 items-center rounded-full bg-ink px-4 text-[12.5px] font-semibold text-canvas transition-transform hover:scale-[1.04]"
        >
          {t("Turn on")}
        </button>
        <button
          type="button"
          onClick={() => answer(false)}
          aria-label={t("Not now")}
          title={t("Not now")}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-elevated hover:text-ink"
        >
          <X size={15} strokeWidth={2.2} />
        </button>
      </div>
    </div>
  );
}
