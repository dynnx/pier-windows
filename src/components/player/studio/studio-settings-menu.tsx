import { useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowLeftRight,
  BookOpen,
  Camera,
  Captions,
  Clock,
  Cpu,
  FastForward,
  Gauge,
  LayoutTemplate,
  Moon,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Video,
} from "lucide-react";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { PLAYBACK_RATE_MAX, PLAYBACK_RATE_MIN } from "@/lib/seek-step";
import { harborServer } from "@/lib/server/info";
import { isWindowsDesktop } from "@/lib/platform";
import { isRtxHdrBlocked, isRtxVsrBlocked } from "@/lib/player/rtx-video-policy";
import { isSvpActiveForMedia } from "@/lib/player/svp-policy";
import { togglePictureBar } from "@/lib/player/picture-bar";
import { ANIME4K_MODES } from "@/lib/player/anime4k-modes";
import { CROP_PRESETS } from "@/views/player/hooks/use-video-fill";
import {
  SLEEP_CHOICES,
  SLEEP_PRESETS,
  type SleepMode,
} from "@/views/player/hooks/use-sleep-timer";
import {
  useStreamStats,
  fmtRate,
  fmtSize,
  downloadedPct,
} from "@/views/player/stream-stats-store";
import type { ControlContext } from "../transport/control-renderer";
import { Tooltip } from "../transport/tooltip";
import { fmtTime } from "../transport/transport-utils";
import {
  BarButton,
  InfoRow,
  MenuPanel,
  MenuRow,
  PageHeader,
  Stepper,
  useStudioMenu,
} from "./menu-parts";
import type { PreferencesTab } from "./studio-preferences";

type Page =
  | "root"
  | "speed"
  | "subDelay"
  | "video"
  | "skip"
  | "sleep"
  | "engine"
  | "shaders"
  | "chapters"
  | "stats"
  | "controls";

type SkipKey =
  "autoSkipIntro" | "autoSkipRecap" | "autoSkipOutro" | "autoSkipAd";

const SPEED_LIST = [0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2];

function rateLabel(r: number): string {
  return Math.abs(r - 1) < 0.005 ? "1×" : `${Number(r.toFixed(2))}×`;
}

function delayLabel(s: number): string {
  return `${s > 0 ? "+" : ""}${s.toFixed(1)} s`;
}

