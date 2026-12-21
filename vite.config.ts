import { readdirSync, readFileSync, rmSync } from "node:fs";
import { execSync } from "node:child_process";
import { defineConfig, type HttpProxy, type Plugin, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import pkg from "./package.json" with { type: "json" };
import { browserBundle, browserEntry, pierWebBase, pierWebBuild } from "./vite.web";
import { releaseVersion } from "./scripts/release-version.mjs";

declare const process: { env: Record<string, string | undefined> };

function silenceMediapipeSourcemap() {
  return {
    name: "silence-mediapipe-sourcemap",
    enforce: "pre" as const,
    load(id: string) {
      const file = id.split("?")[0];
      if (file.includes("@mediapipe") && file.endsWith(".mjs")) {
        const code = readFileSync(file, "utf-8").replace(/\/\/#\s*sourceMappingURL=[^\n]*/g, "");
        return { code, map: null };
      }
      return null;
    },
  };
}

function servePublicMediapipe() {
  return {
    name: "serve-public-mediapipe",
    apply: "serve" as const,
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0];
        if (!path.startsWith("/mp-wasm/") || path.includes("..") || !path.endsWith(".js")) {
          next();
          return;
        }
        let body: Buffer;
        try {
          body = readFileSync(`${server.config.root}/public${path}`);
        } catch {
          next();
          return;
        }
        res.setHeader("Content-Type", "text/javascript; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");
        res.end(body);
      });
    },
  };
}

// The whole dist folder is compiled into the Android library, once per chip, so
// every file here costs storage on a stick with 8 GB. Nothing on the TV screens or
// the phone remote asks for these: face recognition and manga upscaling need a
// desktop GPU and video frames, and the rest belongs to desktop-only pages.
const NOT_ON_TV = [
  /^(mp-wasm|models|manga-demos|shader-demos)$/,
  /^ort-wasm-.*\.wasm$/,
  /^miku-.*\.webp$/,
];

function dropDesktopAssets(): Plugin {
  return {
    name: "harbor-drop-desktop-assets",
    closeBundle() {
      for (const dir of ["dist", "dist/assets"]) {
        for (const name of readdirSync(dir)) {
          if (NOT_ON_TV.some((pattern) => pattern.test(name)))
            rmSync(`${dir}/${name}`, { recursive: true });
        }
      }
    },
  };
}

// Harbor Server (`vite build --mode server --outDir <folder>`) is the web app with a small server
// behind it. What needs a desktop app is left out, and src/lib/server/boot.ts starts first. Pier in
// a browser (`--mode web`, vite.web.ts) shares these steps.
function harborServerBuild(): Plugin {
  let outDir = "dist";
  return {
    name: "harbor-server-build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    transformIndexHtml: {
      order: "pre",
      handler: (html) => browserEntry(html, "/src/lib/server/boot.ts"),
    },
    async closeBundle() {
      browserBundle(outDir);
    },
  };
}

