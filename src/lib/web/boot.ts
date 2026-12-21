// The first script of Pier in a browser (`vite build --mode web`). There is no server: settings stay
// in this browser, other sites are asked directly, and videos play from debrid links in a <video>.
import { clipboardForHttp } from "@/lib/server/clipboard";
import { nameFrames } from "@/lib/server/frames";
import { idsForHttp } from "@/lib/server/ids";
import "./flag";

/** Lets the browser keep Pier's files for opening without internet, and install it as an app. */
function installable(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator) || !window.isSecureContext) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error) => {
      console.warn("[pier-web] offline files are off", error);
    });
  });
}

async function start(): Promise<void> {
  window.__PIER_WEB__ = { version: __RELEASE_VERSION__, base: import.meta.env.BASE_URL };
  document.documentElement.dataset.inBrowser = "";
  document.documentElement.dataset.pierWeb = "";
  nameFrames();
  idsForHttp();
  clipboardForHttp();
  // Settings live in this browser only: ask it not to clear them when space runs low.
  void navigator.storage?.persist?.().catch(() => false);
  installable();
  await import("@/boot-artwork");
  await import("@/main");
}

start().catch((error) => {
  console.error("[pier-web]", error);
  const note = document.createElement("div");
  note.setAttribute("role", "alert");
  note.style.cssText =
    "position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483647;max-width:min(90vw,520px);padding:10px 16px;border-radius:12px;background:#1d1f26;color:#fff;font:500 14px/1.4 system-ui,sans-serif";
  note.textContent = `Pier could not start: ${(error as Error).message}`;
  document.body.append(note);
});
