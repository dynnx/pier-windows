import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState, type RefObject } from "react";
import type { PlayerBridge } from "@/lib/player/bridge";
import { isMacDesktop, isWindowsDesktop } from "@/lib/platform";
import { onWindowActivity } from "@/lib/window-activity";

/** One change at a time: a late "back to normal" must not undo the next video's rate. */
let turn: Promise<void> = Promise.resolve();

function inTurn(step: () => Promise<unknown>): void {
  turn = turn.then(step).then(
    () => {},
    () => {},
  );
}

/**
 * In full screen, runs the display at a rate the video's own divides evenly (src-tauri's
 * display_rate.rs), and gives it back its usual one afterwards.
 */
export function useMatchDisplayRate(params: {
  bridgeRef: RefObject<PlayerBridge | null>;
  enabled: boolean;
  source: string;
  ready: boolean;
}): void {
  const { bridgeRef, enabled, source, ready } = params;
  const wanted = enabled && ready && (isMacDesktop() || isWindowsDesktop());
  const away = useWindowAway(wanted && isWindowsDesktop());
  const on = wanted && !away;
  useEffect(() => {
    if (!on) return;
    let left = false;
    inTurn(async () => {
      const read = (name: string) => bridgeRef.current?.readProp?.(name).catch(() => null);
      if (left) return;
      const fps = Number((await read("container-fps")) || (await read("estimated-vf-fps")));
      if (left || !(fps > 10 && fps < 130)) return;
      await invoke("display_match_rate", { fps });
    });
    return () => {
      left = true;
      inTurn(() => invoke("display_restore_rate"));
    };
  }, [bridgeRef, on, source]);
}

/** A full screen window on Windows can be minimized or put in the tray; the desktop then gets its own rate. */
function useWindowAway(watch: boolean): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (!watch) return;
    const stop = onWindowActivity(setAway);
    return () => {
      stop();
      setAway(false);
    };
  }, [watch]);
  return away;
}
