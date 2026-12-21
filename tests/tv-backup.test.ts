import assert from "node:assert/strict";
import test from "node:test";
import { buildPhoneBackup, parseBackup } from "../src/lib/backup.ts";
import { backupFileName, backupPage } from "../src/lib/tv-backup.ts";

const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    get length() {
      return stored.size;
    },
    key: (i: number) => [...stored.keys()][i] ?? null,
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});

const words = {
  language: "fr",
  direction: "ltr" as const,
  title: `L'essai <b>"1"</b>`,
  save: "Save",
  restore: "Restore",
  sending: "…",
  sent: "Sent",
  failed: "Failed",
};

test("a backup for the phone holds settings and lists but no keys or sign-ins", async () => {
  const keep = {
    "harbor.sports.follows.v1": "[1]",
    "harbor.resume.v1.default": "{}",
    "harbor.mangafav.v1.default": "[]",
  };
  const drop = {
    "harbor.installed-addons": '["https://addon.example/key=abc"]',
    "harbor.trakt.session.v1.default": '{"token":"abc"}',
    "harbor.iptv.credentials.v1": "{}",
    "harbor.settings.secrets.v1.shared": "{}",
    "harbor.together.clientId": "x",
    "harbor.webhook.discord": "https://hook.example",
    "other.app": "1",
  };
  for (const [key, value] of Object.entries({ ...keep, ...drop })) localStorage.setItem(key, value);
  const backup = await buildPhoneBackup();
  for (const key of Object.keys(keep)) assert.ok(key in backup.data, key);
  for (const key of Object.keys(drop)) assert.ok(!(key in backup.data), key);
  assert.equal(backup.sync, undefined);
  const read = parseBackup(JSON.stringify(backup));
  assert.equal(read.ok, true);
});

test("the phone's page keeps words from becoming markup, and stands alone", () => {
  const page = backupPage(words);
  assert.ok(!page.includes("<b>"));
  assert.ok(!/(src|href)="http/.test(page));
  assert.equal(backupFileName(new Date("2026-12-19T10:00:00Z")), "pier-tv-2026-12-19.json");
});
