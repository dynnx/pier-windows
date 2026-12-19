import assert from "node:assert/strict";
import test from "node:test";
import {
  installFromPhone,
  namesForPhone,
  phoneExtensionId,
  readSentExtensions,
} from "../src/lib/tv-link/phone-extensions";

test("what the iPhone sends is read with care", () => {
  const sent = readSentExtensions({
    urls: ["https://a.example/one.json", 4, ""],
    addons: [
      { url: "https://b.example/list.json", format: "aidoku", id: "en.two", name: "Two" },
      { url: "https://b.example/list.json", format: "aidoku", id: "en.three" },
      { url: "https://b.example/list.json", format: "aidoku" },
      "nonsense",
    ],
  });
  assert.deepEqual(sent.urls, ["https://a.example/one.json"]);
  assert.deepEqual(
    sent.addons.map((one) => one.name),
    ["Two", "en.three"],
  );
  assert.deepEqual(readSentExtensions({}), { urls: [], addons: [] });
  const many = Array.from({ length: 30 }, (_, i) => `https://a.example/${i}.json`);
  assert.equal(readSentExtensions({ urls: many }).urls.length, 12);
});

test("an extension has the name the iPhone gives it", () => {
  // Worked out with the same steps as `key` in the iPhone's ForeignFormats.swift.
  let hash = 0xcbf29ce484222325n;
  for (const byte of Buffer.from("aidoku\nen.Some-Source"))
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  assert.equal(
    phoneExtensionId({ format: "aidoku", id: "en.Some-Source" }),
    `fx-aidoku-ensomesource-${hash.toString(36)}`,
  );
  assert.deepEqual(
    namesForPhone([{ format: "seanime-manga", id: "Comix" }], ["site-one"]),
    ["comix", "site-one"],
  );
});

test("each one is installed, and the phone hears what went wrong", async () => {
  const asked: string[] = [];
  const answer = await installFromPhone(
    {
      urls: ["https://a.example/one.json", "http://a.example/two.json"],
      addons: [
        { url: "https://b.example/l.json", format: "aidoku", id: "en.two", name: "Two" },
        { url: "https://b.example/l.json", format: "aidoku", id: "en.bad", name: "Bad" },
        { url: "https://b.example/l.json", format: "later", id: "x", name: "Later" },
        { url: "https://c.example/c.json", format: "grayjay", id: "y", name: "Clips" },
      ],
    },
    "Mac",
    {
      seanime: async () => "One",
      other: async ({ id }) => {
        asked.push(id);
        if (id === "en.bad") throw new Error("Gone.");
      },
      knows: (format) => format === "aidoku",
      installed: () => ["one"],
    },
  );
  assert.deepEqual(answer.added, ["One", "Two"]);
  assert.deepEqual(answer.waiting, []);
  assert.deepEqual(asked, ["en.two", "en.bad"]);
  assert.deepEqual(
    answer.failed.map(({ id, message }) => [id, message]),
    [
      [undefined, "That isn't a web address."],
      ["en.bad", "Gone."],
      ["x", "The Mac can't run Later, which is made for later."],
      ["y", "Add the video site Clips on the Mac itself."],
    ],
  );
  assert.deepEqual(answer.extensions, ["one"]);
});
