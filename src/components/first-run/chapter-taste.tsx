import { Captions, Heart, House, MonitorSmartphone } from "lucide-react";
import { TASTE_MAX } from "@/components/onboarding/taste-step";
import { useCloudState } from "@/lib/cloud/use-github-account";
import type { Meta } from "@/lib/cinemeta";
import type { FilmLanguage } from "@/lib/first-run/films";
import { useT } from "@/lib/i18n";
import { SOURCE_NAME, type SourceId } from "./chapter-home";
import { SUBLING_ICON } from "./film-player";
import { FOCUS_RING, PanelActions, PanelHead, StageCap } from "./panel-parts";
import { useLanguageName } from "./still";

/** Tapping a poster: in if there is room, out if picked; a sixth replaces the oldest. */
export function toggleTaste(picks: Meta[], meta: Meta): Meta[] {
  if (picks.some((p) => p.id === meta.id)) return picks.filter((p) => p.id !== meta.id);
  const next = [...picks, meta];
  return next.length > TASTE_MAX ? next.slice(next.length - TASTE_MAX) : next;
}

export function TastePanel({
  picks,
  label,
  onNext,
  onBack,
}: {
  picks: Meta[];
  label: string;
  onNext: () => void;
  onBack: () => void;
}) {
  const t = useT();
  return (
    <>
      <PanelHead
        n={4}
        label={label}
        title={t("firstRun.taste.title")}
        soft={t("firstRun.taste.titleSoft")}
        lead={t("firstRun.taste.lead")}
      />
      <div className="flex gap-2">
        {Array.from({ length: TASTE_MAX }, (_, i) => {
          const meta = picks[i];
          return (
            <div
              key={i}
              data-first-run-slot={meta ? "full" : "empty"}
              className={`aspect-[2/3] w-[58px] overflow-hidden rounded-[7px] ${meta ? "fr-card-in" : "shadow-[inset_0_0_0_1.5px_var(--color-edge)] [background:repeating-linear-gradient(135deg,transparent_0_6px,rgba(255,255,255,0.02)_6px_12px)]"}`}
            >
              {meta?.poster && (
                <img src={meta.poster} alt="" className="h-full w-full object-cover" />
              )}
            </div>
          );
        })}
      </div>
      <PanelActions
        label={picks.length ? t("Continue") : t("firstRun.taste.skip")}
        onNext={onNext}
        onBack={onBack}
      />
    </>
  );
}

/** The wall of posters to pick favourites from. */
export function TasteWall({
  titles,
  picks,
  onToggle,
}: {
  titles: Meta[] | null;
  picks: Meta[];
  onToggle: (meta: Meta) => void;
}) {
  const t = useT();
  const picked = new Set(picks.map((m) => m.id));
  return (
    <div className="absolute inset-0 overflow-y-auto overscroll-contain bg-canvas">
      <StageCap>
        {picks.length >= TASTE_MAX ? t("firstRun.taste.full") : t("firstRun.taste.tap")}
      </StageCap>
      <div
        data-tv-nav-zone=""
        className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2.5 px-6 pb-8 pt-[68px]"
      >
        {titles === null
          ? Array.from({ length: 24 }, (_, i) => (
              <div key={i} className="aspect-[2/3] animate-pulse rounded-[10px] bg-raised" />
            ))
          : titles.map((m) => {
              const on = picked.has(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={m.name}
                  data-first-run-taste={m.id}
                  onClick={() => onToggle(m)}
                  className={`group relative aspect-[2/3] overflow-hidden rounded-[10px] bg-raised transition-[transform,filter,box-shadow] duration-200 ${FOCUS_RING} ${
                    on
                      ? "shadow-[0_0_0_2px_var(--color-canvas),0_0_0_3.5px_var(--color-ink)]"
                      : picks.length
                        ? "brightness-[0.55] hover:brightness-100 focus-visible:brightness-100"
                        : "hover:scale-[1.03]"
                  }`}
                >
                  {m.poster && (
                    <img
                      src={m.poster}
                      alt=""
                      loading="lazy"
                      draggable={false}
                      className="h-full w-full object-cover"
                    />
                  )}
                  <span
                    className={`absolute end-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white transition-opacity ${on ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
                  >
                    <Heart
                      size={14}
                      fill={on ? "#ff375f" : "none"}
                      stroke={on ? "#ff375f" : "currentColor"}
                    />
                  </span>
                </button>
              );
            })}
      </div>
    </div>
  );
}

export function ReadyPanel({
  native,
  film,
  learning,
  sources,
  picks,
  label,
  onFinish,
  onBack,
}: {
  native: FilmLanguage;
  film: FilmLanguage;
  learning: boolean;
  sources: SourceId[];
  picks: number;
  label: string;
  onFinish: () => void;
  onBack: () => void;
}) {
  const t = useT();
  const nameOf = useLanguageName();
  const signed = !!useCloudState().user;
  const lines: [React.ReactNode, string, string][] = [
    [<Captions size={18} />, "subs", t("firstRun.ready.subs", { language: nameOf(native) })],
  ];
  if (learning)
    lines.push([
      <img src={SUBLING_ICON} alt="" className="h-[18px] w-[18px] rounded-[4px]" />,
      "learning",
      t("firstRun.ready.learning", { language: nameOf(film) }),
    ]);
  lines.push([
    <MonitorSmartphone size={18} />,
    "sync",
    signed ? t("firstRun.ready.signedIn") : t("firstRun.ready.local"),
  ]);
  if (sources.length)
    lines.push([
      <House size={18} />,
      "sources",
      t("firstRun.ready.history", { names: sources.map((s) => SOURCE_NAME[s]).join(", ") }),
    ]);
  if (picks)
    lines.push([
      <Heart size={18} />,
      "taste",
      picks === 1 ? t("firstRun.ready.favorite") : t("firstRun.ready.favorites", { count: picks }),
    ]);
  return (
    <>
      <PanelHead
        n={5}
        label={label}
        title={t("firstRun.ready.title")}
        lead={t("firstRun.ready.lead")}
      />
      <div className="flex max-w-[380px] flex-col">
        {lines.map(([icon, key, text]) => (
          <div
            key={key}
            data-first-run-summary={key}
            className="flex items-center gap-3 border-b border-edge-soft py-3 text-[14px] text-ink-muted last:border-b-0 [&_svg]:shrink-0 [&_svg]:text-ink-subtle"
          >
            {icon}
            <span>{text}</span>
          </div>
        ))}
      </div>
      <PanelActions label={t("Enter Pier")} onNext={onFinish} onBack={onBack} />
    </>
  );
}
