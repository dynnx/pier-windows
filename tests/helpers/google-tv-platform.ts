import { isAndroidTv } from "../../src/lib/platform.ts";

/**
 * Makes `@/lib/platform` answer as the Google TV app for the rest of this test file (each test file
 * runs in its own process). The answer is read once from a Tauri window on Android with a TV user
 * agent and kept by the platform module; the window and user agent are then put back as they were,
 * so nothing else in the test sees them.
 */
export function pinGoogleTv(): void {
  const g = globalThis as Record<string, unknown>;
  const hadWindow = "window" in g;
  const previousWindow = g.window;
  g.window = { __TAURI_INTERNALS__: {}, __TAURI_OS_PLUGIN_INTERNALS__: { platform: "android" } };
  Object.defineProperty(navigator, "userAgent", {
    value: "Mozilla/5.0 (Linux; Android 12; Google TV) AppleWebKit/537.36 (KHTML, like Gecko)",
    configurable: true,
  });
  try {
    if (!isAndroidTv()) throw new Error("the platform was already read as something else");
  } finally {
    delete (navigator as unknown as Record<string, unknown>).userAgent;
    if (hadWindow) g.window = previousWindow;
    else delete g.window;
  }
}
