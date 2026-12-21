import { useEffect, useRef, useState } from "react";
import { SublingLanguagePresets } from "@/components/subling/language-presets";
import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";
import { isMacDesktop, isWindowsDesktop } from "@/lib/platform";
import { harborServer } from "@/lib/server/info";
import { installSublingHost, onSublingPage } from "@/lib/subling/host";
import { macEars, removeSpeechModel, speechModelSize } from "@/lib/subling/native";
import {
  OPEN_SUBLING_SETTINGS_EVENT,
  SUBLING_SETTINGS,
  isSublingSettings,
  openSublingPage,
  takeAskedSettings,
} from "@/lib/subling/pages";
import { startSublingEngine } from "@/lib/subling/state";
import { Section, ToggleRow } from "../shared";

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

/** Subling's own settings page: languages, play modes, look-ups, Anki, shortcuts, sync. */
function SublingSettingsPage() {
  const t = useT();
  const ref = useRef<HTMLIFrameElement>(null);
  const [first, setFirst] = useState<string | null>(null);

  useEffect(() => {
    installSublingHost();
    startSublingEngine();
    setFirst(takeAskedSettings() ?? SUBLING_SETTINGS); // Languages is Subling's first tab; a #hash would scroll Settings itself
    const open = () => {
      const path = takeAskedSettings();
      if (path) ref.current?.contentWindow?.location.replace(`/subling/${path}`);
    };
    window.addEventListener(OPEN_SUBLING_SETTINGS_EVENT, open);
    const stop = onSublingPage((from) => {
      if (from !== ref.current?.contentWindow) return;
      const path = from.location.pathname.slice("/subling/".length) + from.location.hash;
      if (isSublingSettings(path)) return;
      // Cards, words and the rest open in the Subling section.
      openSublingPage(path);
      from.location.replace(`/subling/${SUBLING_SETTINGS}`);
    });
    return () => {
      window.removeEventListener(OPEN_SUBLING_SETTINGS_EVENT, open);
      stop();
    };
  }, []);

  if (!first) return null;
  return (
    <iframe
      ref={ref}
      title={t("Subling settings")}
      src={`/subling/${first}`}
      allow="microphone; autoplay; clipboard-write"
      className="h-[max(480px,calc(100dvh-220px))] w-full rounded-[10px] border-0 bg-canvas"
    />
  );
}

export function SublingTab() {
  const { settings, update } = useSettings();
  const t = useT();
  const listens = useListens();
  return (
    <>
      <Section
        title={t("Subling")}
        subtitle={t("Learn from what you watch: translations, word look-ups and flashcards.")}
      >
        <SublingLanguagePresets />
        <ToggleRow
          label={t("Subling in the player")}
          sub={t(
            "Draws the subtitles itself, so you can point at a word to look it up.",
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
      <SublingSettingsPage />
    </>
  );
}
