import { SublingLanguagePresets } from "@/components/subling/language-presets";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { LanguagesPicker } from "@/views/settings/streaming-panel";

export function SubtitlesStep() {
  const { settings, update } = useSettings();
  const t = useT();
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-[28px] font-medium leading-tight tracking-tight text-ink">
          {t("Pick your subtitle languages")}
        </h1>
        <p className="text-[14px] leading-relaxed text-ink-muted">
          {t(
            "When playback starts, Pier finds and loads a subtitle in one of these languages automatically. The first available match wins, so put your main language first.",
          )}
        </p>
      </div>
      <LanguagesPicker
        value={settings.preferredSubLangs}
        onChange={(langs) => update({ preferredSubLangs: langs })}
      />
      <div className="flex flex-col gap-3">
        <h2 className="text-[18px] font-medium text-ink">{t("Learning a language?")}</h2>
        <p className="text-[15px] leading-relaxed text-ink-muted">
          {t(
            "Pier then starts with subtitles in that language and shows the translation underneath. You can change it later in Settings.",
          )}
        </p>
        <SublingLanguagePresets />
      </div>
    </div>
  );
}
