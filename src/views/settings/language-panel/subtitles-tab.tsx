import { useEffect, useState } from "react";
import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";
import { isMacDesktop, isWindowsDesktop } from "@/lib/platform";
import { harborServer } from "@/lib/server/info";
import { macEars, removeSpeechModel, speechModelSize } from "@/lib/subling/native";
import { Section, ToggleRow } from "../shared";
import { LanguagesPicker } from "../streaming-panel";
import { DualSubtitleSection } from "./dual-subtitle-section";
import { LocalSubtitlesSection } from "./local-subtitles-section";

/** On Windows this is up to the processor, and to how the app was built. */
function useListens(): boolean {
  const [listens, setListens] = useState(isMacDesktop);
  useEffect(() => {
    if (isWindowsDesktop()) void macEars.check("en").then((check) => setListens(!!check.ok));
  }, []);
  return listens && !harborServer();
}

/** Windows only: a Mac's speech files belong to macOS. The next time they are needed, Pier asks
 * to download them again. */
function DeleteSpeechFiles() {
  const t = useT();
  const [bytes, setBytes] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"busy" | "failed" | null>(null);
  useEffect(() => void speechModelSize().then(setBytes), []);
  if (!bytes) return null;
  const remove = async () => {
    setBusy(true);
    const result = await removeSpeechModel();
    setError(result === "removed" ? null : result);
    setBytes(await speechModelSize());
    setBusy(false);
  };
  return (
    <div className="flex flex-col items-start gap-1 ps-4">
      <button
        type="button"
        disabled={busy}
        onClick={() => void remove()}
        className="text-[15.5px] text-ink underline-offset-4 hover:underline disabled:opacity-60"
      >
        {t("Delete the speech files ({size} MB)", { size: Math.max(1, Math.round(bytes / 1e6)) })}
      </button>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error === "busy"
            ? t("Subtitles are being made right now. Stop them first, then delete the files.")
            : t("The speech files couldn't be deleted.")}
        </p>
      )}
    </div>
  );
}

export function SubtitlesLanguageTab() {
  const { settings, update } = useSettings();
  const t = useT();
  const listens = useListens();
  return (
    <>
      <Section
        title={t("Subtitle languages")}
        subtitle={t("Pier looks for subtitles in this order. Put your preferred language first.")}
      >
        <LanguagesPicker
          value={settings.preferredSubLangs}
          onChange={(langs) => update({ preferredSubLangs: langs })}
        />
      </Section>

      <DualSubtitleSection />
      <Section
        title={t("Subling")}
        subtitle={t("Learn from what you watch: translations, word look-ups and flashcards.")}
      >
        <ToggleRow
          label={t("Subling in the player")}
          sub={t(
            "Draws the subtitles itself, so you can point at a word to look it up. Its own settings are on the Subling page.",
          )}
          value={settings.sublingInPlayer}
          onChange={(sublingInPlayer) => update({ sublingInPlayer })}
        />
        <ToggleRow
          label={t("Subling's line keys come first")}
          sub={t(
            "While Subling shows subtitles: A previous line, S replay, D next line, Q make a card, B bookmark, and 1 to 4 over a word. Off, these keys do what they do in Pier.",
          )}
          value={settings.sublingKeysFirst}
          onChange={(sublingKeysFirst) => update({ sublingKeysFirst })}
        />
        {listens && (
          <ToggleRow
            label={t("Offer subtitles made from the sound")}
            sub={
              isWindowsDesktop()
                ? t(
                    "When a video has no subtitles, Subling asks whether to write them from what is said. You can always start it yourself in Subling's subtitle menu. The sound never leaves this PC.",
                  )
                : t(
                    "When a video has no subtitles, Subling asks whether to write them from what is said. You can always start it yourself in Subling's subtitle menu. It needs macOS 26, and the sound never leaves this Mac.",
                  )
            }
            value={settings.sublingOfferMade}
            onChange={(sublingOfferMade) => update({ sublingOfferMade })}
          />
        )}
        {listens && isWindowsDesktop() && <DeleteSpeechFiles />}
      </Section>
      <LocalSubtitlesSection
        folder={settings.localSubtitleFolder}
        onChange={(folder) => update({ localSubtitleFolder: folder })}
        toastPosition={settings.localSubtitleToastPosition}
        onToastPositionChange={(localSubtitleToastPosition) =>
          update({ localSubtitleToastPosition })
        }
      />

      <Section
        title={t("Choosing a track")}
        subtitle={t("Which subtitle Pier lands on when more than one is available.")}
      >
        <ToggleRow
          label={t("Prefer embedded subtitles")}
          sub={t(
            "Keep the subtitle track included in the video file instead of switching to a downloaded one.",
          )}
          value={settings.preferEmbeddedSubs}
          onChange={(v) => update({ preferEmbeddedSubs: v })}
        />
        <ToggleRow
          label={t("Forced subs with native audio")}
          sub={t(
            "When the audio already matches your subtitle language, pick a forced track (foreign dialogue and signs only) instead of full subtitles. If the file has no forced track, subtitles stay off.",
          )}
          value={settings.forcedSubsWhenNativeAudio}
          onChange={(v) => update({ forcedSubsWhenNativeAudio: v })}
        />
        <ToggleRow
          label={t("Upgrade subtitles when better ones load")}
          sub={t(
            "Switch to a better language match if it arrives after playback starts. Leave off to keep the current track.",
          )}
          value={settings.subtitleAutoUpgrade}
          onChange={(v) => update({ subtitleAutoUpgrade: v })}
        />
      </Section>

      <Section
        title={t("Turning them on")}
        subtitle={t("Whether subtitles are showing the moment a video starts.")}
      >
        <ToggleRow
          label={t("Start with subtitles off")}
          sub={t(
            "Find subtitles without showing them automatically. You can turn them on in the player.",
          )}
          value={settings.subtitlesOffByDefault}
          onChange={(v) => update({ subtitlesOffByDefault: v })}
        />
        <ToggleRow
          label={t("Choose subtitles before playback")}
          sub={t(
            "Choose the exact track and language after picking a source, before the video starts.",
          )}
          value={settings.subtitlePreselect}
          onChange={(v) => update({ subtitlePreselect: v })}
        />
        <ToggleRow
          label={t("Subtitle indicator dot")}
          sub={t("Show a green dot on the player's subtitle button when subtitles are active.")}
          value={settings.showSubtitleIndicator}
          onChange={(v) => update({ showSubtitleIndicator: v })}
        />
      </Section>
    </>
  );
}
