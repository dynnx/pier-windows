import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createContext, runInContext } from "node:vm";

// Subling's own background code, as the engine page loads it.
const SCRIPTS = [
  "shared/langs.js",
  "shared/settings.js",
  "bg/net.js",
  "shared/srs.js",
  "bg/cards.js",
  "bg/sync.js",
  "bg/background.js",
  "host/link.js",
];
const FILE = "subling-sync.json";
const DAY = 24 * 3600 * 1000;

type Json = Record<string, any>;
type Words = Record<string, [status: number, ts: number]>;

/** GitHub with the gists of two people. A token is the name of who it belongs to, and the app. */
function gitHub() {
  const gists = new Map<string, { owner: string; doc: Json; stamp: number }>();
  const state = { offline: false, refusesWrites: false, gists, hidden: new Set<string>() };
  let next = 1;
  const json = (status: number, data: unknown) =>
    new Response(JSON.stringify(data), { status, headers: { "x-oauth-scopes": "gist" } });
  const fetch = async (address: string, init: RequestInit = {}) => {
    if (state.offline) throw new TypeError("fetch failed");
    const token = String(new Headers(init.headers).get("authorization")).replace("Bearer ", "");
    const owner = token.split("-")[0];
    if (!["sam", "kim"].includes(owner)) return json(401, { message: "Bad credentials" });
    const { pathname } = new URL(address);
    const method = init.method ?? "GET";
    const content = () => JSON.parse(JSON.parse(String(init.body)).files[FILE].content);
    const view = (id: string) => ({
      id,
      updated_at: new Date(gists.get(id)!.stamp).toISOString(),
      files: { [FILE]: { content: JSON.stringify(gists.get(id)!.doc) } },
    });
    if (pathname === "/user") return json(200, { login: owner });
    if (pathname === "/gists" && method === "GET") {
      const mine = [...gists].filter(([, g]) => g.owner === owner && !state.hidden.has(token));
      return json(
        200,
        mine.map(([id]) => view(id)),
      );
    }
    if (method !== "GET" && state.refusesWrites) return json(500, { message: "no" });
    if (pathname === "/gists") {
      const id = `a${next++}`;
      gists.set(id, { owner, doc: content(), stamp: Date.now() });
      return json(201, view(id));
    }
    const id = pathname.split("/").pop()!;
    const gist = gists.get(id);
    if (!gist || state.hidden.has(token)) return json(404, { message: "Not Found" });
    if (method === "PATCH") Object.assign(gist, { doc: content(), stamp: Date.now() });
    return json(200, view(id));
  };
  const keep = (owner: string, doc: Json) => {
    const id = `a${next++}`;
    gists.set(id, {
      owner,
      doc: { format: "subling-sync", version: 1, ...doc },
      stamp: Date.now(),
    });
    return id;
  };
  const of = (owner: string) => [...gists.values()].filter((g) => g.owner === owner);
  return { state, fetch, keep, of };
}

/** One device running Subling, with its own storage. */
function device(hub: ReturnType<typeof gitHub>, stored: Json = {}) {
  const listeners: ((changes: Json, area: string) => void)[] = [];
  const area = (name: string, data: Json) => ({
    async get(keys: string | string[] | null) {
      const wanted = keys == null ? Object.keys(data) : [keys].flat();
      return structuredClone(
        Object.fromEntries(wanted.filter((key) => key in data).map((key) => [key, data[key]])),
      );
    },
    getKeys: async () => Object.keys(data),
    async set(items: Json) {
      const changes: Json = {};
      for (const [key, value] of Object.entries(structuredClone(items))) {
        changes[key] = { oldValue: data[key], newValue: value };
        data[key] = value;
      }
      for (const listener of listeners) listener(changes, name);
    },
    async remove(keys: string | string[]) {
      const changes: Json = {};
      for (const key of [keys].flat()) {
        if (key in data) changes[key] = { oldValue: data[key] };
        delete data[key];
      }
      for (const listener of listeners) listener(changes, name);
    },
  });
  const data: Json = structuredClone(stored);
  const event = { addListener() {} };
  const chrome = {
    storage: {
      local: area("local", data),
      sync: area("sync", {}),
      onChanged: { addListener: (listener: (typeof listeners)[0]) => listeners.push(listener) },
    },
    runtime: {
      onMessage: event,
      onInstalled: event,
      onStartup: event,
      getURL: (x: string) => x,
      sendMessage: async () => {},
    },
    alarms: { get: async () => ({}), create() {}, onAlarm: event },
    action: { setBadgeBackgroundColor: async () => {}, setBadgeText: async () => {} },
    tabs: {},
  };
  const world = createContext({
    chrome,
    console,
    fetch: hub.fetch,
    setTimeout,
    clearTimeout,
    structuredClone,
    URL,
    AbortController,
    navigator: { userAgent: "" },
  });
  for (const file of SCRIPTS)
    runInContext(readFileSync(`public/subling/${file}`, "utf8"), world, { filename: file });
  const { sync } = (world as Json).SL;
  return {
    data,
    link: (token: string) => sync.link({ token }) as Promise<{ login: string }>,
    sync: () => sync.now({ manual: true }) as Promise<unknown>,
    words: (lang = "fr") => ({ ...data[`w:${lang}`] }) as Record<string, number>,
  };
}

