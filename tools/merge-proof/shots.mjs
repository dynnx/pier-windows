// Screenshots of the web views, used to prove the one-tree merge keeps each platform's look.
// usage: node tools/merge-proof/shots.mjs <baseUrl> <outDir> <platform: macos|windows|tv|web> [pages...]
// Runs headless Chromium with audio muted. The Tauri bridge is stubbed so the app takes the
// platform's code paths (plugin-os reads __TAURI_OS_PLUGIN_INTERNALS__); every native call answers
// null, the same before and after, so differences in the pictures come from the code.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pw = (() => {
  for (const p of ["playwright", "/opt/homebrew/lib/node_modules/@playwright/cli/node_modules/playwright"]) {
    try {
      return require(p);
    } catch {}
  }
  throw new Error("playwright not found");
})();

const [baseUrl, outDir, platform = "macos", ...pageArgs] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const tv = platform === "tv";
const os = tv ? "android" : platform;
const size = tv ? { width: 1920, height: 1080 } : { width: 1280, height: 800 };
const ua = tv
  ? "Mozilla/5.0 (Linux; Android 12; Google TV Streamer Build/SP1A) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 Android TV"
  : undefined;
const pages = pageArgs.length
  ? pageArgs
  : tv
    ? ["start"]
    : ["start", "Movies", "TV", "Anime", "Manga", "Discover", "Live TV", "Library", "Home"];

const init = ({ osName, settings }) => {
  // SHOTS_SETTINGS: saved settings to start with, e.g. {"theme":{"preset":"cool-grey"},"_studioDefaultV1":true} for Harbor classic.
  if (settings) for (const k of ["harbor.settings", "harbor.settings.shared"]) localStorage.setItem(k, settings);
  localStorage.setItem("harbor.onboarding", JSON.stringify({ onboarded: true, nudges: {} }));
  localStorage.setItem("harbor.onboarding.bp", "done");
  if (osName === "web") return;
  const settled = (v) => Promise.resolve(v);
  let id = 0;
  window.__TAURI_OS_PLUGIN_INTERNALS__ = {
    platform: osName,
    family: osName === "windows" ? "windows" : "unix",
    os_type: osName,
    version: "1",
    arch: "aarch64",
    exe_extension: "",
    eol: "\n",
  };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
    invoke: (cmd) => settled(cmd === "plugin:os|locale" ? "en-US" : /list|sessions|all|get_|devices|history|plans|ended/.test(cmd) ? [] : null),
    transformCallback: () => ++id,
    unregisterCallback: () => {},
    convertFileSrc: (p) => p,
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
};

const exe = process.env.SHOTS_CHROME || undefined;
const browser = await pw.chromium.launch({ executablePath: exe, args: ["--mute-audio", "--autoplay-policy=user-gesture-required"] });
const ctx = await browser.newContext({ viewport: size, userAgent: ua, locale: "en-US", reducedMotion: "reduce" });
await ctx.addInitScript(init, { osName: os, settings: process.env.SHOTS_SETTINGS || "" });
// Live catalogues change from minute to minute; only the app's own files load, so the pictures compare.
// SHOTS_NET=1 lets catalogues load, for pictures of a feature rather than a before/after diff.
if (!process.env.SHOTS_NET) await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(process.env.SHOTS_DEBUG ? e.stack : e.message).slice(0, process.env.SHOTS_DEBUG ? 900 : 200)));
await page.goto(baseUrl + (tv ? "/index-tv.html" : "/"), { waitUntil: "load" });
await page.waitForTimeout(Number(process.env.SHOTS_WAIT) || 6000);
for (const name of pages) {
  const down = /^down(\d+)$/.exec(name);
  if (/^(key|click|js):/.test(name)) {
    // key:Meta+Comma presses keys; click:<selector> clicks the first match; js:<code> runs in the page.
    const [kind, arg] = [name.slice(0, name.indexOf(":")), name.slice(name.indexOf(":") + 1)];
    try {
      if (kind === "key") await page.keyboard.press(arg);
      else if (kind === "js") await page.evaluate(arg);
      else await page.locator(arg).first().click({ timeout: 3000 });
      await page.waitForTimeout(2000);
    } catch {
      errors.push(`could not ${name}`);
    }
  } else if (down) {
    // Remote: move focus down this many rows.
    for (let i = 0; i < Number(down[1]); i++) {
      await page.keyboard.press("ArrowDown");
      await page.waitForTimeout(400);
    }
    await page.waitForTimeout(2000);
  } else if (name !== "start") {
    const link = page.getByRole("button", { name, exact: true }).or(page.getByRole("link", { name, exact: true })).first();
    try {
      await link.click({ timeout: 3000 });
      await page.waitForTimeout(2500);
    } catch {
      errors.push(`no nav item "${name}"`);
      continue;
    }
  }
  // SHOTS_EVAL: a page expression whose value is reported with the errors, for debugging a picture.
  if (process.env.SHOTS_EVAL) errors.push(String(await page.evaluate(process.env.SHOTS_EVAL)).slice(0, 1500));
  if (process.env.SHOTS_DEBUG)
    errors.push(
      await page.evaluate(() =>
        [...(document.querySelector("[data-bp-root]")?.attributes ?? [])]
          .map((x) => `${x.name}=${x.value}`)
          .concat(Object.keys(localStorage).filter((k) => k.includes("settings")))
          .join(" "),
      ),
    );
  await page.screenshot({ path: `${outDir}/${platform}-${name.replace(/\W+/g, "_")}.png` });
}
console.log(JSON.stringify({ platform, shots: pages.length, errors: errors.slice(0, 15) }));
await browser.close();
