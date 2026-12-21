// Pier in a browser (`vite build --mode web`): the same app as a static site, with no Pier server
// behind it. What needs a desktop app is left out, src/lib/web/boot.ts starts first, and the files
// in web/ (install icons) are added. Set PIER_WEB_BASE to the folder the site is served from, such
// as /pier/app/ on GitHub Pages; it is / by default.
import { copyFileSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Plugin } from "vite";

// Left out of every browser build (server and web): they need the desktop app.
const NOT_IN_BROWSER = [
  /^(mp-wasm|models|manga-demos|shader-demos)$/,
  /^ort-wasm-.*\.wasm$/,
  /\.(onnx|tflite)$/,
  // Only Music shows these, and Music needs the desktop app.
  /^miku-.*\.webp$/,
];

/** index.html for a browser build: no boot artwork script, and `boot` starts first. */
export function browserEntry(html: string, boot: string): string {
  return html
    .replace('<script type="module" src="/src/boot-artwork.ts"></script>', "")
    .replace('src="/src/main.tsx"', `src="${boot}"`);
}

/** Drops desktop-only files from a browser build and writes the manga add-on worker. */
export function browserBundle(outDir: string): void {
  for (const dir of [outDir, `${outDir}/assets`])
    for (const name of readdirSync(dir))
      if (NOT_IN_BROWSER.some((pattern) => pattern.test(name)))
        rmSync(`${dir}/${name}`, { recursive: true });
  // Manga add-ons run in this file, which a browser loads without any network access.
  const sandbox = readFileSync("src/lib/manga/plugins/sandbox.ts", "utf8");
  const source = /SANDBOX_SOURCE = String\.raw`([\s\S]*?)`;/.exec(sandbox);
  if (!source) throw new Error("The manga add-on worker was not found in sandbox.ts.");
  writeFileSync(`${outDir}/plugin-worker.js`, source[1]);
}

export function pierWebBase(): string {
  const base = process.env.PIER_WEB_BASE || "/";
  return base.endsWith("/") ? base : `${base}/`;
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function manifest(base: string, version: string): string {
  return JSON.stringify(
    {
      name: "Pier",
      short_name: "Pier",
      description: "Pier in your browser",
      id: base,
      start_url: base,
      scope: base,
      display: "standalone",
      background_color: "#0b0b0d",
      theme_color: "#0b0b0d",
      version,
      icons: [
        { src: `${base}icon-192.png`, sizes: "192x192", type: "image/png" },
        { src: `${base}icon-512.png`, sizes: "512x512", type: "image/png" },
        { src: `${base}icon-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    null,
    2,
  );
}

// Keeps the app's own files for opening without internet. Videos, pictures and every other site
// are left to the browser.
function serviceWorker(build: string): string {
  return `const CACHE = "pier-web-${build}";
const SHELL = new URL("./", self.location).href;
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
async function keep(request, response) {
  if (response.ok && response.type === "basic") (await caches.open(CACHE)).put(request, response.clone());
  return response;
}
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(SHELL)) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then((r) => keep(SHELL, r)).catch(async () =>
      (await caches.match(SHELL)) || Response.error()));
    return;
  }
  if (url.pathname.includes("/assets/"))
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((r) => keep(request, r))));
});
`;
}

export function pierWebBuild(options: { version: string; build: string }): Plugin {
  const base = pierWebBase();
  let outDir = "dist";
  // "/avatars/x.png" in the code means the public folder. Under a sub-folder it needs the folder.
  const publicNames = readdirSync("public").map(escape);
  const publicPath = new RegExp(`(["'\`])/(${publicNames.join("|")})(?=[/"'\`?#])`, "g");
  return {
    name: "pier-web-build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    transform(code, id) {
      if (base === "/" || !/\/src\/.*\.(ts|tsx)$/.test(id.split("?")[0])) return null;
      if (!publicPath.test(code)) return null;
      publicPath.lastIndex = 0;
      return { code: code.replace(publicPath, `$1${base}$2`), map: null };
    },
    transformIndexHtml: {
      order: "pre",
      handler: (html) =>
        browserEntry(html, "/src/lib/web/boot.ts").replace(
          "</head>",
          `    <link rel="manifest" href="${base}manifest.webmanifest" />
    <meta name="theme-color" content="#0b0b0d" />
    <link rel="apple-touch-icon" href="${base}icon-192.png" />
  </head>`,
        ),
    },
    async writeBundle() {
      browserBundle(outDir);
      for (const name of readdirSync("web")) copyFileSync(`web/${name}`, `${outDir}/${name}`);
      writeFileSync(`${outDir}/manifest.webmanifest`, manifest(base, options.version));
      writeFileSync(`${outDir}/sw.js`, serviceWorker(options.build));
      // GitHub Pages runs Jekyll on a site unless told not to, which hides files starting with _.
      writeFileSync(`${outDir}/.nojekyll`, "");
    },
  };
}