const now = Date.now();
const gistWords = (words: Words) => ({ words: { fr: words } });

test("a word time without its word on this device doesn't remove the word from GitHub", async () => {
  const hub = gitHub();
  hub.keep("sam", gistWords({ chat: [2, now - DAY], chien: [1, now - DAY] }));
  const mac = device(hub, { "w:fr": { pain: 2 }, "wt:fr": { pain: now, chat: now, chien: now } });
  await mac.link("sam-pier");
  assert.deepEqual(mac.words(), { pain: 2, chat: 2, chien: 1 });
  assert.equal(hub.of("sam").length, 1);
  assert.deepEqual(
    Object.entries(hub.of("sam")[0].doc.words.fr as Words)
      .map(([word, [status]]) => [word, status])
      .sort(),
    [
      ["chat", 2],
      ["chien", 1],
      ["pain", 2],
    ],
  );
});

test("a removal on GitHub doesn't take a word away here, and the word goes back up", async () => {
  const hub = gitHub();
  hub.keep("sam", gistWords({ chat: [0, now + 5000], pain: [0, now] }));
  // `pain` has no time at all: an old word list.
  const mac = device(hub, { "w:fr": { chat: 2, pain: 1 }, "wt:fr": { chat: now } });
  await mac.link("sam-pier");
  assert.deepEqual(mac.words(), { chat: 2, pain: 1 });
  assert.equal(hub.of("sam")[0].doc.words.fr.chat[0], 2);
  assert.equal(hub.of("sam")[0].doc.words.fr.pain[0], 1);
});

test("an empty device takes everything and removes nothing", async () => {
  const hub = gitHub();
  hub.keep("sam", gistWords({ chat: [2, now], vin: [0, now] }));
  const mac = device(hub);
  await mac.link("sam-pier");
  assert.deepEqual(mac.words(), { chat: 2 });
  assert.equal(hub.of("sam")[0].doc.words.fr.chat[0], 2);
});

test("bookmarks and cards are only added too", async () => {
  const mark = (id: string, ts: number) => ({ id, ts, url: `https://v.example/${id}`, time: 1 });
  const card = (id: string, updated: number) => ({
    id,
    updated,
    ts: 1,
    lang: "fr",
    word: id,
    sentence: id,
    srs: null,
    srsAt: 1,
    editAt: 1,
  });
  const gone = (id: string, updated: number) => ({ id, updated, deleted: true });
  const hub = gitHub();
  hub.keep("sam", {
    bookmarks: { a: mark("a", now - DAY), b: { id: "b", ts: now, deleted: true } },
    deck: { c1: card("c1", now - DAY), c2: gone("c2", now) },
  });
  const mac = device(hub, {
    bookmarks: { a: { id: "a", ts: now, deleted: true }, b: mark("b", now) },
    deck: { c1: gone("c1", now), c2: card("c2", now) },
  });
  await mac.link("sam-pier");
  const { doc } = hub.of("sam")[0];
  for (const all of [mac.data.bookmarks, mac.data.deck, doc.bookmarks, doc.deck]) {
    assert.equal(Object.keys(all).length, 2);
    for (const entry of Object.values<Json>(all)) assert.ok(!entry.deleted, entry.id);
  }
});

