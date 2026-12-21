import { ExternalLink, Loader2, Play } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { signInWords, useCloudState, useGitHubSignIn } from "@/lib/cloud/use-github-account";
import { clock, FILMS, lineTokens, type FilmLanguage } from "@/lib/first-run/films";
import { useT } from "@/lib/i18n";
import { openUrl } from "@/lib/window";
import { SUBLING_BLUE } from "./film-player";
import { FOCUS_RING, Fine, PanelActions, PanelHead, StageCap } from "./panel-parts";
import { Still } from "./still";

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden className="h-5 w-5">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

/** Everywhere: the real Pier account sign-in (GitHub), which keeps your place on every screen. */
export function SyncPanel({
  learning,
  label,
  onNext,
  onBack,
}: {
  learning: boolean;
  label: string;
  onNext: () => void;
  onBack: () => void;
}) {
  const t = useT();
  const cloud = useCloudState();
  const { step, start, cancel } = useGitHubSignIn();
  const user = cloud.user;
  const head = (lead: string) => (
    <PanelHead
      n={2}
      label={label}
      title={t("firstRun.sync.title")}
      soft={t("firstRun.sync.titleSoft")}
      lead={lead}
    />
  );

  if (user)
    return (
      <>
        {head(t("firstRun.sync.signedInLead"))}
        <div className="flex max-w-[380px] items-center gap-3">
          {user.picture ? (
            <img src={user.picture} alt="" className="h-10 w-10 rounded-full" />
          ) : (
            <div className="grid h-10 w-10 place-items-center rounded-full bg-raised font-semibold text-ink">
              {user.login.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <b className="block text-[15px] font-medium text-ink">{user.login}</b>
            <small className="flex items-center gap-1.5 text-[12.5px] text-ink-muted">
              <i className="h-1.5 w-1.5 rounded-full bg-success" />
              {t("firstRun.sync.signedInWith")}
            </small>
          </div>
        </div>
        <PanelActions onNext={onNext} onBack={onBack} />
      </>
    );

  const busy = step.kind === "starting" || step.kind === "code";
  return (
    <>
      {head(t(learning ? "firstRun.sync.leadLearning" : "firstRun.sync.lead"))}
      <button
        type="button"
        data-first-run-github=""
        onClick={() => (busy ? cancel() : void start())}
        className={`flex h-[52px] w-full max-w-[380px] items-center justify-center gap-2.5 rounded-full text-[15px] font-medium transition-transform ${FOCUS_RING} ${
          busy ? "bg-raised text-ink-muted" : "bg-ink text-canvas hover:scale-[1.02]"
        }`}
      >
        {busy ? (
          <>
            <Loader2 size={16} className="animate-spin" />
            {t("firstRun.sync.waiting")}
          </>
        ) : (
          <>
            {t("firstRun.sync.signIn")}
            <span className="inline-flex items-center gap-1.5 text-[16px] font-bold">
              <GitHubMark />
              GitHub
            </span>
          </>
        )}
      </button>
      {step.kind === "code" && (
        <div className="flex max-w-[380px] flex-col gap-2 rounded-[14px] bg-white/[0.03] p-4 shadow-[inset_0_0_0_1px_var(--color-edge-soft)]">
          <span className="text-[12.5px] text-ink-muted">{t("firstRun.sync.enterCode")}</span>
          <b className="select-all font-mono text-[24px] tracking-[0.18em] text-ink">{step.code}</b>
          <button
            type="button"
            onClick={() => void openUrl(step.page)}
            className={`inline-flex h-10 items-center gap-2 self-start rounded-full border border-edge px-3.5 text-[13px] font-medium text-ink hover:bg-white/5 ${FOCUS_RING}`}
          >
            <ExternalLink size={14} />
            {t("firstRun.sync.openGitHub")}
          </button>
        </div>
      )}
      {step.kind === "failed" && step.why !== "stopped" && <Fine>{t(signInWords[step.why])}</Fine>}
      <Fine>{t("firstRun.sync.orSkip")}</Fine>
      <PanelActions label={t("Skip for now")} onNext={onNext} onBack={onBack} />
    </>
  );
}

/** The picked film on every screen you own; signed in, it moves between them in step. */
export function SyncStage({ film, learning }: { film: FilmLanguage; learning: boolean }) {
  const t = useT();
  const signed = !!useCloudState().user;
  const movie = FILMS[film];
  const total = movie.minutes * 60;
  const [p, setP] = useState(0.43);
  const [onTv, setOnTv] = useState(false);
  const [reveal, setReveal] = useState(false);
  useEffect(() => {
    const id = window.setInterval(() => setP((v) => Math.min(0.98, v + 0.0003)), 1000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    if (!signed) return setOnTv(false);
    setOnTv(true);
    const id = window.setInterval(() => {
      setOnTv((v) => !v);
      setReveal((v) => !v);
    }, 3600);
    return () => window.clearInterval(id);
  }, [signed]);

  const words = [0, 1, 2].flatMap((i) => lineTokens(film, i)).filter((tk) => tk.gloss);
  const card = words[4] ?? words[0];
  const at = clock(p * total);

  const screen = (active: boolean, here: boolean, extra?: ReactNode) => (
    <>
      <Still film={movie} className="absolute inset-0" />
      <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(0,0,0,0.6),transparent_45%)]" />
      {(active || signed) && (
        <span className="absolute bottom-[13%] start-[5%] z-[1] inline-flex items-center gap-1 rounded-full bg-black/55 px-[0.6em] py-[0.35em] text-[clamp(8px,1.15cqi,12px)] font-semibold leading-none text-white">
          {active ? (
            <>
              <Play size="1.1em" fill="currentColor" strokeWidth={0} />
              {t("firstRun.sync.playing")}
            </>
          ) : (
            t("firstRun.sync.pausedAt", { time: at })
          )}
        </span>
      )}
      <div className="absolute inset-x-[5%] bottom-[7%] z-[1] h-0.5 rounded-sm bg-white/25">
        <i
          className="block h-full rounded-sm bg-ink transition-[width] duration-1000 ease-linear"
          style={{ width: `${p * 100}%` }}
        />
      </div>
      {!here && <Lock show={!signed} />}
      {extra}
    </>
  );

  return (
    <div className="absolute inset-0">
      <div className="absolute inset-0 bg-[radial-gradient(60%_55%_at_55%_45%,#1d2230_0%,var(--color-surface)_70%)]" />
      <StageCap live={signed}>
        {signed
          ? t(onTv ? "firstRun.sync.capTv" : "firstRun.sync.capHere", { time: at })
          : t("firstRun.sync.capAlone")}
      </StageCap>
      <div
        className="absolute left-1/2 top-[52%] aspect-[16/9.2] w-[min(92%,calc((100%-80px)*1.75))] -translate-x-1/2 -translate-y-1/2"
        style={{ containerType: "inline-size" }}
      >
        <Device
          className="left-[26%] top-0 w-[66%] aspect-video"
          dim={!signed}
          label={t("firstRun.sync.tv")}
          active={onTv}
        >
          <div className="absolute inset-0 rounded-[0.8cqi] bg-[#050505] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.8)]" />
          <div className="absolute inset-[0.6cqi] overflow-hidden rounded-[0.3cqi]">
            {screen(onTv, false)}
          </div>
          <div className="absolute left-[42%] right-[42%] top-full h-[2.2cqi] bg-[linear-gradient(#1a1b1f,#0c0d0f)] [clip-path:polygon(30%_0,70%_0,100%_100%,0_100%)]" />
        </Device>
        <Device
          className="left-[2%] top-[44%] w-[44%] aspect-[16/10]"
          label={t("firstRun.sync.here")}
          active={!onTv}
        >
          <div className="absolute inset-0 rounded-[1.1cqi_1.1cqi_0.3cqi_0.3cqi] bg-[#0a0a0b] shadow-[0_0_0_0.18cqi_#2a2c31,0_30px_60px_-16px_rgba(0,0,0,0.85)]" />
          <div className="absolute inset-[0.9cqi] overflow-hidden rounded-[0.3cqi]">
            {screen(!onTv, true)}
          </div>
          <div className="absolute -left-[7%] -right-[7%] top-full h-[1.5cqi] rounded-b-[1.2cqi] bg-[linear-gradient(#3a3d44,#1b1c20)]" />
        </Device>
        <Device
          className="left-[78%] top-[40%] w-[15.5%] aspect-[9/19]"
          dim={!signed}
          label={t("firstRun.sync.phone")}
          active={false}
        >
          <div className="absolute inset-0 rounded-[2.6cqi] bg-[#0a0a0b] shadow-[0_0_0_0.18cqi_#2a2c31,0_30px_60px_-16px_rgba(0,0,0,0.85)]" />
          <div
            className={`fr-sys absolute inset-[0.55cqi] flex flex-col items-center justify-center gap-[1cqi] overflow-hidden rounded-[2.1cqi] px-[1.4cqi] py-[2cqi] text-center ${learning ? "bg-[#1c1c1e]" : ""}`}
          >
            {learning && card ? (
              <>
                <small className="text-[clamp(7px,1cqi,11px)] font-semibold uppercase tracking-[0.05em] text-[#8e8e93]">
                  {t("firstRun.sync.cardsDue")}
                </small>
                <div lang={film} className="text-[clamp(12px,2.4cqi,24px)] font-bold text-white">
                  {card.plain}
                </div>
                <div
                  className={`text-[clamp(8px,1.15cqi,12px)] text-[#aeaeb2] transition-[filter] duration-500 ${reveal ? "" : "blur-[4px]"}`}
                >
                  {card.gloss}
                </div>
                <div
                  className="mt-[1cqi] rounded-full px-[1em] py-[0.5em] text-[clamp(7px,1cqi,11px)] font-semibold text-white"
                  style={{ background: SUBLING_BLUE }}
                >
                  {t("firstRun.sync.showAnswer")}
                </div>
              </>
            ) : (
              <Still film={movie} className="absolute inset-0" />
            )}
            <Lock show={!signed} />
          </div>
        </Device>
      </div>
    </div>
  );
}

function Device({
  className,
  label,
  active,
  dim,
  children,
}: {
  className: string;
  label: string;
  active: boolean;
  dim?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`absolute transition-[filter] duration-500 ${className} ${dim ? "brightness-[0.4] grayscale" : ""}`}
    >
      {children}
      <div
        className={`absolute inset-x-0 top-full mt-[3.4cqi] whitespace-nowrap text-center text-[clamp(10px,1.3cqi,13px)] ${active ? "text-ink" : "text-ink-subtle"}`}
      >
        {label}
      </div>
    </div>
  );
}

function Lock({ show }: { show: boolean }) {
  const t = useT();
  return (
    <div
      className={`absolute inset-0 z-[2] grid place-items-center transition-opacity duration-500 ${show ? "opacity-100" : "opacity-0"}`}
    >
      <span className="rounded-full bg-canvas/85 px-[1em] py-[0.6em] text-[clamp(8px,1.2cqi,12px)] font-semibold leading-none text-ink-muted shadow-[0_0_0_1px_var(--color-edge)]">
        {t("firstRun.sync.notSignedIn")}
      </span>
    </div>
  );
}
