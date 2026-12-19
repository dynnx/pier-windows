/** Texts that say something else on Windows, spread after the ones they replace. */
export function windowsTexts(texts: Record<string, string>): Record<string, string> {
  return typeof window !== "undefined" &&
    "__TAURI_INTERNALS__" in window &&
    navigator.userAgent.includes("Windows")
    ? texts
    : {};
}