test("a sign-in from 1.5.0 keeps its file on GitHub when Pier's takes over", async () => {
  const hub = gitHub();
  const id = hub.keep("sam", gistWords({ chat: [2, now] }));
  const mac = device(hub, {
    "w:fr": { chat: 2 },
    "wt:fr": { chat: now, vin: now },
    syncConfig: { token: "sam-subling", gistId: id, auto: true, login: "sam" },
    syncState: { lastSync: now },
  });
  await mac.link("sam-pier");
  assert.equal(mac.data.syncConfig.gistId, id);
  assert.equal(mac.data.syncConfig.token, "sam-pier");
  // Not a first sync: what was removed on this device stays removed.
  assert.equal(hub.of("sam")[0].doc.words.fr.vin[0], 0);
});

test("changing to another account brings the words along and leaves the old account alone", async () => {
  const hub = gitHub();
  const old = hub.keep("kim", gistWords({ chat: [2, now - 9] }));
  hub.keep("sam", gistWords({ pain: [1, now], chat: [0, now] }));
  const mac = device(hub, {
    "w:fr": { chat: 2 },
    "wt:fr": { chat: now - 9 },
    syncConfig: { token: "kim-subling", gistId: old, auto: true, login: "kim" },
    syncState: { lastSync: now },
  });
  await mac.link("sam-pier");
  assert.deepEqual(mac.words(), { chat: 2, pain: 1 });
  assert.equal(mac.data.syncConfig.login, "sam");
  assert.deepEqual(hub.of("kim")[0].doc.words.fr, { chat: [2, now - 9] });
});

for (const [why, spoil] of [
  ["without internet", (s: ReturnType<typeof gitHub>["state"]) => (s.offline = true)],
  ["when GitHub can't write", (s: ReturnType<typeof gitHub>["state"]) => (s.refusesWrites = true)],
] as const)
  test(`linking fails cleanly ${why}`, async () => {
    const hub = gitHub();
    const old = hub.keep("kim", gistWords({ chat: [2, now] }));
    const config = { token: "kim-subling", gistId: old, auto: true, login: "kim" };
    const mac = device(hub, {
      "w:fr": { chat: 2 },
      "wt:fr": { chat: now },
      syncConfig: config,
      syncState: { lastSync: now },
    });
    spoil(hub.state);
    await assert.rejects(mac.link("sam-pier"));
    assert.deepEqual(mac.data.syncConfig, config);
    assert.equal(mac.data.syncState.lastSync, now);
    assert.deepEqual(mac.words(), { chat: 2 });
  });

test("a sign-in that can't see the words on GitHub makes no second file", async () => {
  const hub = gitHub();
  const id = hub.keep("sam", gistWords({ chat: [2, now] }));
  hub.state.hidden.add("sam-pier");
  const config = { token: "sam-subling", gistId: id, auto: true, login: "sam" };
  const mac = device(hub, { syncConfig: config, syncState: { lastSync: now } });
  await assert.rejects(mac.link("sam-pier"));
  assert.equal(hub.of("sam").length, 1);
  assert.deepEqual(mac.data.syncConfig, config);
});

test("after the first sync, removing a word counts on the other device", async () => {
  const hub = gitHub();
  const one = device(hub, {
    "w:fr": { chat: 2, vin: 1 },
    "wt:fr": { chat: now - 5, vin: now - 5 },
  });
  const two = device(hub, { "w:fr": { pain: 1 }, "wt:fr": { pain: now - 5 } });
  await one.link("sam-pier");
  await two.link("sam-pier");
  await one.sync();
  assert.deepEqual(one.words(), { chat: 2, vin: 1, pain: 1 });
  assert.deepEqual(two.words(), { chat: 2, vin: 1, pain: 1 });
  delete one.data["w:fr"].vin;
  one.data["wt:fr"].vin = Date.now() + 1;
  await one.sync();
  await two.sync();
  assert.deepEqual(two.words(), { chat: 2, pain: 1 });
  assert.equal(hub.of("sam").length, 1);
});