function remaining(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The gear button and its drill-in settings menu, in the reference's layout. */
export function StudioSettingsMenu({
  ctx,
  quality,
  resolution,
  releaseName,
  onOpenChange,
  onOpenPreferences,
}: {
  ctx: ControlContext;
  quality?: string | null;
  resolution?: string | null;
  releaseName?: string | null;
  onOpenChange: (open: boolean) => void;
  onOpenPreferences: (tab: PreferencesTab) => void;
}) {
  const t = useT();
  const { settings, update } = useSettings();
  const stats = useStreamStats();
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const menu = useStudioMenu([btnRef, panelRef], onOpenChange);
  const [page, setPage] = useState<Page>("root");
  const { snap } = ctx;
  const mpv = ctx.engine === "mpv";
  // The browser plays the video itself there, with nowhere to put a shader.
  const onServer = harborServer() !== null;
  const shadersWork = mpv && !!ctx.onAnime4kMode;
  // NVIDIA's own picture features, which mpv reaches only on Windows.
  const rtx = mpv && isWindowsDesktop();
  const svp = rtx && isSvpActiveForMedia(settings, ctx.meta);
  const rtxVsrBlocked = isRtxVsrBlocked(svp);
  const rtxHdrBlocked = isRtxHdrBlocked(settings.playerHdrToSdr, svp);

  const toggle = () => {
    if (!menu.open) setPage("root");
    menu.toggle();
  };
  const run = (fn: () => void) => () => {
    menu.close();
    fn();
  };

  const speeds = useMemo(() => {
    const set = new Set<number>([
      ...SPEED_LIST,
      ...settings.customPlaybackSpeeds,
    ]);
    return [...set].sort((a, b) => a - b);
  }, [settings.customPlaybackSpeeds]);

  const sleepRows = useMemo(() => {
    const rows: Array<{ id: string; label: string; mode: SleepMode }> = [];
    const minutes = new Set<number>();
    for (const p of SLEEP_PRESETS)
      if (p.mode.kind === "minutes" && SLEEP_CHOICES.includes(p.id))
        minutes.add(p.mode.total);
    for (const m of settings.customSleepMinutes) minutes.add(m);
    for (const m of [...minutes].sort((a, b) => a - b))
      rows.push({
        id: `m${m}`,
        label:
          m >= 60 && m % 60 === 0
            ? t("{n} hr", { n: m / 60 })
            : t("{n} min", { n: m }),
        mode: { kind: "minutes", total: m, firesAt: 0 },
      });
    for (const p of SLEEP_PRESETS)
      if (SLEEP_CHOICES.includes(p.id) && p.mode.kind !== "minutes")
        rows.push({ id: p.id, label: t(p.label), mode: p.mode });
    return rows;
  }, [settings.customSleepMinutes, t]);

  const sleepValue = (() => {
    const s = ctx.sleep;
    if (!s || s.mode.kind === "off") return t("Off");
    if (s.mode.kind === "minutes" && s.remainingMs != null)
      return remaining(s.remainingMs);
    if (s.mode.kind === "end_episode") return t("End ep");
    if (s.mode.kind === "end_next_episode")
      return t("+{n} ep", { n: s.mode.remaining });
    return t("On");
  })();

  const shaderChoices = [
    { id: "auto", label: t("Auto") },
    { id: "off", label: t("Off") },
    ...ANIME4K_MODES.map((m) => ({ id: m.id as string, label: t(m.label) })),
  ];
  const shaderValue = shaderChoices.find(
    (c) => c.id === (ctx.anime4kMode ?? "auto"),
  )?.label;
  const engineName = mpv ? "libmpv" : "HTML5";
  const skipKeys: Array<{ key: SkipKey; label: string }> = [
    { key: "autoSkipIntro", label: t("Intros") },
    { key: "autoSkipRecap", label: t("Recaps") },
    { key: "autoSkipOutro", label: t("Credits") },
    ...(settings.adSkipEnabled
      ? [{ key: "autoSkipAd" as SkipKey, label: t("Injected ads") }]
      : []),
  ];
  const skipCount = skipKeys.filter((k) => settings[k.key]).length;
  const layoutChoice = settings.playerChromeTheme;

  const back = () => setPage("root");

  const content = (() => {
    switch (page) {
      case "speed": {
        const fill =
          ((snap.rate - PLAYBACK_RATE_MIN) /
            (Math.min(PLAYBACK_RATE_MAX, 3) - PLAYBACK_RATE_MIN)) *
          100;
        return (
          <>
            <PageHeader title={t("Speed")} onBack={back} />
            <div className="pb-1 pt-1.5 text-center text-[15px] font-semibold tabular-nums">
              {rateLabel(snap.rate)}
            </div>
            <div className="px-3 pb-2 pt-1">
              <input
                type="range"
                aria-label={t("Speed")}
                className="studio-range w-full"
                min={PLAYBACK_RATE_MIN}
                max={Math.min(PLAYBACK_RATE_MAX, 3)}
                step={0.05}
                value={snap.rate}
                style={{
                  ["--fill" as string]: `${Math.max(0, Math.min(100, fill))}%`,
                }}
                onChange={(e) => ctx.onRate(Number(e.currentTarget.value))}
              />
            </div>
            <div className="flex flex-col overflow-y-auto">
              {speeds.map((s) => (
                <MenuRow
                  key={s}
                  label={rateLabel(s)}
                  checked={Math.abs(snap.rate - s) < 0.005}
                  onSelect={() => ctx.onRate(s)}
                />
              ))}
            </div>
          </>
        );
      }
      case "subDelay":
        return (
          <>
            <PageHeader title={t("Subtitle delay")} onBack={back} />
            <Stepper
              value={delayLabel(snap.subDelaySec)}
              minusLabel={t("Earlier")}
              plusLabel={t("Later")}
              onMinus={() =>
                ctx.onSubDelay(Math.round((snap.subDelaySec - 0.1) * 10) / 10)
              }
              onPlus={() =>
                ctx.onSubDelay(Math.round((snap.subDelaySec + 0.1) * 10) / 10)
              }
            />
            <MenuRow
              label={t("Reset")}
              disabled={snap.subDelaySec === 0}
              onSelect={() => ctx.onSubDelay(0)}
            />
            {ctx.onEnterSync && (
              <MenuRow
                icon={<ArrowLeftRight />}
                label={t("Sync subtitles by hand")}
                onSelect={run(ctx.onEnterSync)}
              />
            )}
          </>
        );
      case "video":
        return (
          <>
            <PageHeader title={t("Video")} onBack={back} />
            {ctx.onCropMode &&
              CROP_PRESETS.map((c) => (
                <MenuRow
                  key={c.id}
                  label={t(c.label)}
                  checked={(ctx.cropMode ?? "fit") === c.id}
                  onSelect={() => ctx.onCropMode?.(c.id)}
                />
              ))}
            <div className="mx-1 my-1 h-px bg-white/[0.08]" />
            <MenuRow
              icon={<SlidersHorizontal />}
              label={t("Picture adjustments")}
              onSelect={run(togglePictureBar)}
            />
            {rtx && (
              <>
                <MenuRow
                  label={t("RTX Video Super Resolution")}
                  checked={settings.playerRtxVsr && !rtxVsrBlocked}
                  disabled={rtxVsrBlocked}
                  onSelect={() => update({ playerRtxVsr: !settings.playerRtxVsr })}
                />
                <MenuRow
                  label={t("RTX Video HDR")}
                  checked={settings.playerRtxHdr && !rtxHdrBlocked}
                  disabled={rtxHdrBlocked}
                  onSelect={() => update({ playerRtxHdr: !settings.playerRtxHdr })}
                />
              </>
            )}
          </>
        );
      case "skip":
        return (
          <>
            <PageHeader title={t("Skip automatically")} onBack={back} />
            {skipKeys.map((k) => (
              <MenuRow
                key={k.key}
                label={k.label}
                checked={settings[k.key]}
                onSelect={() => {
                  const patch: Partial<Record<SkipKey, boolean>> = {};
                  patch[k.key] = !settings[k.key];
                  update(patch);
                }}
              />
            ))}
          </>
        );
      case "sleep":
        return (
          <>
            <PageHeader title={t("Sleep timer")} onBack={back} />
            <div className="flex max-h-[300px] flex-col overflow-y-auto">
              <MenuRow
                label={t("Off")}
                checked={!ctx.sleep || ctx.sleep.mode.kind === "off"}
                onSelect={() => ctx.sleep?.cancel()}
              />
              {sleepRows.map((r) => {
                const m = ctx.sleep?.mode;
                const on =
                  !!m &&
                  ((m.kind === "minutes" &&
                    r.mode.kind === "minutes" &&
                    m.total === r.mode.total) ||
                    (m.kind === r.mode.kind && r.mode.kind !== "minutes"));
                return (
                  <MenuRow
                    key={r.id}
                    label={r.label}
                    checked={on}
                    onSelect={() => ctx.sleep?.set(r.mode)}
                  />
                );
              })}
            </div>
          </>
        );
      case "engine":
        return (
          <>
            <PageHeader title={t("Engine")} onBack={back} />
            <InfoRow label={t("In use")} value={engineName} />
            <div className="mx-1 my-1 h-px bg-white/[0.08]" />
            <div className="px-2.5 pb-1 text-[11.5px] text-[#a1a1a1]">
              {t("For the next video")}
            </div>
            {(
              [
                ["auto", t("Auto")],
                ["html5", "HTML5"],
                ["mpv", "libmpv"],
              ] as const
            ).map(([id, label]) => (
              <MenuRow
                key={id}
                label={label}
                checked={settings.playerEngine === id}
                onSelect={() => update({ playerEngine: id })}
              />
            ))}
          </>
        );
      case "shaders":
        return (
          <>
            <PageHeader title={t("Shaders")} onBack={back} />
            {shadersWork ? (
              shaderChoices.map((c) => (
                <MenuRow
                  key={c.id}
                  label={c.label}
                  checked={(ctx.anime4kMode ?? "auto") === c.id}
                  onSelect={() => ctx.onAnime4kMode?.(c.id)}
                />
              ))
            ) : (
              <p className="px-2.5 pb-2.5 pt-1 text-[15px] leading-snug text-[#f2f2f2]">
                {onServer
                  ? t(
                      "Shaders don't work on the server. Use them in the Pier app.",
                    )
                  : t(
                      "Shaders need the libmpv engine. Change it under Engine.",
                    )}
              </p>
            )}
          </>
        );
      case "chapters":
        return (
          <>
            <PageHeader title={t("Chapters")} onBack={back} />
            <div className="flex max-h-[320px] flex-col overflow-y-auto">
              {snap.chapters.map((c, i) => {
                const next = snap.chapters[i + 1]?.startSec ?? Infinity;
                const current =
                  snap.positionSec >= c.startSec && snap.positionSec < next;
                return (
                  <MenuRow
                    key={`${c.startSec}-${i}`}
                    label={c.title || t("Chapter {n}", { n: i + 1 })}
                    value={fmtTime(c.startSec)}
                    checked={current}
                    onSelect={run(() => ctx.onSeek(c.startSec))}
                  />
                );
              })}
            </div>
          </>
        );
      case "stats": {
        const w = snap.videoSourceWidth || snap.videoWidth;
        const h = snap.videoSourceHeight || snap.videoHeight;
        const ahead = Math.max(0, snap.bufferedSec - snap.positionSec);
        const pct = stats ? downloadedPct(stats) : null;
        return (
          <>
            <PageHeader title={t("Stats")} onBack={back} />
            <div className="flex flex-col overflow-y-auto py-1">
              <InfoRow
                label={t("Resolution")}
                value={w > 0 && h > 0 ? `${w}×${h}` : "—"}
              />
              <InfoRow
                label={t("Quality")}
                value={quality || resolution || "—"}
              />
              <InfoRow label={t("HDR")} value={snap.hdrGamma || "—"} />
              <InfoRow
                label={t("Buffer ahead")}
                value={`${ahead.toFixed(1)} s`}
              />
              <InfoRow label={t("Speed")} value={rateLabel(snap.rate)} />
              <InfoRow label={t("Engine")} value={engineName} />
              <InfoRow
                label={t("Delivery")}
                value={stats ? t("Torrent") : t("Direct")}
              />
              {releaseName && (
                <InfoRow label={t("Release")} value={releaseName} />
              )}
              {stats && (
                <>
                  <InfoRow
                    label={t("Peers")}
                    value={`${stats.unchoked} / ${stats.peers}`}
                  />
                  <InfoRow
                    label={t("Download")}
                    value={fmtRate(stats.downloadSpeed)}
                  />
                  <InfoRow
                    label={t("Downloaded")}
                    value={
                      pct != null
                        ? `${fmtSize(stats.downloaded)} · ${pct}%`
                        : fmtSize(stats.downloaded)
                    }
                  />
                </>
              )}
            </div>
            {ctx.extras?.stats && (
              <div className="p-1.5">
                <button
                  type="button"
                  onClick={run(() => ctx.extras?.stats?.toggle())}
                  className="h-8 w-full rounded-full bg-white/[0.1] text-[12.5px] font-medium text-[#f2f2f2] transition-colors hover:bg-white/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                >
                  {ctx.extras.stats.on
                    ? t("Hide detailed stats")
                    : t("Show detailed stats")}
                </button>
              </div>
            )}
          </>
        );
      }
      case "controls":
        return (
          <>
            <PageHeader title={t("Player controls")} onBack={back} />
            {(
              [
                ["auto", t("Studio")],
                ["default", t("Classic")],
                ["stremio", "Stremio"],
              ] as const
            ).map(([id, label]) => (
              <MenuRow
                key={id}
                label={label}
                checked={layoutChoice === id}
                onSelect={run(() => update({ playerChromeTheme: id }))}
              />
            ))}
            {ctx.extras?.onEditLayout && (
              <>
                <div className="mx-1 my-1 h-px bg-white/[0.08]" />
                <MenuRow
                  icon={<LayoutTemplate />}
                  label={t("Choose bar buttons")}
                  onSelect={run(() => ctx.extras?.onEditLayout?.())}
                />
              </>
            )}
          </>
        );
      default:
        return (
          <>
            {!ctx.isLiveChannel && (
              <MenuRow
                icon={<Gauge />}
                label={t("Speed")}
                value={rateLabel(snap.rate)}
                chevron
                onSelect={() => setPage("speed")}
              />
            )}
            <MenuRow
              icon={<Clock />}
              label={t("Subtitle delay")}
              value={`${snap.subDelaySec.toFixed(1)} s`}
              chevron
              onSelect={() => setPage("subDelay")}
            />
            <MenuRow
              icon={<Captions />}
              label={t("Subtitle style")}
              chevron
              onSelect={run(() => onOpenPreferences("subtitles"))}
            />
            {(mpv || onServer) && (
              <MenuRow
                icon={<Video />}
                label={t("Video")}
                chevron
                onSelect={() => setPage("video")}
              />
            )}
            {!ctx.isLiveChannel && (
              <MenuRow
                icon={<FastForward />}
                label={t("Skip automatically")}
                value={skipCount > 0 ? String(skipCount) : t("Off")}
                chevron
                onSelect={() => setPage("skip")}
              />
            )}
            {ctx.sleep && (
              <MenuRow
                icon={<Moon />}
                label={t("Sleep timer")}
                value={sleepValue}
                chevron
                onSelect={() => setPage("sleep")}
              />
            )}
            {!onServer && (
              <MenuRow
                icon={<Cpu />}
                label={t("Engine")}
                value={engineName}
                chevron
                onSelect={() => setPage("engine")}
              />
            )}
            {!ctx.isLiveChannel || shadersWork ? (
              <MenuRow
                icon={<Sparkles />}
                label={t("Shaders")}
                value={shadersWork ? shaderValue : t("Off")}
                chevron
                onSelect={() => setPage("shaders")}
              />
            ) : null}
            {snap.chapters.length > 0 && (
              <MenuRow
                icon={<BookOpen />}
                label={t("Chapters")}
                value={String(snap.chapters.length)}
                chevron
                onSelect={() => setPage("chapters")}
              />
            )}
            <MenuRow
              icon={<Camera />}
              label={t("Screenshot")}
              onSelect={run(ctx.onScreenshot)}
            />
            <MenuRow
              icon={<Activity />}
              label={t("Stats")}
              chevron
              onSelect={() => setPage("stats")}
            />
            {ctx.canPickAnother && (
              <MenuRow
                icon={<ArrowLeftRight />}
                label={t("Choose another source")}
                onSelect={run(ctx.onPickAnother)}
              />
            )}
            <MenuRow
              icon={<LayoutTemplate />}
              label={t("Player controls")}
              value={t("Studio")}
              chevron
              onSelect={() => setPage("controls")}
            />
            <MenuRow
              icon={<SlidersHorizontal />}
              label={t("Preferences")}
              onSelect={run(() => onOpenPreferences("keys"))}
            />
          </>
        );
    }
  })();

  return (
    <>
      <Tooltip label={t("Settings")} hidden={menu.open}>
        <BarButton
          buttonRef={btnRef}
          label={t("Settings")}
          onClick={toggle}
          active={menu.open}
          expanded={menu.open}
        >
          <Settings strokeWidth={1.9} />
        </BarButton>
      </Tooltip>
      {menu.mounted && (
        <MenuPanel panelRef={panelRef} open={menu.open} label={t("Settings")}>
          <div
            key={page}
            className="studio-player-page-in flex min-h-0 flex-col overflow-y-auto"
          >
            {content}
          </div>
        </MenuPanel>
      )}
    </>
  );
}
