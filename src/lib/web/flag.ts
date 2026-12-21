// Pier in a browser: the static site built with `vite build --mode web`, with no Pier server behind
// it. src/lib/web/boot.ts sets the flag before the app starts.

export type PierWeb = {
  version: string;
  /** The folder the site is served from, ending in "/". */
  base: string;
};

declare global {
  interface Window {
    __PIER_WEB__?: PierWeb;
  }
}

/** True in the browser version, which has no desktop app and no server behind it. */
export function isPierWeb(): boolean {
  return typeof window !== "undefined" && window.__PIER_WEB__ != null;
}
