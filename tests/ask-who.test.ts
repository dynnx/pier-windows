import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { askWhoInterval, followAskWho, setAskWhoInterval } from "../src/lib/settings/ask-who";
import { PROFILES_KEY, SHARED_KEY } from "../src/lib/settings/profile-store";
import type { Settings } from "../src/lib/settings/types";

const held = new Map<string, string>();
globalThis.localStorage = {
  getItem: (key: string) => held.get(key) ?? null,
  setItem: (key: string, value: string) => void held.set(key, value),
  removeItem: (key: string) => void held.delete(key),
} as Storage;

let open: Partial<Settings>;
const settings = () => open as Settings;
const update = (patch: Partial<Settings>) => void (open = { ...open, ...patch });
const shared = () => JSON.parse(localStorage.getItem(SHARED_KEY) ?? "null");

beforeEach(() => {
  held.clear();
  open = { profilePromptInterval: "launch" };
});

test("an order from another device turns the question on or off, and keeps a timed one", () => {
  followAskWho(settings(), update, false);
  assert.equal(open.profilePromptInterval, "never");
  followAskWho(settings(), update, true);
  assert.equal(open.profilePromptInterval, "launch");
  open = { profilePromptInterval: "30m" };
  followAskWho(settings(), update, true);
  assert.equal(open.profilePromptInterval, "30m");
});

test("with settings of its own open, the shared ones that decide at launch change too", () => {
  localStorage.setItem(
    PROFILES_KEY,
    JSON.stringify({ profiles: [{ id: "two", settingsLinked: false }], activeId: "two" }),
  );
  localStorage.setItem(SHARED_KEY, JSON.stringify({ kept: 1, _savedAt: 5 }));
  open = { profilePromptInterval: "15m" };
  assert.equal(askWhoInterval(settings()), "launch");
  setAskWhoInterval(update, "never");
  assert.equal(open.profilePromptInterval, "never");
  assert.equal(shared().kept, 1);
  assert.equal(shared().profilePromptInterval, "never");
});
