import { useEffect, useRef, useState, type RefObject } from "react";
import type { ActionFeedback } from "@/components/player/action-indicator";
import { useT } from "@/lib/i18n";
import type { PlayerSnapshot } from "@/lib/player/bridge";
import { createTouchGestures, scrubSpan, type Touch as Finger } from "@/lib/player/touch-gestures";
import { isWindowsDesktop } from "@/lib/platform";
import { harborServer } from "@/lib/server/info";
import { createTrackpadGestures, listenPinch } from "@/lib/trackpad";
import { fmtTime } from "@/components/player/transport/transport-utils";
import type { HoldSpeed } from "./use-hold-speed";

/** The picture never gets darker than this, so it can always be seen to turn it up again. */
const DARKEST = 0.15;
let brightness = 1;
let volumeWorks: boolean | null = null;

/** The sound of a video can't be set from a page on an iPhone or iPad: it always stays at 1 there. */
function canSetVolume(): boolean {
  if (volumeWorks === null) {
    const video = document.createElement("video");
    video.volume = 0.5;
    volumeWorks = video.volume < 1;
  }
  return volumeWorks;
}

export type TouchSurface = {
  ref: (element: HTMLDivElement | null) => void;
  active: boolean;
  /** How much of the picture is covered with black, from 0. */
  dim: number;
};

type GestureParams = {
  enabled: boolean;
  isLive: boolean;
  snapRef: RefObject<PlayerSnapshot>;
  position: () => number;
  stepBack: number;
  stepForward: number;
  holdSpeed: HoldSpeed;
  fill: { mode: string; setMode: (id: string) => void };
  playPause: () => void;
  seekStep: (delta: number) => void;
  seekTo: (sec: number) => void;
  setVolume: (value: number) => void;
  toggleChrome: () => void;
  flash: (feedback: ActionFeedback) => void;
};

/** Moving through the video: shows where it would land, and goes there once the fingers are off. */
function createScrub(latest: RefObject<GestureParams & { t: ReturnType<typeof useT> }>) {
  let from = 0;
  let target = 0;
  return {
    possible: () => !latest.current.isLive && latest.current.snapRef.current.durationSec > 0,
    move: (part: number) => {
      const { position, snapRef, flash, t } = latest.current;
      const { durationSec } = snapRef.current;
      if (part === 0) from = target = position();
      target = Math.min(durationSec, Math.max(0, from + part * scrubSpan(durationSec)));
      const by = Math.round(target - from);
      flash({
        icon: by < 0 ? "rewind" : "forward",
        title: t("Position"),
        value: `${fmtTime(target)}  (${by < 0 ? "−" : "+"}${Math.abs(by)}s)`,
      });
    },
    end: (keep: boolean) => {
      if (keep) latest.current.seekTo(target);
    },
  };
}

function fillWindow(fill: GestureParams["fill"], wider: boolean) {
  const mode = wider ? "fill" : "fit";
  if (fill.mode !== mode) fill.setMode(mode);
}

/** A Mac has no touch screen. Windows laptops and whatever opens the browser version can have one. */
export function hasTouchGestures(): boolean {
  return harborServer() != null || isWindowsDesktop();
}

/**
 * Gestures on the video. Fingers on the screen listen to touches only and stop the mouse events the
 * browser would make up for them. Two fingers on a trackpad arrive as wheel events, and those of a
 * mouse are left alone.
 */
