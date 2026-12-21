import { Play } from "lucide-react";
import type { ReactNode } from "react";
import { ServiceLogo } from "@/components/service-logo";
import type { Meta } from "@/lib/cinemeta";
import { FILM_ORDER, FILMS, type FilmLanguage } from "@/lib/first-run/films";
import { mergeLoved } from "@/lib/first-run/loved";
import { useT } from "@/lib/i18n";
import { SERVICES } from "@/lib/providers/streaming";
import { useSettings, type StreamingService } from "@/lib/settings";
import { SOURCE_NAME, type SourceId } from "./chapter-home";
import { SUBLING_ICON } from "./film-player";
import { StageCap } from "./panel-parts";
import { Still, useLanguageName } from "./still";

const PROGRESS = [62, 18, 85, 40, 30, 71];

/** The films for "Watch and learn": the one you picked first, then the rest, never your own. */
export function learnFilms(film: FilmLanguage, native: FilmLanguage): FilmLanguage[] {
  return [film, ...FILM_ORDER.filter((l) => l !== film && l !== native)];
}

/** A small Home that fills in as you connect things, pick services and choose favourites. */
export function MiniHome({
  film,
  native,
  learning,
  sources,
  loved,
  titles,
}: {
  film: FilmLanguage;
  native: FilmLanguage;
  learning: boolean;
  sources: SourceId[];
  loved: Meta[];
  titles: Meta[];
}) {
  const t = useT();
  const nameOf = useLanguageName();
  const { settings } = useSettings();
  const hero = FILMS[film];
  const services = (Object.keys(SERVICES) as StreamingService[])
    .filter((s) => settings.streaming[s])
    .slice(0, 3);
  const pool = titles.filter((m) => m.poster);
  const because = loved.length
    ? mergeLoved(
        [pool.slice(7)],
        loved.map((m) => m.id),
        9,
      )
    : [];

  return (
    <div className="absolute inset-0 overflow-hidden bg-canvas">
      <StageCap live>{t("firstRun.home.live")}</StageCap>
      <div className="relative h-[46%] min-h-[220px]">
        <Still film={hero} drift className="absolute inset-0" />
        <div className="absolute inset-0 bg-[linear-gradient(0deg,var(--color-canvas)_0%,transparent_60%),linear-gradient(90deg,rgba(0,0,0,0.55),transparent_55%)]" />
        <div className="absolute bottom-[12%] start-8 flex flex-col items-start gap-2 text-white">
          <b className="fr-serif text-[34px] font-medium leading-none tracking-[-0.02em]">
            {hero.title}
          </b>
          <small className="text-[12px] text-white/70">
            {hero.year} · {nameOf(film)}
          </small>
          <span className="mt-1 inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12.5px] font-semibold text-black">
            <Play size={12} fill="currentColor" strokeWidth={0} />
            {t("Play")}
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-5 px-8 pb-8" data-first-run-mini-home="">
        {sources.length ? (
          <Rail
            title={
              <>
                {t("Continue Watching")}{" "}
                <span className="font-normal text-ink-subtle">
                  {t("firstRun.home.from", {
                    names: sources.map((s) => SOURCE_NAME[s]).join(", "),
                  })}
                </span>
              </>
            }
          >
            {FILM_ORDER.slice(0, 6).map((l, i) => (
              <div
                key={l}
                className="relative aspect-video w-[150px] shrink-0 overflow-hidden rounded-[8px]"
              >
                <Still film={FILMS[l]} className="absolute inset-0" />
                <div className="absolute inset-x-2 bottom-2 h-[3px] rounded-sm bg-white/25">
                  <i
                    className="block h-full rounded-sm bg-white"
                    style={{ width: `${PROGRESS[i]}%` }}
                  />
                </div>
              </div>
            ))}
          </Rail>
        ) : (
          <Rail title={t("Continue Watching")}>
            <div className="relative flex gap-2.5">
              {Array.from({ length: 5 }, (_, i) => (
                <div
                  key={i}
                  className="aspect-video w-[150px] shrink-0 rounded-[8px] bg-white/[0.04] shadow-[inset_0_0_0_1px_var(--color-edge-soft)]"
                />
              ))}
              <p className="absolute inset-0 grid place-items-center text-[12.5px] text-ink-subtle">
                {t("firstRun.home.ghost")}
              </p>
            </div>
          </Rail>
        )}
        {because.length > 0 && (
          <Rail title={t("Because you loved these")}>
            {because.map((m) => (
              <Poster key={m.id} meta={m} />
            ))}
          </Rail>
        )}
        {learning && (
          <Rail
            title={
              <>
                <img
                  src={SUBLING_ICON}
                  alt=""
                  className="me-1.5 inline h-4 w-4 rounded-[4px] align-[-2px]"
                />
                {t("Watch and learn")}
              </>
            }
          >
            {learnFilms(film, native).map((l) => (
              <div
                key={l}
                className="relative aspect-video w-[150px] shrink-0 overflow-hidden rounded-[8px]"
              >
                <Still film={FILMS[l]} className="absolute inset-0" />
                <span className="absolute bottom-1.5 start-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10.5px] font-medium text-white">
                  {nameOf(l)}
                </span>
              </div>
            ))}
          </Rail>
        )}
        {services.map((svc, si) => (
          <Rail
            key={svc}
            title={
              <span className="inline-flex items-center gap-2">
                {t("firstRun.home.popularOn")}
                <ServiceLogo service={svc} height={13} />
              </span>
            }
          >
            {pool.slice(si * 3, si * 3 + 9).map((m) => (
              <Poster key={m.id} meta={m} />
            ))}
          </Rail>
        ))}
      </div>
    </div>
  );
}

function Rail({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="fr-card-in">
      <h4 className="mb-2.5 text-[13.5px] font-semibold text-ink">{title}</h4>
      <div className="flex gap-2.5 overflow-hidden">{children}</div>
    </div>
  );
}

function Poster({ meta }: { meta: Meta }) {
  return (
    <div className="aspect-[2/3] w-[92px] shrink-0 overflow-hidden rounded-[8px] bg-raised">
      {meta.poster && (
        <img src={meta.poster} alt="" draggable={false} className="h-full w-full object-cover" />
      )}
    </div>
  );
}
