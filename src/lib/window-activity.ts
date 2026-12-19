import { listen } from "@tauri-apps/api/event";

/** Calls back whenever the app's window gains or loses focus, with whether it is minimized or hidden. */
export function onWindowActivity(callback: (minimized: boolean) => void): () => void {
  let stopped = false;
  let unlisten: (() => void) | undefined;
  void listen<{ focused: boolean; minimized: boolean }>("harbor://window-activity", (event) => {
    if (!stopped) callback(event.payload.minimized);
  })
    .then((stop) => {
      if (stopped) stop();
      else unlisten = stop;
    })
    .catch(() => {});
  return () => {
    stopped = true;
    unlisten?.();
  };
}
