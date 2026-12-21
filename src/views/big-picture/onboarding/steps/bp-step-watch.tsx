import { useEffect, useRef, useState } from "react";
import { FilmPlayer, SUBLING_BLUE, SUBLING_ICON } from "@/components/first-run/film-player";
import { Still, useLanguageName } from "@/components/first-run/still";
import {
  FILMS,
  filmLanguageOf,
  filmsFor,
  nativeFilmLanguage,
  type FilmLanguage,
} from "@/lib/first-run/films";
import { learningPatch, sublingPair } from "@/lib/first-run/learning";
import { useActiveKid } from "@/lib/profiles";
import { SFX } from "@/lib/sfx";
import { useSettings } from "@/lib/settings";
import { chooseSublingLanguages } from "@/lib/subling/host";
import { useBpT } from "../../bp-i18n";
import type { BpOnboardStepProps } from "../../bp-onboarding-frame";
import { BpOnboardAside } from "../bp-onboard-aside";
import { BP_ROW_FLUSH, BpDecisionNote, BpDecisionScroll } from "../bp-step-parts";

/**
 * Watching, on the TV: pick a film from a row of stills and say whether its language is one being
 * learned. The film plays beside the choices; Continue saves the choice into the real settings.
 */
export function BpStepWatch({ setPrimaryGuard }: BpOnboardStepProps) {
  const t = useBpT();
  const nameOf = useLanguageName();
  const { settings, update } = useSettings();
  const kid = !!useActiveKid();
  const native = nativeFilmLanguage(settings.uiLanguage);
  const films = filmsFor(native);
  const [film, setFilm] = useState<FilmLanguage>(() => {
    const was = settings.sublingTv.on ? filmLanguageOf(settings.sublingTv.learning) : null;
    return was && was !== native ? was : films[0];
  });
  const [learning, setLearning] = useState(() => !kid && settings.sublingTv.on);

  // Continue saves what the screen shows. Read through a ref so the guard never saves a stale pick.
  const latest = useRef({ film, learning, settings });
  latest.current = { film, learning, settings };
  useEffect(() => {
    setPrimaryGuard(() => {
      const now = latest.current;
      const choice = { native, film: now.film, learning: now.learning && !kid };
      update(learningPatch(now.settings, choice));
      const pair = sublingPair(choice);
      if (pair) void chooseSublingLanguages(pair);
      return true;
    });
    return () => setPrimaryGuard(null);
  }, [setPrimaryGuard, update, native, kid]);

  const filmName = nameOf(film);
  return (
    <BpDecisionScroll>
      <div data-bp-row style={BP_ROW_FLUSH}>
        <div data-bp-scroll-x className="flex gap-[clamp(8px,0.8vw,16px)]">
          {films.map((lang) => {
            const on = lang === film;
            return (
              <button
                key={lang}
                type="button"
                data-bp-focusable
                data-first-run-film={lang}
                aria-pressed={on}
                aria-label={`${FILMS[lang].title}, ${nameOf(lang)}`}
                onClick={() => {
                  SFX.click();
                  setFilm(lang);
                }}
                className={`relative aspect-video w-[clamp(150px,13vw,260px)] shrink-0 overflow-hidden rounded-[var(--bp-r-md)] transition-[filter] duration-[var(--bp-dur-fast)] ${
                  on ? "" : "brightness-[0.6]"
                }`}
              >
                <Still film={FILMS[lang]} className="absolute inset-0" />
                <span className="absolute inset-0 bg-[linear-gradient(0deg,rgba(0,0,0,0.7),transparent_60%)]" />
                <span className="absolute bottom-[8%] start-[6%] text-[clamp(12px,1.6vh,19px)] font-semibold text-white">
                  {nameOf(lang)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {!kid && (
        <div data-bp-row style={BP_ROW_FLUSH}>
          <button
            type="button"
            role="switch"
            data-bp-focusable
            data-first-run-learning=""
            aria-checked={learning}
            onClick={() => {
              SFX.click();
              setLearning((v) => !v);
            }}
            className={`flex w-full items-center gap-[clamp(12px,1.2vw,22px)] rounded-[var(--bp-r-md)] border px-[clamp(14px,1.3vw,26px)] py-[clamp(12px,1.6vh,22px)] text-start ${
              learning
                ? "border-transparent bg-[var(--bp-glass)]"
                : "border-[var(--bp-edge)] bg-[var(--bp-panel)]"
            }`}
          >
            <img
              src={SUBLING_ICON}
              alt=""
              className="h-[clamp(30px,3.6vh,48px)] w-[clamp(30px,3.6vh,48px)] rounded-[22%]"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-[clamp(14px,1.9vh,23px)] font-semibold text-ink">
                {t("firstRun.watch.learning", { language: filmName })}
              </span>
              <span className="block text-[clamp(12px,1.5vh,18px)] text-ink-muted">
                {learning
                  ? t("firstRun.watch.learningOn", { language: filmName })
                  : t("firstRun.watch.learningOff", { language: filmName })}
              </span>
            </span>
            <span
              aria-hidden
              className={`flex h-[clamp(24px,2.8vh,36px)] w-[clamp(42px,4.8vh,62px)] shrink-0 items-center rounded-full p-[3px] transition-colors ${learning ? "justify-end" : "justify-start bg-[var(--bp-edge)]"}`}
              style={learning ? { background: SUBLING_BLUE } : undefined}
            >
              <span className="h-full w-[clamp(18px,2.2vh,30px)] rounded-full bg-white" />
            </span>
          </button>
        </div>
      )}
      <BpDecisionNote
        text={t("firstRun.bp.playing", { title: FILMS[film].title, year: FILMS[film].year })}
      />
      <BpOnboardAside>
        <div className="relative aspect-video w-full overflow-hidden rounded-[var(--bp-r-lg)]">
          <FilmPlayer film={film} native={native} learning={learning && !kid} interactive={false} />
        </div>
      </BpOnboardAside>
    </BpDecisionScroll>
  );
}
