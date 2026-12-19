import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Pause, Play, SkipBack, SkipForward } from "@/components/icons/music-icons";
import { useT } from "@/lib/i18n";
import type { AppleApp } from "@/lib/music/apple-music";
import { isWindowsDesktop } from "@/lib/platform";
import { SECONDARY_BUTTON } from "./music-connections/buttons";

const EVERY = 1000;
const ICON_BUTTON =
  "grid size-10 place-items-center rounded-full text-ink transition-colors duration-200 ease-out hover:bg-elevated disabled:opacity-35 disabled:hover:bg-transparent";

function timeLabel(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

/** What the Apple Music app for Windows is playing. Windows lets others watch and steer that, and nothing more. */
export function MusicAppleApp({ active }: { active: boolean }) {
  const t = useT();
  const [app, setApp] = useState<AppleApp | null>(null);
  const [failed, setFailed] = useState(false);
  const [held, setHeld] = useState<{ seek?: number; volume?: number }>({});
  const cover = useRef<{ key: string; artwork: string | null }>({ key: "", artwork: null });
  const refresh = useRef(() => {});

  useEffect(() => {
    if (!active || !isWindowsDesktop()) return;
    let over = false;
    let busy = false;
    const read = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const next = await invoke<AppleApp>("music_apple_app_state", { have: cover.current.key });
        if (over) return;
        if (next.now && next.now.key !== cover.current.key) {
          // The cover can arrive a moment after the title, so an empty one is asked for again.
          cover.current = {
            key: next.now.artwork ? next.now.key : "",
            artwork: next.now.artwork,
          };
        }
        setApp(next);
      } catch {
        if (!over) setApp(null);
      } finally {
        busy = false;
      }
    };
    refresh.current = () => void read();
    void read();
    const timer = window.setInterval(() => void read(), EVERY);
    return () => {
      over = true;
      window.clearInterval(timer);
    };
  }, [active]);

  if (!app?.installed) return null;
  const { now } = app;

  const release = () => {
    if (held.seek !== undefined) send("seek", held.seek);
    if (held.volume !== undefined) send("volume", held.volume);
  };

  const send = (action: string, value?: number) => {
    setFailed(false);
    void invoke("music_apple_app_control", { action, value })
      .catch(() => setFailed(true))
      .finally(() => {
        setHeld({});
        // Windows needs a moment before it reports the change.
        window.setTimeout(() => refresh.current(), 250);
      });
  };

  return (
    <section
      aria-label={t("music.appleMusic.app.title")}
      className="flex flex-col gap-4 border-t border-edge-soft pt-6"
    >
      <h3 className="text-[15px] font-medium text-ink">{t("music.appleMusic.app.title")}</h3>
      {now ? (
        <div className="flex flex-wrap items-center gap-5">
          {cover.current.artwork && (
            <img
              src={cover.current.artwork}
              alt=""
              className="size-24 shrink-0 rounded-md object-cover"
            />
          )}
          <div className="flex min-w-[240px] max-w-[520px] flex-1 flex-col gap-1">
            <strong className="truncate text-[15px] font-medium text-ink">{now.title}</strong>
            <span className="truncate text-[13px] text-ink-muted">
              {[now.artist, now.album].filter(Boolean).join(" · ")}
            </span>
            {now.duration > 0 && (
              <label className="mt-2 flex items-center gap-3 text-[12px] tabular-nums text-ink-muted">
                {timeLabel(held.seek ?? now.position)}
                <input
                  type="range"
                  min={0}
                  max={Math.floor(now.duration)}
                  step={1}
                  value={Math.floor(held.seek ?? now.position)}
                  disabled={!now.canSeek}
                  aria-label={t("music.position")}
                  className="harbor-slider min-w-0 flex-1"
                  onChange={(event) => setHeld({ seek: Number(event.currentTarget.value) })}
                  onPointerUp={release}
                  onKeyUp={release}
                />
                {timeLabel(now.duration)}
              </label>
            )}
            <div className="mt-1 flex items-center gap-2">
              <button
                type="button"
                className={ICON_BUTTON}
                disabled={!now.canPrevious}
                aria-label={t("music.previous")}
                onClick={() => send("previous")}
              >
                <SkipBack size={20} />
              </button>
              <button
                type="button"
                className={ICON_BUTTON}
                disabled={!now.canToggle}
                aria-label={t(now.playing ? "music.pause" : "music.play")}
                onClick={() => send(now.playing ? "pause" : "play")}
              >
                {now.playing ? <Pause size={24} /> : <Play size={24} />}
              </button>
              <button
                type="button"
                className={ICON_BUTTON}
                disabled={!now.canNext}
                aria-label={t("music.next")}
                onClick={() => send("next")}
              >
                <SkipForward size={20} />
              </button>
              {now.volume !== null && (
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={held.volume ?? now.volume}
                  aria-label={t("music.volume")}
                  className="harbor-slider ms-3 w-28"
                  onChange={(event) => setHeld({ volume: Number(event.currentTarget.value) })}
                  onPointerUp={release}
                  onKeyUp={release}
                />
              )}
            </div>
          </div>
        </div>
      ) : (
        <p className="text-[13px] leading-5 text-ink-muted">{t("music.appleMusic.app.nothing")}</p>
      )}
      {failed && (
        <p role="alert" className="text-[13px] leading-5 text-danger">
          {t("music.appleMusic.app.failed")}
        </p>
      )}
      <button
        type="button"
        className={`${SECONDARY_BUTTON} self-start`}
        onClick={() => send("open")}
      >
        {t("music.appleMusic.app.open")}
      </button>
    </section>
  );
}
