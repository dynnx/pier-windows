import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { HarborMark } from "@/components/icons/harbor-mark";
import { FILMS, isFilmLanguage, type FilmLanguage } from "@/lib/first-run/films";
import { LANGUAGES, useT, useUiLanguage, type UiLanguage } from "@/lib/i18n";
import { Still } from "./still";

/** The greeting's order: the languages most people pick first. */
const ORDER: UiLanguage[] = [
  "en",
  "es",
  "fr",
  "de",
  "it",
  "pt",
  "ja",
  "ko",
  "zh",
  "ru",
  "tr",
  "vi",
  "hi",
  "ar",
  "pl",
  "id",
];
export const GREETINGS = ORDER.flatMap((code) => LANGUAGES.filter((l) => l.code === code));
const HOLD_MS = 1800;

/**
 * The first screen: Pier's name, and "Hello" in each of its languages, each over a still from a
 * film made in that language. Picking a greeting is picking Pier's language.
 */
export function Greeting({
  onPick,
  onSkip,
  leaving,
}: {
  onPick: (code: UiLanguage) => void;
  onSkip: () => void;
  leaving: boolean;
}) {
  const t = useT();
  const ui = useUiLanguage();
  const [shown, setShown] = useState(0);
  const [held, setHeld] = useState<number | null>(null);
  const at = held ?? shown;
  const current = GREETINGS[at] ?? GREETINGS[0];

  // Two layers trade places, so one still fades into the next.
  const [layers, setLayers] = useState<[FilmLanguage, FilmLanguage]>(["en", "en"]);
  const [front, setFront] = useState(0);
  const filmOf = (code: string): FilmLanguage | null => (isFilmLanguage(code) ? code : null);
  const last = useRef<FilmLanguage>("en");
  useEffect(() => {
    const film = filmOf(current.code);
    if (!film || film === last.current) return;
    last.current = film;
    setFront((f) => {
      const next = f ^ 1;
      setLayers((l) => {
        const copy: [FilmLanguage, FilmLanguage] = [l[0], l[1]];
        copy[next] = film;
        return copy;
      });
      return next;
    });
  }, [current.code]);

  useEffect(() => {
    if (held !== null) return;
    const id = window.setInterval(() => setShown((i) => (i + 1) % GREETINGS.length), HOLD_MS);
    return () => window.clearInterval(id);
  }, [held]);

  const first = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    first.current?.focus({ preventScroll: true });
  }, []);

  const chosen = GREETINGS.find((g) => g.code === ui) ?? GREETINGS[0];

  return (
    <div
      data-first-run-greeting=""
      className={`fixed inset-0 z-[2] overflow-hidden bg-black ${leaving ? "fr-out" : ""}`}
    >
      {layers.map((lang, i) => (
        <Still
          key={i}
          film={FILMS[lang]}
          drift
          className={`absolute inset-[-3%] transition-opacity duration-[900ms] ${front === i ? "opacity-50" : "opacity-0"}`}
        />
      ))}
      <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_50%_40%,rgba(0,0,0,0.15),rgba(0,0,0,0.85)),linear-gradient(0deg,#000_0%,transparent_50%)]" />
      <button
        type="button"
        onClick={onSkip}
        className="absolute end-6 top-5 z-[2] h-11 rounded-full px-4 text-[13px] font-medium text-white/60 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      >
        {t("Skip setup")}
      </button>
      <div className="absolute inset-x-0 top-[30%] flex -translate-y-1/2 flex-col items-center gap-3.5 text-white">
        <div className="fr-title-in fr-serif flex items-center gap-3.5 text-[clamp(64px,9vw,120px)] font-medium leading-none tracking-[-0.025em]">
          <HarborMark className="h-[0.95em] w-[0.95em]" />
          <span>Pier</span>
        </div>
        <div
          className="fr-title-in text-[13px] uppercase tracking-[0.42em] text-white/60"
          style={{ animationDelay: "0.25s" }}
        >
          {t("firstRun.greeting.tagline")}
        </div>
      </div>
      <div
        className="fr-title-in fr-sys absolute inset-x-0 bottom-[30%] flex flex-col items-center gap-1.5"
        style={{ animationDelay: "0.6s" }}
      >
        <div
          key={current.code}
          lang={current.code}
          dir={current.rtl ? "rtl" : "ltr"}
          className="fr-swap min-w-[2em] rounded-[0.28em] bg-[rgba(12,12,14,0.74)] px-[0.48em] pb-[0.12em] pt-[0.1em] text-center text-[clamp(24px,2.6vw,36px)] font-semibold text-white"
        >
          {current.greeting}
        </div>
        <div className="rounded-[0.3em] bg-[rgba(12,12,14,0.67)] px-[0.55em] pb-[0.12em] pt-[0.1em] text-[clamp(13px,1.2vw,16px)] font-medium text-[#e5e5ea]">
          {t("firstRun.greeting.pick")}
        </div>
      </div>
      <div
        className="fr-title-in absolute bottom-[7%] left-1/2 flex w-[min(92vw,980px)] -translate-x-1/2 flex-col items-center gap-3.5"
        style={{ animationDelay: "0.9s" }}
      >
        <div
          role="radiogroup"
          aria-label={t("firstRun.greeting.group")}
          className="flex flex-wrap justify-center gap-2"
        >
          {GREETINGS.map((g, i) => {
            const on = g.code === ui;
            return (
              <button
                key={g.code}
                ref={i === 0 ? first : undefined}
                type="button"
                role="radio"
                aria-checked={on}
                data-first-run-greet={g.code}
                onMouseEnter={() => setHeld(i)}
                onFocus={() => setHeld(i)}
                onMouseLeave={() => setHeld(null)}
                onBlur={() => setHeld(null)}
                onClick={() => onPick(g.code)}
                className={`fr-sys flex h-[54px] min-w-[96px] flex-col items-center justify-center rounded-[12px] px-3.5 backdrop-blur-[14px] transition-[background,transform] duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black ${
                  on
                    ? "bg-white text-black"
                    : "bg-[rgba(28,28,30,0.72)] text-white shadow-[0_0_0_1px_rgba(255,255,255,0.07)] hover:bg-[rgba(58,58,62,0.85)]"
                }`}
              >
                <b lang={g.code} className="text-[15px] font-semibold">
                  {g.greeting}
                </b>
                <small className={`text-[11px] ${on ? "text-[#555a63]" : "text-[#8e8e93]"}`}>
                  {g.nativeLabel}
                </small>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => onPick(chosen.code)}
          className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-[13px] text-white/70 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        >
          {t("firstRun.greeting.continueIn", { language: chosen.nativeLabel })}
          <ArrowRight size={15} className="dir-icon" />
        </button>
      </div>
    </div>
  );
}
