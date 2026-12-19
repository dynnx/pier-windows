import assert from "node:assert/strict";
import test from "node:test";
import {
  COMMUNITY_LISTS,
  communityLanguages,
  mergeCommunity,
  readCommunityList,
  searchCommunity,
  shortLanguages,
  type CommunityAddon,
} from "../src/lib/addons-store/community-lists.ts";
import { isComicSource } from "../src/lib/manga/comics/is-comic.ts";

const list = (id: string) => COMMUNITY_LISTS.find((l) => l.id === id)!;
const read = (id: string, body: unknown) =>
  readCommunityList(list(id), async () => (typeof body === "string" ? body : JSON.stringify(body)));

const marketplace = [
  {
    id: "papermoon",
    name: "Paper Moon",
    manifestURI: "https://one.example/papermoon.json",
    type: "manga-provider",
    language: "typescript",
    author: "Ada",
    lang: "en",
    website: "https://papermoon.example",
  },
  {
    id: "papermoon",
    name: "Paper Moon Watch",
    manifestURI: "https://one.example/watch.json",
    type: "onlinestream-provider",
    language: "javascript",
    author: "Ada",
    lang: "multi",
  },
  {
    id: "gone",
    name: "Gone",
    manifestURI: "https://one.example/gone.json",
    type: "manga-provider",
    language: "typescript",
    author: "Ada",
    lang: "en",
    brokenTag: true,
  },
  {
    id: "panel",
    name: "Panel",
    manifestURI: "https://one.example/panel.json",
    type: "plugin",
    language: "typescript",
    author: "Ada",
    lang: "en",
  },
  {
    id: "capes",
    name: "Capes",
    description: "Capes comics reader",
    manifestURI: "https://one.example/capes.json",
    type: "manga-provider",
    language: "typescript",
    author: "Ada",
    lang: "en",
  },
];

test("a Seanime marketplace gives only what Pier runs, and nothing marked as broken", async () => {
  const rows = await read("seanime-contributions", marketplace);
  assert.deepEqual(
    rows.map((row) => [row.entryId, row.format, row.kinds, row.plugin]),
    [
      ["papermoon", "seanime-manga", ["manga"], "manga"],
      ["stream.papermoon", "seanime-stream", ["anime"], "stream"],
      ["capes", "seanime-manga", ["comics"], "manga"],
    ],
  );
  assert.equal(rows[0].address, "https://one.example/papermoon.json");
  assert.equal(rows[0].author, "Ada");
});

test("a Mangayomi list gives its JavaScript manga sources", async () => {
  const base = { baseUrl: "https://lantern.example", isManga: true, itemType: 0, version: "1" };
  const rows = await read("mangayomi", [
    { ...base, id: 11, name: "Lantern", lang: "pt-BR", sourceCodeUrl: "https://a.example/l.js", sourceCodeLanguage: 1 },
    { ...base, id: 12, name: "Dart one", lang: "en", sourceCodeUrl: "https://a.example/d.dart", sourceCodeLanguage: 0 },
  ]);
  assert.deepEqual(
    rows.map((row) => [row.name, row.entryId, row.languages]),
    [["Lantern", "11", ["pt"]]],
  );
});

test("a video site page is read by the links that open the other app", async () => {
  const card = (name: string, about: string) =>
    `<div class="plugin_card"><img src="https://sites.example/${name}/${name}.png"><div style="x">${name} &amp; Co</div>` +
    `<div class="plugin_description">${about}</div><img src="data:x" class="plugin_qr_img">` +
    `<a href="grayjay://plugin/https://sites.example/${name}/${name}Config.json" class="plugin_link">x</a></div>`;
  const rows = await read("grayjay", `<body>${card("Alpha", "First")}${card("Beta", "Second")}</body>`);
  assert.deepEqual(
    rows.map((row) => [row.name, row.summary, row.address, row.icon]),
    ["Alpha", "Beta"].map((name, i) => [
      `${name} & Co`,
      ["First", "Second"][i],
      `https://sites.example/${name}/${name}Config.json`,
      `https://sites.example/${name}/${name}.png`,
    ]),
  );
});

