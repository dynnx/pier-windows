import { Check, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { AnilistConnectModal } from "@/components/anilist/anilist-connect-modal";
import { LayoutStep } from "@/components/onboarding/layout-step";
import { StremioStep } from "@/components/onboarding/stremio-step";
import { TmdbStep } from "@/components/onboarding/tmdb-step";
import { MalConnectModal } from "@/components/mal/mal-connect-modal";
import { ServiceLogo } from "@/components/service-logo";
import { SimklDeviceModal } from "@/components/simkl/simkl-device-modal";
import { TraktDeviceModal } from "@/components/trakt/trakt-device-modal";
import anilistLogo from "@/assets/anilist.png";
import malLogo from "@/assets/mal.png";
import simklLogo from "@/assets/simkl.png";
import stremioWordmark from "@/assets/stremio-wordmark.png";
import traktLogo from "@/assets/trakt.png";
import { useAnilist } from "@/lib/anilist/provider";
import { useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { useMal } from "@/lib/mal/provider";
import { SERVICES } from "@/lib/providers/streaming";
import { useSettings, type StreamingService } from "@/lib/settings";
import { useSimkl } from "@/lib/simkl/provider";
import { useTrakt } from "@/lib/trakt/provider";
import { FOCUS_RING, Fine, PanelActions, PanelHead } from "./panel-parts";

export type SourceId = "stremio" | "trakt" | "simkl" | "anilist" | "mal";
type SubPage = "stremio" | "layout" | "tmdb" | null;

/** Which of the five places you can bring history from are connected now. */
export function useConnectedSources(): SourceId[] {
  const stremio = !!useAuth().user;
  const trakt = useTrakt().isConnected;
  const simkl = useSimkl().isConnected;
  const anilist = useAnilist().isConnected;
  const mal = useMal().isConnected;
  const all: [SourceId, boolean][] = [
    ["stremio", stremio],
    ["trakt", trakt],
    ["simkl", simkl],
    ["anilist", anilist],
    ["mal", mal],
  ];
  return all.filter(([, on]) => on).map(([id]) => id);
}

export const SOURCE_NAME: Record<SourceId, string> = {
  stremio: "Stremio",
  trakt: "Trakt",
  simkl: "Simkl",
  anilist: "AniList",
  mal: "MyAnimeList",
};

const SOURCES: { id: SourceId; logo: string; wide?: boolean; about: string }[] = [
  { id: "stremio", logo: stremioWordmark, wide: true, about: "firstRun.home.stremio" },
  { id: "trakt", logo: traktLogo, about: "firstRun.home.trakt" },
  { id: "simkl", logo: simklLogo, about: "firstRun.home.simkl" },
  { id: "anilist", logo: anilistLogo, about: "firstRun.home.anime" },
  { id: "mal", logo: malLogo, about: "firstRun.home.anime" },
];

/** Your Home: bring history from what you already use, and say which services you pay for. */
export function HomePanel({
  label,
  onNext,
  onBack,
}: {
  label: string;
  onNext: () => void;
  onBack: () => void;
}) {
  const t = useT();
  const { settings, toggleStreaming } = useSettings();
  const connected = useConnectedSources();
  const trakt = useTrakt();
  const simkl = useSimkl();
  const anilist = useAnilist();
  const mal = useMal();
  const { signOut } = useAuth();
  const [modal, setModal] = useState<Exclude<SourceId, "stremio"> | null>(null);
  const [sub, setSub] = useState<SubPage>(null);

  if (sub)
    return (
      <>
        <div className="max-w-[420px]">
          {sub === "stremio" && <StremioStep />}
          {sub === "layout" && <LayoutStep />}
          {sub === "tmdb" && <TmdbStep />}
        </div>
        <PanelActions label={t("Done")} onNext={() => setSub(null)} />
      </>
    );

  const disconnect = (id: SourceId) => {
    if (id === "stremio") signOut();
    if (id === "trakt") trakt.disconnect();
    if (id === "simkl") simkl.disconnect();
    if (id === "anilist") anilist.disconnect();
    if (id === "mal") mal.disconnect();
  };

  return (
    <>
      <PanelHead
        n={3}
        label={label}
        title={t("firstRun.home.title")}
        soft={t("firstRun.home.titleSoft")}
        lead={t("firstRun.home.lead")}
      />
      <div className="flex max-w-[400px] flex-col">
        {SOURCES.map((s) => {
          const on = connected.includes(s.id);
          return (
            <div
              key={s.id}
              className="flex items-center gap-3.5 border-b border-edge-soft py-3 first:pt-0 last:border-b-0"
            >
              <div className="grid h-[34px] w-[74px] shrink-0 place-items-start">
                <img
                  src={s.logo}
                  alt=""
                  className={s.wide ? "h-[22px] w-auto" : "h-[30px] w-[30px] rounded-[7px]"}
                />
              </div>
              <div className="min-w-0 flex-1">
                <b className="block text-[14px] font-medium text-ink">{SOURCE_NAME[s.id]}</b>
                <span className="block truncate text-[12.5px] text-ink-subtle">{t(s.about)}</span>
              </div>
              <button
                type="button"
                data-first-run-source={s.id}
                aria-label={t(on ? "firstRun.home.disconnect" : "firstRun.home.connect", {
                  name: SOURCE_NAME[s.id],
                })}
                onClick={() =>
                  on ? disconnect(s.id) : s.id === "stremio" ? setSub("stremio") : setModal(s.id)
                }
                className={`inline-flex h-10 min-w-[96px] items-center justify-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors ${FOCUS_RING} ${
                  on
                    ? "bg-success/15 text-success"
                    : "text-ink shadow-[inset_0_0_0_1px_var(--color-edge)] hover:bg-white/5"
                }`}
              >
                {on && <Check size={14} strokeWidth={2.6} />}
                {t(on ? "firstRun.home.connected" : "firstRun.home.connectShort")}
              </button>
            </div>
          );
        })}
      </div>
      <div className="max-w-[400px]">
        <span className="mb-2.5 block text-[12px] font-medium uppercase tracking-[0.1em] text-ink-subtle">
          {t("firstRun.home.services")}
        </span>
        <div className="grid grid-cols-5 gap-1.5" data-tv-nav-zone="">
          {(Object.keys(SERVICES) as StreamingService[]).map((svc) => {
            const on = settings.streaming[svc];
            return (
              <button
                key={svc}
                type="button"
                aria-pressed={on}
                aria-label={SERVICES[svc].name}
                title={SERVICES[svc].name}
                onClick={() => toggleStreaming(svc)}
                className={`flex h-11 items-center justify-center overflow-hidden rounded-[10px] px-1.5 transition-[opacity,box-shadow] ${FOCUS_RING} ${
                  on
                    ? "bg-raised opacity-100 shadow-[inset_0_0_0_1.5px_var(--color-ink)]"
                    : "bg-white/[0.03] opacity-50 hover:opacity-90"
                }`}
              >
                <ServiceLogo service={svc} height={14} />
              </button>
            );
          })}
        </div>
        {!settings.tmdbKey && (
          <div className="mt-2.5">
            <Fine>{t("firstRun.home.servicesNeedTmdb")}</Fine>
          </div>
        )}
      </div>
      <div className="flex max-w-[400px] flex-col">
        <MoreRow onClick={() => setSub("tmdb")} done={!!settings.tmdbKey}>
          {t("firstRun.home.tmdb")}
        </MoreRow>
        <MoreRow onClick={() => setSub("layout")}>{t("firstRun.home.layout")}</MoreRow>
      </div>
      <PanelActions onNext={onNext} onBack={onBack} />
      {modal === "trakt" && <TraktDeviceModal onClose={() => setModal(null)} />}
      {modal === "simkl" && <SimklDeviceModal onClose={() => setModal(null)} />}
      {modal === "anilist" && <AnilistConnectModal onClose={() => setModal(null)} />}
      {modal === "mal" && <MalConnectModal onClose={() => setModal(null)} />}
    </>
  );
}

function MoreRow({
  onClick,
  done,
  children,
}: {
  onClick: () => void;
  done?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-11 items-center gap-2 rounded-[10px] px-1 text-start text-[13.5px] text-ink-muted transition-colors hover:text-ink ${FOCUS_RING}`}
    >
      <span className="flex-1">{children}</span>
      {done && <Check size={14} className="text-success" />}
      <ChevronRight size={15} className="dir-icon text-ink-subtle" />
    </button>
  );
}
