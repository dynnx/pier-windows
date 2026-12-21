import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocalDay } from "@/hooks/use-local-day";
import { useOnboarding } from "@/lib/onboarding";
import { markAsked, readAsked, seasonKey, seasonToOffer, seasonTurnOn } from "@/lib/season-ask";
import { useSettings } from "@/lib/settings";
import { useTvUpdate } from "@/lib/tv-update/store";
import { useView } from "@/lib/view";
import { useBpT } from "./bp-i18n";
import { BpsButton, BpsDialog } from "./studio";

// Long enough for Home to settle before a dialog takes the remote.
const SETTLE_MS = 6_000;

/**
 * The television's copy of the desktop's SeasonAskToast (season-ask-toast.tsx): the seasonal
 * look is off until asked for, and once a season, when it comes round, this offers it.
 * Never over playback or the update dialog. Google TV app only (bp-tv-app.tsx).
 */
export function BpSeasonAsk() {
  const { settings, update } = useSettings();
  const { onboarded } = useOnboarding();
  const { player, topKind } = useView();
  const updatePrompt = useTvUpdate().prompt;
  const t = useBpT();
  const today = useLocalDay(true);
  const [asked, setAsked] = useState(readAsked);
  const [settled, setSettled] = useState(false);
  const playing = !!player || topKind === "live" || topKind === "vod";

  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, []);

  const season = onboarded ? seasonToOffer(settings, asked, today) : null;
  const root = document.querySelector<HTMLElement>("[data-bp-root]");
  if (!season || !settled || playing || updatePrompt || !root) return null;

  const answer = (on: boolean) => {
    const key = seasonKey(season, today);
    markAsked(key);
    setAsked((list) => [...list, key]);
    if (on) update(seasonTurnOn(season));
  };
  const question =
    season === "winter"
      ? t("Snow and the Midwinter card, for the holidays?")
      : season === "halloween"
        ? t("Halloween colors and the Spooktober card?")
        : t("Warm summer colors on Home?");

  return createPortal(
    <BpsDialog
      title={question}
      description={t("You can change it any time in Settings.")}
      onClose={() => answer(false)}
      actions={
        <>
          <BpsButton tone="primary" onSelect={() => answer(true)}>
            {t("Turn on")}
          </BpsButton>
          <BpsButton onSelect={() => answer(false)}>{t("Not now")}</BpsButton>
        </>
      }
    />,
    root,
  );
}
