import { FILMS, filmsFor, type FilmLanguage } from "@/lib/first-run/films";
import { useT } from "@/lib/i18n";
import { SUBLING_BLUE, SUBLING_ICON } from "./film-player";
import { FOCUS_RING, Fine, PanelActions, PanelHead, Toggle } from "./panel-parts";
import { Still, useLanguageName } from "./still";

/** Watching: pick a film from a row of stills, and say whether this is a language being learned. */
export function WatchPanel({
  native,
  film,
  learning,
  onFilm,
  onLearning,
  onNext,
  onBack,
  label,
}: {
  native: FilmLanguage;
  film: FilmLanguage;
  learning: boolean;
  onFilm: (film: FilmLanguage) => void;
  onLearning: (on: boolean) => void;
  onNext: () => void;
  onBack: () => void;
  label: string;
}) {
  const t = useT();
  const nameOf = useLanguageName();
  const filmName = nameOf(film);
  const own = nameOf(native);
  const current = FILMS[film];
  return (
    <>
      <PanelHead
        n={1}
        label={label}
        title={t("firstRun.watch.title")}
        soft={t("firstRun.watch.titleSoft")}
        lead={t("firstRun.watch.lead", { film: filmName, own })}
      />
      <div>
        <div
          role="radiogroup"
          aria-label={t("firstRun.watch.pick")}
          data-tv-nav-zone=""
          className="grid grid-cols-4 gap-2"
        >
          {filmsFor(native)
            .slice(0, 8)
            .map((lang) => {
              const on = lang === film;
              return (
                <button
                  key={lang}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  data-first-run-film={lang}
                  aria-label={t("firstRun.watch.filmIn", {
                    title: FILMS[lang].title,
                    language: nameOf(lang),
                  })}
                  onClick={() => onFilm(lang)}
                  className={`group relative aspect-[16/10] overflow-hidden rounded-[8px] bg-raised transition-[filter,box-shadow] duration-200 ${FOCUS_RING} ${
                    on
                      ? "shadow-[0_0_0_2px_var(--color-canvas),0_0_0_3.5px_var(--color-ink)]"
                      : "brightness-[0.62] saturate-[0.85] hover:brightness-100 hover:saturate-100 focus-visible:brightness-100"
                  }`}
                >
                  <Still film={FILMS[lang]} className="absolute inset-0" />
                  <span className="absolute inset-0 bg-[linear-gradient(0deg,rgba(0,0,0,0.7),transparent_60%)]" />
                  <span className="absolute bottom-[5px] start-[7px] text-[11.5px] font-medium text-white">
                    {nameOf(lang)}
                  </span>
                </button>
              );
            })}
        </div>
        <p className="mt-2.5 text-[12.5px] text-ink-subtle">
          {t("firstRun.watch.playing", { year: current.year })}{" "}
          <b className="font-medium text-ink">{current.title}</b>
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={learning}
        data-first-run-learning=""
        onClick={() => onLearning(!learning)}
        className={`flex w-full max-w-[380px] items-center gap-3.5 rounded-[14px] px-4 py-3.5 text-start transition-[background,box-shadow] ${FOCUS_RING} ${
          learning
            ? "bg-[rgba(10,132,255,0.08)] shadow-[inset_0_0_0_1px_rgba(10,132,255,0.35)]"
            : "bg-white/[0.03] shadow-[inset_0_0_0_1px_var(--color-edge-soft)] hover:bg-white/[0.05]"
        }`}
      >
        <img src={SUBLING_ICON} alt="" className="h-[30px] w-[30px] shrink-0 rounded-[8px]" />
        <span className="flex-1">
          <b className="block text-[14px] font-medium text-ink">
            {t("firstRun.watch.learning", { language: filmName })}
          </b>
          <span className="mt-px block text-[12.5px] leading-[1.45] text-ink-subtle">
            {learning
              ? t("firstRun.watch.learningOn", { language: filmName })
              : t("firstRun.watch.learningOff", { language: filmName })}
          </span>
        </span>
        <Toggle on={learning} color={SUBLING_BLUE} />
      </button>
      {learning && (
        <div className="-mt-3">
          <Fine>{t("firstRun.watch.sublingNote", { language: filmName })}</Fine>
        </div>
      )}
      <PanelActions onNext={onNext} onBack={onBack} />
    </>
  );
}
