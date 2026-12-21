import { platform as nativePlatform } from "@tauri-apps/plugin-os";
import { harborServer } from "@/lib/server/info";

function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function isWeb(): boolean {
  return typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window);
}

export type OsClass = "linux" | "macos" | "windows" | "android" | "web";

// Null (read as "web", and not cached) before there is a window or while the OS plugin has not been
// injected (a bare Tauri bridge, as in tests), so shared code can ask at any time without throwing
// or fixing an answer too early.
function detectOs(): OsClass | null {
  if (typeof window === "undefined") return null;
  if (!isTauri()) return "web";
  if (!(window as { __TAURI_OS_PLUGIN_INTERNALS__?: unknown }).__TAURI_OS_PLUGIN_INTERNALS__) return null;
  const platform = nativePlatform();
  if (platform === "linux") return "linux";
  if (platform === "macos") return "macos";
  if (platform === "windows") return "windows";
  if (platform === "android") return "android";
  return "web";
}

let cachedOs: OsClass | null = null;

export function osClass(): OsClass {
  if (cachedOs === null) cachedOs = detectOs();
  return cachedOs ?? "web";
}

export function applyOsDataset(): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.os = osClass();
}

export function isLinuxDesktop(): boolean {
  return osClass() === "linux";
}

export function isMacDesktop(): boolean {
  return osClass() === "macos";
}

export function isWindowsDesktop(): boolean {
  return osClass() === "windows";
}

const CTRL_OR_CMD = /(Ctrl|Strg)(?:\s*\/\s*|\s*[^\s\d]{1,8}?\s*)(?:Cmd|⌘)/g;

/**
 * Some texts name a Mac and a PC together ("Ctrl/Cmd + Z", "On macOS they become dots."). This
 * keeps only what is true on Windows, in any language, so no text needs a copy per system.
 */
export function textForPc(text: string): string {
  if (!isWindowsDesktop()) return text;
  return keepPcWords(text);
}

export function keepPcWords(text: string): string {
  const sentences = text.split(/(?<=[.!?]\s)|(?<=[。！？।])/);
  const kept = sentences.filter((sentence) => !/macOS/.test(sentence));
  return (kept.length ? kept.join("") : text).replace(CTRL_OR_CMD, "$1");
}

export function isAndroid(): boolean {
  return osClass() === "android";
}

// Every other platform answers from plugin-os, which reports only "android" for
// a phone and a television alike. Leanback is not an OS, so the panel can only
// be told apart by the strings the WebView carries.
const TV_UA = /\b(tv|leanback|androidtv|aft[a-z]*|bravia|firetv|googletv|shield)\b/;

let cachedTv: boolean | null = null;

export function isAndroidTv(): boolean {
  if (cachedTv !== null) return cachedTv;
  if (!isAndroid() || typeof navigator === "undefined") {
    if (cachedOs !== null) cachedTv = false;
    return false;
  }
  const ua = (navigator.userAgent || "").toLowerCase();
  cachedTv = TV_UA.test(ua) || ua.includes("android tv") || ua.includes("google tv");
  return cachedTv;
}

export function isMobileDevice(): boolean {
  if (typeof navigator === "undefined" || typeof window === "undefined") return false;
  // A television reports Android and answers the touch heuristics below with a
  // 1080p viewport, so without this it is classed as a phone and served the
  // mobile remote instead of Big Picture.
  if (isAndroidTv()) return false;
  const ua = navigator.userAgent || "";
  if (/Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini|iPad/i.test(ua)) return true;
  if (/Macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1) return true;
  if (
    (navigator.maxTouchPoints ?? 0) > 0 &&
    Math.min(window.innerWidth, window.innerHeight) < 640
  ) {
    return true;
  }
  return false;
}

export function isMangaReaderRoute(): boolean {
  try {
    const path = window.location.pathname.replace(/\/+$/, "") || "/";
    if (path === "/reader" || path.endsWith("/reader")) return true;
    return new URLSearchParams(window.location.search).get("reader") === "1";
  } catch {
    return false;
  }
}

export function isRemoteRoute(): boolean {
  try {
    const path = window.location.pathname.replace(/\/+$/, "") || "/";
    if (path === "/remote" || path.endsWith("/remote")) return true;
    if (path === "/setup" || path.endsWith("/setup")) return true;
    if (path === "/reader" || path.endsWith("/reader")) return true;
    const q = new URLSearchParams(window.location.search);
    return q.get("remote") === "1" || q.get("reader") === "1" || q.get("setup") !== null;
  } catch {
    return false;
  }
}

let mobileWebCache: boolean | null = null;

export function isMobileWeb(): boolean {
  if (mobileWebCache !== null) return mobileWebCache;
  let forcedOn = false;
  try {
    const q = new URLSearchParams(window.location.search);
    if (q.get("desktop") === "1") {
      mobileWebCache = false;
      return false;
    }
    if (q.get("mobile") === "1") forcedOn = true;
  } catch {
    /* ignore */
  }
  // The phone pages are a remote for a computer, and the server version has none: it plays here.
  mobileWebCache = !harborServer() && (forcedOn || (isWeb() && isMobileDevice()));
  return mobileWebCache;
}

export function isSetupRoute(): boolean {
  try {
    const path = window.location.pathname.replace(/\/+$/, "") || "/";
    return path === "/setup" || path.endsWith("/setup");
  } catch {
    return false;
  }
}