test("a repository that is gone doesn't hide the others", async () => {
  const answers: Record<string, unknown> = {
    [list("cloudstream").url]: [
      "https://gone.example/repo.json",
      { url: "https://here.example/repo.json", verified: true },
    ],
    "https://here.example/repo.json": {
      name: "Here",
      manifestVersion: 1,
      pluginLists: ["https://here.example/plugins.json"],
    },
    "https://here.example/plugins.json": [
      {
        internalName: "Harbour",
        name: "Harbour",
        url: "https://here.example/Harbour.cs3",
        version: 2,
        apiVersion: 1,
        status: 1,
        language: "de",
        tvTypes: ["Anime"],
      },
    ],
  };
  const get = async (url: string) => {
    if (!(url in answers)) throw new Error("404");
    return JSON.stringify(answers[url]);
  };
  const rows = await readCommunityList(list("cloudstream"), get);
  assert.deepEqual(
    rows.map((row) => [row.name, row.site, row.address, row.kinds, row.languages]),
    [["Harbour", "Here", "https://here.example/repo.json", ["video", "anime"], ["de"]]],
  );
  delete answers["https://here.example/repo.json"];
  await assert.rejects(readCommunityList(list("cloudstream"), get));
});

test("an answer that isn't a list is a failure, not an empty list", async () => {
  await assert.rejects(read("aidoku", "<html>not here</html>"));
  await assert.rejects(read("lnreader", []));
});

const row = (name: string, over: Partial<CommunityAddon> = {}): CommunityAddon => ({
  id: `l|${name}`,
  entryId: name,
  name,
  family: "Aidoku",
  kinds: ["manga"],
  languages: ["en"],
  adult: false,
  listAddress: "https://l.example",
  address: "https://l.example",
  format: "aidoku",
  plugin: "manga",
  ...over,
});

test("an add-on that is in two lists is shown from the first", () => {
  const merged = mergeCommunity([
    [row("a"), row("b", { file: "https://x.example/B.js" })],
    [row("A", { name: "copy" }), row("other", { file: "https://x.example/b.js" }), row("c")],
  ]);
  assert.deepEqual(
    merged.map((r) => r.name),
    ["a", "b", "c"],
  );
});

test("search looks at name, site, family, author and language, without case or accents", () => {
  const rows = [
    row("Café Noir", { site: "https://noir.example" }),
    row("Lune", { languages: ["fr"], author: "Zoë" }),
    row("Adults", { adult: true }),
    row("Noir", { kinds: ["books"] }),
  ];
  const names = (code: string) => ({ en: "English", fr: "French français" })[code] ?? code;
  const find = (text: string, more = {}) =>
    searchCommunity(rows, { text, languageNames: names, ...more }).map((r) => r.name);
  assert.deepEqual(find("cafe"), ["Café Noir"]);
  assert.deepEqual(find("NOIR"), ["Noir", "Café Noir"]);
  assert.deepEqual(find("zoe francais"), ["Lune"]);
  assert.deepEqual(find("aidoku"), ["Café Noir", "Lune", "Noir"]);
  assert.deepEqual(find("adults"), []);
  assert.deepEqual(find("adults", { adult: true }), ["Adults"]);
  assert.deepEqual(find("", { kinds: ["books"] }), ["Noir"]);
  assert.deepEqual(find("", { first: ["fr"] }), ["Lune", "Café Noir", "Noir"]);
  assert.deepEqual(communityLanguages(rows, { kinds: ["manga"] }), ["en", "fr"]);
});

test("languages are short codes, and every way to say any language is the same", () => {
  assert.deepEqual(shortLanguages(["pt-BR", "pt"]), ["pt"]);
  assert.deepEqual(shortLanguages(["all"]), ["multi"]);
  assert.deepEqual(shortLanguages([]), ["multi"]);
});

test("a comics source says so itself, and a scan group is not one", () => {
  const yes = [
    { id: "batcave", name: "BatCave", description: "BatCave.biz comics reader" },
    { id: "en.batcave", name: "BatCave" },
    { name: "ReadComicOnline", site: "https://readcomiconline.li" },
    { id: "en.readcomicsonline", name: "Read Comics Online" },
    { name: "Capes", description: "Western comics" },
  ];
  const no = [
    { id: "flamecomics", name: "Flame Comics", description: "Flame Comics manga provider" },
    { id: "en.drakecomic", name: "Drake Comic Scans" },
    { id: "ko.webtoons", name: "Some Comics", description: "Webtoon comics reader" },
    { name: "Harbour", description: "Asian comics" },
  ];
  for (const source of yes) assert.equal(isComicSource(source), true, source.name);
  for (const source of no) assert.equal(isComicSource(source), false, source.name);
});
