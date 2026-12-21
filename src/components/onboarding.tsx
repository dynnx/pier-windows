import { ArrowRight, X } from "lucide-react";
import { useEffect, useState } from "react";
import { FirstRun } from "@/components/first-run/first-run";
import { DoneStep } from "@/components/onboarding/done-step";
import { Dots } from "@/components/onboarding/dots";
import { LanguageStep } from "@/components/onboarding/language-step";
import { LayoutStep } from "@/components/onboarding/layout-step";
import { SplashStep } from "@/components/onboarding/splash-step";
import { StreamingStep } from "@/components/onboarding/streaming-step";
import { StremioStep } from "@/components/onboarding/stremio-step";
import { SubtitlesStep } from "@/components/onboarding/subtitles-step";
import { TasteStep, TASTE_MAX } from "@/components/onboarding/taste-step";
import { TmdbStep } from "@/components/onboarding/tmdb-step";
import { useBigPicture } from "@/lib/big-picture";
import type { Meta } from "@/lib/cinemeta";
import { setVote } from "@/lib/feed/preferences";
import { useT } from "@/lib/i18n";
import { useOnboarding, welcomeGate } from "@/lib/onboarding";
import { useActiveKid } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";
import { CLASSIC_THEME_ID } from "@/lib/theme";

type StepId =
  | "splash"
  | "language"
  | "layout"
  | "tmdb"
  | "stremio"
  | "streaming"
  | "subtitles"
  | "taste"
  | "done";
const STEPS: StepId[] = [
  "splash",
  "language",
  "layout",
  "tmdb",
  "stremio",
  "streaming",
  "subtitles",
  "taste",
  "done",
];

/**
 * The first run. Pier classic and kids profiles keep the original setup, which follows the old
 * `onboarded` flag. Everyone else gets the full-screen welcome, which starts by watching a film.
 * The welcome has its own versioned marker, so an install over Harbor or an older Pier (whose
 * settings already say onboarded) still sees it once; it keeps and starts from what is there.
 */
export function OnboardingModal() {
  const { onboarded, welcomed, finishWelcome } = useOnboarding();
  const bigPicture = useBigPicture().active;
  const kid = !!useActiveKid();
  const classic = useSettings().settings.theme.preset === CLASSIC_THEME_ID;
  const gate = welcomeGate({ onboarded, welcomed, kid, classic, bigPicture });
  if (gate === "classic") return <ClassicOnboarding />;
  if (gate === "welcome") return <FirstRun onDone={finishWelcome} />;
  return null;
}

function ClassicOnboarding() {
  const { onboarded, finishOnboarding } = useOnboarding();
  const bigPicture = useBigPicture().active;
  const t = useT();
  const [stepIdx, setStepIdx] = useState(0);
  const [closing, setClosing] = useState(false);
  const [tastePicks, setTastePicks] = useState<Meta[]>([]);

  useEffect(() => {
    if (onboarded || bigPicture) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [onboarded, bigPicture]);

  // Big Picture ships its own ten-foot setup at z-900. Leaving this mounted
  // underneath it keeps a second focusable dialog in native tab order and a
  // second owner of the body scroll lock.
  if (onboarded || bigPicture) return null;

  const step = STEPS[stepIdx];
  const isSplash = step === "splash";
  const isTaste = step === "taste";
  const toggleTaste = (m: Meta) =>
    setTastePicks((prev) =>
      prev.some((p) => p.id === m.id)
        ? prev.filter((p) => p.id !== m.id)
        : prev.length >= TASTE_MAX
          ? prev
          : [...prev, m],
    );
  const next = () => {
    if (isTaste) for (const m of tastePicks) setVote(m.id, "up", { name: m.name, type: m.type });
    setStepIdx((i) => Math.min(i + 1, STEPS.length - 1));
  };
  const skip = () => setStepIdx((i) => Math.min(i + 1, STEPS.length - 1));
  const back = () => setStepIdx((i) => Math.max(i - 1, 0));
  const finish = () => {
    setClosing(true);
    setTimeout(finishOnboarding, 320);
  };

  return (
    <div
      className={`fixed inset-0 z-[110] flex items-center justify-center bg-canvas/85 backdrop-blur-md ${
        closing ? "opacity-0 transition-opacity duration-300" : "animate-fade-in"
      }`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("Pier setup")}
        className={`relative flex max-h-[calc(100dvh-32px)] w-[min(93vw,660px)] flex-col overflow-hidden rounded-2xl border border-edge-soft bg-elevated/95 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.6)] ${closing ? "scale-[0.97] opacity-0 !transition-all !duration-300" : "animate-modal-in"}`}
      >
        {!isSplash && (
          <button
            onClick={finish}
            aria-label={t("Skip setup")}
            className="absolute end-5 top-5 z-10 flex h-9 w-9 items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-raised hover:text-ink"
          >
            <X size={17} />
          </button>
        )}

        {isSplash ? (
          <SplashStep onAdvance={next} />
        ) : (
          <>
            {/* Only this part scrolls, so the buttons below are on screen at every window size. */}
            <div
              key={step}
              data-onboarding-body=""
              className="flex h-[576px] min-h-0 shrink flex-col overflow-y-auto overscroll-contain px-10 py-8"
            >
              <div className="animate-step-in my-auto">
                {step === "language" && <LanguageStep />}
                {step === "layout" && <LayoutStep />}
                {step === "tmdb" && <TmdbStep />}
                {step === "stremio" && <StremioStep />}
                {step === "streaming" && <StreamingStep />}
                {step === "subtitles" && <SubtitlesStep />}
                {step === "taste" && <TasteStep selected={tastePicks} onToggle={toggleTaste} />}
                {step === "done" && <DoneStep />}
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-between border-t border-edge-soft bg-canvas/40 px-8 py-4">
              <Dots
                count={STEPS.length - 1}
                active={Math.max(stepIdx - 1, 0)}
                onJump={(i) => setStepIdx(i + 1)}
              />
              <div className="flex items-center gap-2.5">
                {(step === "tmdb" ||
                  step === "stremio" ||
                  step === "streaming" ||
                  step === "subtitles" ||
                  step === "taste") && (
                  <button
                    key={`skip-${step}`}
                    onClick={skip}
                    className="animate-skip-in h-11 rounded-full px-4 text-[13px] font-medium text-ink-subtle transition-colors hover:text-ink"
                  >
                    {t("Skip for now")}
                  </button>
                )}
                {stepIdx > 1 && stepIdx < STEPS.length - 1 && (
                  <button
                    onClick={back}
                    className="h-11 rounded-full px-5 text-[14px] font-medium text-ink-muted transition-colors hover:text-ink"
                  >
                    {t("Back")}
                  </button>
                )}
                {stepIdx < STEPS.length - 1 ? (
                  <button
                    onClick={next}
                    className="flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-[14px] font-semibold text-canvas transition-transform hover:scale-[1.03] active:scale-[0.97]"
                  >
                    {t("Continue")}
                    <ArrowRight size={15} strokeWidth={2.4} className="dir-icon" />
                  </button>
                ) : (
                  <button
                    onClick={finish}
                    className="flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-[14px] font-semibold text-canvas transition-transform hover:scale-[1.03] active:scale-[0.97]"
                  >
                    {t("Enter Pier")}
                    <ArrowRight size={15} strokeWidth={2.4} className="dir-icon" />
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
