import { Eye, EyeOff } from "lucide-react";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";

/** The no-spoiler switch, at the top of Sports. The same setting is in Personalize. */
export function HideScoresButton() {
  const t = useT();
  const { settings, update } = useSettings();
  const hidden = settings.sportsHideScores;
  const Icon = hidden ? EyeOff : Eye;
  return (
    <button
      type="button"
      className="sh-button sh-hide-scores"
      aria-pressed={hidden}
      title={t("Hide scores")}
      onClick={() => update({ sportsHideScores: !hidden })}
    >
      <Icon size={17} aria-hidden="true" />
      <span>{t("Hide scores")}</span>
    </button>
  );
}