export default defineConfig(({ mode }) => {
  const server = mode === "server";
  const web = mode === "web";
  const android = mode === "android" || process.env.HARBOR_TARGET === "android";
  const devHost = process.env.TAURI_DEV_HOST;
  return {
    staged: { "*": "vp check --fix" },
    plugins: [
      react(),
      tailwindcss(),
      silenceMediapipeSourcemap(),
      servePublicMediapipe(),
      ...(android ? [dropDesktopAssets()] : []),
      ...(server ? [harborServerBuild()] : []),
      ...(web
        ? [
            pierWebBuild({
              version: pkg.version,
              build: process.env.HARBOR_BUILD_ID || String(Date.now()),
            }),
          ]
        : []),
    ],
    clearScreen: false,
    ...(web ? { base: pierWebBase() } : {}),
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
      // Shown on the Licenses page; the stamped version of this target (scripts/release-version.mjs).
      __RELEASE_VERSION__: JSON.stringify(releaseVersion({ android, server: server || web })),
      __IS_BETA_BUILD__: JSON.stringify(process.env.HARBOR_CHANNEL !== "stable"),
      __BUILD_ID__: JSON.stringify(
        process.env.HARBOR_BUILD_ID ||
          (() => {
            try {
              return execSync("git rev-parse --short HEAD").toString().trim();
            } catch {
              return "local";
            }
          })(),
      ),
      __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
    },
    // Both entries ship. index-tv.html is what the TV window loads; index.html
    // exists only so web_server.rs has a page to hand the phone for /remote,
    // which the QR hand-off in onboarding depends on. Listing tv alone left the
    // phone staring at "web assets are not available in this build".
    // Vite 7 defaults to baseline-widely-available, a chrome107 floor. Android
    // TV sticks and Fire TV ship a System WebView well below that, and the
    // failure is a bare SyntaxError before React mounts, with no error surface
    // on a device you cannot open devtools on. Pin a floor the hardware meets.
    // This lowers syntax only; esbuild adds no API polyfills.
    ...(android
      ? {
          build: {
            target: "chrome87",
            rollupOptions: { input: { tv: "index-tv.html", main: "index.html" } },
          },
        }
      : server || web
        ? { build: { sourcemap: false, rollupOptions: { input: { main: "index.html" } } } }
        : {
            build: {
              rollupOptions: {
                input: { main: "index.html", retro: "retro-player.html", tray: "tray.html" },
              },
            },
          }),
    server: {
      host: devHost || "127.0.0.1",
      port: 1420,
      strictPort: true,
      ...(devHost ? { hmr: { protocol: "ws", host: devHost, port: 1421 } } : {}),
      watch: {
        ignored: [
          "**/src-tauri/**",
          "**/android-native/**",
          "**/android/**",
          "**/android-extension-compat/**",
          "**/.gradle/**",
          "**/target/**",
          "**/work/**",
          "**/scratchpad/**",
          "**/.firecrawl/**",
          "**/.diag/**",
          "**/_private/**",
          "**/harbor-install-recovery/**",
          "**/*.tmpdir/**",
        ],
      },
      proxy: Object.fromEntries(
        [
          "mcp-api.op.gg",
          "store.steampowered.com",
          "api.steampowered.com",
          "steamcommunity.com",
          "partner.steamgames.com",
          "help.steampowered.com",
          "worldofwarcraft.blizzard.com",
          "api.warframe.com",
          "www.youtube.com",
          "www.pcgamingwiki.com",
          "kick.com",
          "prosettings.net",
          "www.speedrun.com",
          "graphql.anilist.co",
          "api.mangadex.org",
          "graphql.imdb.com",
          "api.graphql.imdb.com",
          "openlibrary.org",
          "covers.openlibrary.org",
          "www.googleapis.com",
          "www.wikidata.org",
          "api.deepseek.com",
          "lolesports.com",
          "valorantesports.com",
          // FMHY ebook sources (CORS-less; see safe-fetch.ts PROXY_HOSTS).
          "z-lib.gd",
          "booksee.org",
          "m.booksee.org",
          "dl.booksee.org",
          "libgen.se",
          "libgen.st",
          "libgen.rs",
          "libgen.li",
          "welib.org",
          "bdebooks.com",
          "ebookoz.net",
          "manybooks.net",
        ].map((host) => [
          `/api-proxy/${host}`,
          {
            target: `https://${host}`,
            changeOrigin: true,
            ...(["www.youtube.com", "kick.com", "prosettings.net"].includes(host)
              ? {
                  configure(proxy: HttpProxy.ProxyServer) {
                    proxy.on("proxyReq", (request) => {
                      // Public guide fetches are server-to-server, like native Harbor.
                      // Local webview fetch metadata describes our proxy, not the source.
                      for (const name of [
                        "origin",
                        "referer",
                        "sec-fetch-site",
                        "sec-fetch-mode",
                        "sec-fetch-dest",
                      ])
                        request.removeHeader(name);
                    });
                  },
                }
              : {}),
            ...(host === "z-lib.gd"
              ? {
                  configure(proxy: HttpProxy.ProxyServer) {
                    // Z-Library's challenge sets bsrv + laravel_session cookies. Through the
                    // dev proxy those land in the browser jar under our own origin, and Chrome
                    // then REPLACES the app's manual Cookie header with the whole jar — so the
                    // mined c_token gets buried under junk (and invisible HttpOnly entries) and
                    // z-lib answers 403. Scrub both directions: forward only the PoW cookies,
                    // and keep bsrv/laravel_session from ever entering the jar.
                    proxy.on("proxyReq", (request) => {
                      const cookie = request.getHeader("cookie");
                      if (!cookie) return;
                      const kept = String(cookie)
                        .split(";")
                        .map((part) => part.trim())
                        .filter((part) => /^(c_token|c_time)=/.test(part));
                      if (kept.length) request.setHeader("cookie", kept.join("; "));
                      else request.removeHeader("cookie");
                    });
                    proxy.on("proxyRes", (response) => {
                      const setCookie = response.headers["set-cookie"];
                      if (!setCookie) return;
                      const kept = (Array.isArray(setCookie) ? setCookie : [setCookie]).filter(
                        (value) => /^\s*(c_token|c_time)=/.test(value),
                      );
                      if (kept.length === setCookie.length) return;
                      if (kept.length) response.headers["set-cookie"] = kept;
                      else delete response.headers["set-cookie"];
                    });
                  },
                }
              : {}),
            ...(host === "steamcommunity.com"
              ? {
                  configure(proxy: HttpProxy.ProxyServer) {
                    proxy.on("proxyRes", (response, request) => {
                      // Keep canonical achievement redirects (440 → TF2) inside the dev proxy.
                      if (
                        !/^\/stats\/[^/]+\/achievements\/?(?:\?|$)/.test(request.url ?? "") ||
                        !response.headers.location
                      )
                        return;
                      try {
                        const destination = new URL(
                          response.headers.location,
                          "https://steamcommunity.com",
                        );
                        if (
                          destination.origin === "https://steamcommunity.com" &&
                          /^\/stats\/[^/]+\/achievements\/?$/.test(destination.pathname)
                        ) {
                          response.headers.location = `/api-proxy/steamcommunity.com${destination.pathname}${destination.search}`;
                        }
                      } catch {
                        /* Leave malformed or unrelated upstream redirects unchanged. */
                      }
                    });
                  },
                }
              : {}),
            rewrite: (path: string) => path.replace(`/api-proxy/${host}`, ""),
          },
        ]),
      ),
    },
    resolve: {
      alias: { "@": "/src" },
    },
    assetsInclude: ["**/*.onnx", "**/*.tflite"],
    optimizeDeps: {
      // Scan only app entries, not the installer or local HTML previews.
      entries: ["index.html", "index-tv.html"],
      // Reached only from a lazy route's own lazy child, so the scanner does not find it from an
      // entry. Discovered at runtime instead, it answers the first request with a 504 and a reload
      // the error boundary swallows, which strands that route until the dep cache is rebuilt.
      include: ["qrcode"],
      exclude: ["onnxruntime-web", "@mediapipe/tasks-vision"],
    },
    worker: { format: "es" },
  };
});