export function useTouchGestures(params: GestureParams): TouchSurface {
  const t = useT();
  const latest = useRef({ ...params, t });
  latest.current = { ...params, t };
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [dim, setDim] = useState(1 - brightness);
  const active = params.enabled && hasTouchGestures();
  const trackpad = params.enabled;

  useEffect(() => {
    if (!element || !active) return;
    let from = 0;
    const scrub = createScrub(latest);
    let skipped = 0;
    let skippedAt = 0;

    const skip = (delta: number) => {
      const { seekStep, flash, t } = latest.current;
      const now = performance.now();
      skipped = Math.sign(skipped) === Math.sign(delta) && now - skippedAt < 800 ? skipped + delta : delta;
      skippedAt = now;
      seekStep(delta);
      flash({
        icon: delta < 0 ? "rewind" : "forward",
        title: t("Seek"),
        value: `${delta < 0 ? "−" : "+"}${Math.abs(skipped)}s`,
      });
    };
    const gestures = createTouchGestures({
      size: () => ({ width: element.clientWidth, height: element.clientHeight }),
      canSeek: scrub.possible,
      onTap: () => latest.current.toggleChrome(),
      onDoubleTap: (side) => {
        const { stepBack, stepForward, playPause } = latest.current;
        if (side === "middle" || !scrub.possible()) playPause();
        else skip(side === "left" ? -stepBack : stepForward);
      },
      onScrub: scrub.move,
      onScrubEnd: scrub.end,
      onSlide: (side, part) => {
        const { snapRef, setVolume, flash, t } = latest.current;
        if (side === "right") {
          if (!canSetVolume()) return;
          if (part === 0) from = snapRef.current.muted ? 0 : Math.min(1, snapRef.current.volume);
          else setVolume(from + part);
          return;
        }
        if (part === 0) from = brightness;
        brightness = Math.min(1, Math.max(DARKEST, from + part));
        setDim(1 - brightness);
        flash({ icon: "brightness", title: t("Brightness"), value: `${Math.round(brightness * 100)}%` });
      },
      onPinch: (wider) => fillWindow(latest.current.fill, wider),
      onHold: () => {
        if (!latest.current.isLive) latest.current.holdSpeed.begin();
      },
      onHoldEnd: () => latest.current.holdSpeed.cancel(),
    });

    const each = (event: TouchEvent, run: (finger: Finger) => void) => {
      if (event.cancelable) event.preventDefault();
      const box = element.getBoundingClientRect();
      for (const touch of event.changedTouches)
        run({ id: touch.identifier, x: touch.clientX - box.left, y: touch.clientY - box.top });
    };
    const onStart = (event: TouchEvent) => each(event, gestures.start);
    const onMove = (event: TouchEvent) => each(event, gestures.move);
    const onEnd = (event: TouchEvent) => each(event, (finger) => gestures.end(finger, performance.now()));
    element.addEventListener("touchstart", onStart, { passive: false });
    element.addEventListener("touchmove", onMove, { passive: false });
    element.addEventListener("touchend", onEnd, { passive: false });
    element.addEventListener("touchcancel", gestures.cancel);
    return () => {
      element.removeEventListener("touchstart", onStart);
      element.removeEventListener("touchmove", onMove);
      element.removeEventListener("touchend", onEnd);
      element.removeEventListener("touchcancel", gestures.cancel);
      gestures.dispose();
    };
  }, [element, active]);

  useEffect(() => {
    if (!element || !trackpad) return;
    let from = 0;
    const scrub = createScrub(latest);
    const gestures = createTrackpadGestures({
      width: () => element.clientWidth,
      canSeek: scrub.possible,
      onScrub: scrub.move,
      onScrubEnd: scrub.end,
      onVolume: (part) => {
        const { snapRef, setVolume } = latest.current;
        if (part === 0) from = snapRef.current.muted ? 0 : snapRef.current.volume;
        // Louder than 100% is left to the mouse wheel and the slider.
        else if (part < 0 || from < 1) setVolume(Math.min(1, from) + part);
      },
      onPinch: (wider) => fillWindow(latest.current.fill, wider),
    });
    const onWheel = (event: WheelEvent) => {
      if (!gestures.wheel(event)) return;
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    let pinched = false;
    const stopPinch = listenPinch(element, {
      onStart: () => {
        pinched = false;
      },
      onScale: (scale) => {
        if (pinched || (scale < 1.12 && scale > 0.9)) return;
        pinched = true;
        fillWindow(latest.current.fill, scale > 1);
      },
      onEnd: () => {},
    });
    return () => {
      element.removeEventListener("wheel", onWheel);
      stopPinch();
      gestures.dispose();
    };
  }, [element, trackpad]);

  return { ref: setElement, active, dim };
}
