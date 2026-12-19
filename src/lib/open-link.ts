import { invoke } from "@tauri-apps/api/core";
import { openUrl as openWithSystem } from "@tauri-apps/plugin-opener";
import { isWindowsDesktop } from "@/lib/platform";

/**
 * Opens a link outside Pier. On Windows a web page goes through Pier's own check, because Windows
 * reports no error when the browser it has chosen is no longer installed (web_link.rs). If there is
 * no browser at all, the page opens in a window of Pier.
 */
export async function openUrl(url: string): Promise<void> {
  if (!isWindowsDesktop() || !/^https?:/i.test(url)) return openWithSystem(url);
  try {
    await invoke("open_web_link", { url });
  } catch {
    await invoke("browser_open", { url });
  }
}
