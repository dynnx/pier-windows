import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { PIER_SPONSOR_SHORT, PIER_SPONSOR_URL } from "../src/lib/support-pier.ts";

const SRC = new URL("../src/", import.meta.url).pathname;
const read = (rel: string) => readFileSync(join(SRC, rel), "utf8");
const TEXT = "Pier is free and made by one person. If you enjoy it, you can support development.";
const BUTTON = "Support Pier";
const LANGS = ["ar", "de", "en", "es", "fr", "hi", "id", "it", "ja", "ko", "pl", "pt", "ru", "tr", "vi", "zh"];

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });

test("one sponsor link, shown only by its handle", () => {
  assert.equal(PIER_SPONSOR_URL, "https://github.com/sponsors/dynnx");
  assert.equal(PIER_SPONSOR_SHORT, "github.com/sponsors/dynnx");
  const elsewhere = files(SRC).filter(
    (f) => !f.endsWith("lib/support-pier.ts") && readFileSync(f, "utf8").includes("github.com/sponsors"),
  );
  assert.deepEqual(elsewhere, []);
});

test("both strings in all 16 languages", async () => {
  for (const lang of LANGS) {
    const { default: strings } = (await import(`../src/lib/i18n/locales/${lang}/support-pier.ts`)) as {
      default: Record<string, string>;
    };
    // The button reuses the "Support Pier" translation the Help menu already has.
    assert.deepEqual(Object.keys(strings), lang === "en" ? [TEXT, BUTTON] : [TEXT], lang);
    assert.ok(strings[TEXT].includes("Pier"), lang);
    if (lang !== "en") assert.notEqual(strings[TEXT], TEXT, `${lang} is not translated`);
    const button = files(join(SRC, `lib/i18n/locales/${lang}`)).some((f) =>
      /^ {2}"Support Pier": "(?!Support Pier")[^"]+",$/m.test(readFileSync(f, "utf8")),
    );
    assert.ok(lang === "en" || button, `${lang} has no "${BUTTON}"`);
    const barrel = read(`lib/i18n/locales/${lang}.ts`);
    assert.match(barrel, new RegExp(`import supportPier from "./${lang}/support-pier";`));
    assert.match(barrel, /\.\.\.supportPier,/);
  }
});

test("a row in About on desktop and server, a line on Licenses, a pane in Big Picture", () => {
  assert.match(read("views/settings/advanced-panel/about-tab.tsx"), /<SupportPierCard \/>/);
  const card = read("views/account/support-pier-card.tsx");
  assert.match(card, /openUrl\(PIER_SPONSOR_URL\)/);
  assert.match(card, /label=\{PIER_SPONSOR_SHORT\}/);
  const licenses = read("views/settings/licenses-panel.tsx");
  assert.ok(licenses.includes(`t("${TEXT}")`) && licenses.includes("openUrl(PIER_SPONSOR_URL)"));
  const catalog = read("views/big-picture/bp-settings-catalog.ts");
  assert.match(
    catalog,
    /bpTvShell\(\)\s*\?\s*\[backupRow\(t\), updatesRow\(t\), supportRow\(t\)\]/,
  );
  const pane = read("views/big-picture/bp-support.tsx");
  assert.match(pane, /QRCode\.toDataURL\(PIER_SPONSOR_URL/);
  assert.match(pane, /\{PIER_SPONSOR_SHORT\}/);
  assert.match(read("views/big-picture/bp-settings.tsx"), /view\.pane === "support" \? \(\s*<BpSupport/);
});

test("no nags: the strings appear only in those four places", () => {
  const users = files(SRC)
    .filter((f) => !f.includes("/i18n/locales/"))
    .filter((f) => readFileSync(f, "utf8").includes(`t("${BUTTON}")`))
    .map((f) => f.slice(SRC.length))
    .sort();
  assert.deepEqual(users, [
    "views/account/support-pier-card.tsx",
    "views/big-picture/bp-settings-catalog.ts",
    "views/big-picture/bp-support.tsx",
    "views/settings/licenses-panel.tsx",
  ]);
});
