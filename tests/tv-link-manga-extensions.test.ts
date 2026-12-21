import assert from "node:assert/strict";
import test from "node:test";
import {
  installFromPhone,
  namesForPhone,
  phoneExtensionId,
  readSentExtensions,
} from "../src/lib/tv-link/phone-extensions";
import { dropWaitingSite, holdSite, waitingSites } from "../src/lib/video-sites/waiting";

test("the phone's two lists are read, and nothing else", () => {
  const sent = readSentExtensions({
    urls: ["https://a.example/manifest.json", 4],
    addons: [
      { url: "https://b.example/index.json", format: "aidoku", id: "en.one", name: "One" },
      { url: "https://b.example/index.json", format: "", id: "x" },
      null,
    ],
  });
  assert.deepEqual(sent, {
    urls: ["https://a.example/manifest.json"],
    addons: [{ url: "https://b.example/index.json", format: "aidoku", id: "en.one", name: "One" }],
  });
  assert.deepEqual(readSentExtensions({}), { urls: [], addons: [] });
});

test("an installed extension has the name the iPhone lists it by", () => {
  // FNV-1a, worked out separately: "a\nb" in base 36.
  let hash = 0xcbf29ce484222325n;
  for (const byte of Buffer.from("aidoku\nEN.One")) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  assert.equal(phoneExtensionId({ format: "aidoku", id: "EN.One" }), `fx-aidoku-enone-${hash.toString(36)}`);
  assert.deepEqual(namesForPhone([{ format: "seanime-manga", id: "Comix" }], ["site-1"]), [
    "comix",
    "site-1",
  ]);
});

test("each extension is added or comes back with a reason", async () => {
  const answer = await installFromPhone(
    {
      urls: ["https://a.example/m.json", "http://a.example/m.json"],
      addons: [
        { url: "https://b.example/i.json", format: "aidoku", id: "one", name: "One" },
        { url: "https://b.example/i.json", format: "elsewhere", id: "two", name: "Two" },
      ],
    },
    "TV",
    {
      seanime: async () => "Comix",
      other: async () => {},
      knows: (format) => format === "aidoku",
      installed: () => ["comix"],
    },
  );
  assert.deepEqual(answer.added, ["Comix", "One"]);
  assert.deepEqual(answer.waiting, []);
  assert.deepEqual(answer.failed.map((f) => f.id ?? f.url), ["http://a.example/m.json", "two"]);
});

test("a video site waits until someone at the TV looked at it", () => {
  const store = new Map<string, string>();
  Object.assign(globalThis, {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    },
  });
  assert.equal(holdSite("grayjay://plugin/https://site.example/config.json", "Site"), true);
  assert.equal(holdSite("https://site.example/config.json", "Site"), true);
  assert.equal(holdSite("not a link", "Bad"), false);
  assert.deepEqual(waitingSites(), [{ address: "https://site.example/config.json", name: "Site" }]);
  dropWaitingSite("https://site.example/config.json");
  assert.deepEqual(waitingSites(), []);
});
