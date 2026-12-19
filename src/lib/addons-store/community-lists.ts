import { parseAidokuListing } from "@/lib/addon-formats/aidoku/listing";
import { cleanLink, webAddress } from "@/lib/addon-formats/grayjay/config";
import { parseLnreaderListing } from "@/lib/addon-formats/lnreader/listing";
import { parseSeanimeListing } from "@/lib/addon-formats/shared/seanime";
import { object } from "@/lib/addon-formats/shared/text";
import { isComicSource } from "@/lib/manga/comics/is-comic";
import {
  dedupeMangayomiVariants,
  mangayomiEntryId,
  parseMangayomiIndex,
} from "@/lib/manga/sources/mangayomi/repo";
import type { PluginKind } from "@/lib/plugins/types";
import {
  androidExtensionListUrls,
  parseAndroidExtensionList,
  parseStreamRepoManifest,
} from "@/lib/streams/plugins/manifest";

// The lists other people keep of add-ons for other apps. They are read when a page that shows them
// opens, never bundled. This file has no browser objects and no network of its own, and is the same
// in every app that is built from this code.

export type CommunityKind = "video" | "anime" | "manga" | "comics" | "books" | "sites";

export const COMMUNITY_KINDS: CommunityKind[] = [
  "video",
  "anime",
  "manga",
  "comics",
  "books",
  "sites",
];

export type CommunityListInfo = {
  id: string;
  family: "Seanime" | "Aidoku" | "Mangayomi" | "LNReader" | "Nuvio" | "Grayjay" | "CloudStream";
  /** What is said when it doesn't answer. */
  name: string;
  url: string;
  /** What can be in it, so that a page for one kind doesn't read the rest. */
  kinds: CommunityKind[];
};

const RAW = "https://raw.githubusercontent.com";

/** In this order: an add-on that is in two lists is shown from the first. */
export const COMMUNITY_LISTS: CommunityListInfo[] = [
  {
    id: "seanime-contributions",
    family: "Seanime",
    name: "Seanime Contributions",
    url: `${RAW}/Seanime-contributions/Seanime-Providers/HEAD/marketplace/main.json`,
    kinds: ["manga", "comics", "anime"],
  },
  {
    id: "seanime-marketplace",
    family: "Seanime",
    name: "Seanime Marketplace",
    url: `${RAW}/Bas1874/Seanime-Marketplace/HEAD/Marketplace/Main.json`,
    kinds: ["manga", "comics", "anime"],
  },
  {
    id: "seanime-official",
    family: "Seanime",
    name: "Seanime",
    url: `${RAW}/5rahim/seanime-extensions/main/marketplace.json`,
    kinds: ["manga", "comics", "anime"],
  },
  {
    id: "aidoku",
    family: "Aidoku",
    name: "Aidoku",
    url: "https://aidoku-community.github.io/sources/index.min.json",
    kinds: ["manga", "comics"],
  },
  {
    id: "mangayomi",
    family: "Mangayomi",
    name: "Mangayomi",
    url: `${RAW}/mangayomi-forked/mangayomi-extensions/HEAD/index.json`,
    kinds: ["manga", "comics"],
  },
  {
    id: "mangayomi-swak",
    family: "Mangayomi",
    name: "Mangayomi (Swak)",
    url: `${RAW}/Swakshan/mangayomi-swak-extensions/HEAD/index.json`,
    kinds: ["manga", "comics"],
  },
  {
    id: "lnreader",
    family: "LNReader",
    name: "LNReader",
    url: `${RAW}/LNReader/lnreader-plugins/plugins/v3.0.0/.dist/plugins.min.json`,
    kinds: ["books"],
  },
  {
    id: "nuvio",
    family: "Nuvio",
    name: "Nuvio",
    url: `${RAW}/tapframe/nuvio-providers/main/manifest.json`,
    kinds: ["video"],
  },
  {
    id: "nuvio-yoru",
    family: "Nuvio",
    name: "Nuvio (Yoru)",
    url: `${RAW}/yoruix/nuvio-providers/main/manifest.json`,
    kinds: ["video"],
  },
  {
    id: "grayjay",
    family: "Grayjay",
    name: "Grayjay",
    url: "https://plugins.grayjay.app/",
    kinds: ["sites"],
  },
  {
    id: "cloudstream",
    family: "CloudStream",
    name: "CloudStream",
    url: `${RAW}/recloudstream/cs-repos/master/repos-db.json`,
    kinds: ["video", "anime"],
  },
];

/** One add-on, the same whichever list and format it came from. */
export type CommunityAddon = {
  /** "<list id>|<entry id>" */
  id: string;
  /** The id its own format gives it, without this app's prefix or the list's hash. */
  entryId: string;
  name: string;
  family: CommunityListInfo["family"];
  icon?: string;
  kinds: CommunityKind[];
  /** Short lower-case codes, or "multi". */
  languages: string[];
  author?: string;
  site?: string;
  summary?: string;
  adult: boolean;
  listAddress: string;
  /** What it is installed from: its own manifest, or the list when the format only knows lists. */
  address: string;
  /** Where its code is, to know it again under another id. */
  file?: string;
  /** "seanime-manga", "seanime-stream", "seanime-torrent", "aidoku", "mangayomi", "lnreader",
   * "nuvio", "android-extension" or "grayjay". */
  format: string;
  /** The part of the plugin layer that takes it. Video sites have their own. */
  plugin: PluginKind | "site";
};

/** The network, handed in. Rejects when there is no answer. */
export type CommunityFetch = (url: string) => Promise<string>;

export const foldText = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/ø/g, "o")
    .replace(/ł/g, "l")
    .replace(/đ/g, "d");

const ANY_LANGUAGE = new Set(["", "all", "multi", "any", "other", "universal", "*", "null"]);

/** "pt-BR" and "pt_br" are "pt"; "all" and an empty answer are "multi". */
export function shortLanguages(codes: readonly string[]): string[] {
  const out = new Set<string>();
  for (const raw of codes.length ? codes : [""]) {
    const code = raw.trim().toLowerCase();
    if (ANY_LANGUAGE.has(code)) out.add("multi");
    else out.add(/^[a-z]{2,3}[-_]/.test(code) ? code.split(/[-_]/)[0] : code);
  }
  return out.has("multi") ? ["multi"] : [...out];
}

const readJson = (body: string): unknown => JSON.parse(body.replace(/^\uFEFF/, ""));

const reading = (words: Parameters<typeof isComicSource>[0]): CommunityKind[] => [
  isComicSource(words) ? "comics" : "manga",
];

type Base = Pick<CommunityAddon, "family" | "listAddress"> & { list: string };
const addon = (
  { list, ...base }: Base,
  row: Omit<CommunityAddon, "id" | "family" | "listAddress">,
): CommunityAddon => ({ ...base, id: `${list}|${row.entryId}`, ...row });

function seanime(body: string, url: string, base: Base): CommunityAddon[] {
  const json = readJson(body);
  const rows = Array.isArray(json) ? json : object(json)?.extensions;
  // The marketplace keeps what stopped working, marked.
  const good = (Array.isArray(rows) ? rows : []).filter((raw) => {
    const row = object(raw);
    return row && row.brokenTag !== true && row.deprecatedTag !== true;
  });
  return parseSeanimeListing(good, url).flatMap((entry) => {
    if (entry.problem || !entry.manifestUrl || entry.manifestUrl === url) return [];
    const manga = entry.format === "seanime-manga";
    const raw = object(good.find((row) => object(row)?.manifestURI === entry.manifestUrl));
    const site = typeof raw?.website === "string" ? raw.website : undefined;
    return [
      addon(base, {
        // Seanime lets a manga and a stream extension share an id.
        entryId: manga ? entry.id : `${entry.format.slice(8)}.${entry.id}`,
        name: entry.name,
        icon: entry.icon,
        kinds: manga ? reading({ ...entry, site }) : ["anime"],
        languages: shortLanguages(entry.lang),
        author: entry.author,
        site: site || undefined,
        summary: entry.description,
        adult: entry.nsfw,
        address: entry.manifestUrl,
        file: entry.manifestUrl,
        format: entry.format,
        plugin: manga ? "manga" : "stream",
      }),
    ];
  });
}

function aidoku(body: string, url: string, base: Base): CommunityAddon[] {
  return parseAidokuListing(readJson(body), url).map((entry) =>
    addon(base, {
      entryId: entry.id,
      name: entry.name,
      icon: entry.icon,
      kinds: reading({ id: entry.id, name: entry.name, site: entry.description }),
      languages: shortLanguages(entry.lang),
      site: entry.description,
      adult: entry.nsfw,
      address: url,
      file: entry.codeUrl,
      format: "aidoku",
      plugin: "manga",
    }),
  );
}

/** The part of a Mangayomi id that stays the same whichever address the list was added from. */
export const mangayomiOwnId = (id: string): string => id.replace(/^my-[0-9a-f]{8}-/, "");

function mangayomi(body: string, url: string, base: Base): CommunityAddon[] {
  return dedupeMangayomiVariants(parseMangayomiIndex(readJson(body))).map((entry) =>
    addon(base, {
      entryId: mangayomiOwnId(mangayomiEntryId(entry, url)),
      name: entry.name,
      icon: entry.iconUrl,
      kinds: reading({ name: entry.name, site: entry.baseUrl }),
      languages: shortLanguages([entry.lang ?? ""]),
      site: entry.baseUrl,
      adult: entry.isNsfw === true,
      address: url,
      format: "mangayomi",
      plugin: "manga",
    }),
  );
}

function lnreader(body: string, url: string, base: Base): CommunityAddon[] {
  return parseLnreaderListing(readJson(body)).map((entry) =>
    addon(base, {
      entryId: entry.id,
      name: entry.name,
      icon: entry.icon,
      kinds: ["books"],
      languages: shortLanguages(entry.lang),
      site: entry.description,
      adult: entry.nsfw,
      address: url,
      file: entry.codeUrl,
      format: "lnreader",
      plugin: "ebook",
    }),
  );
}

function nuvio(body: string, url: string, base: Base): CommunityAddon[] {
  return parseStreamRepoManifest(readJson(body), url).entries.flatMap((entry) =>
    entry.enabled
      ? [
          addon(base, {
            entryId: entry.id,
            name: entry.name,
            icon: entry.icon,
            kinds: ["video"],
            languages: shortLanguages(entry.lang),
            author: entry.author,
            summary: entry.description,
            adult: entry.nsfw,
            address: url,
            file: entry.entry,
            format: "nuvio",
            plugin: "stream",
          }),
        ]
      : [],
  );
}

const readable = (html: string): string =>
  html
    .replace(/&(?:#x27|#39|apos);/gi, "'")
    .replace(/&(?:quot|#34);/gi, '"')
    .replace(/&(?:lt|#60);/gi, "<")
    .replace(/&(?:gt|#62);/gi, ">")
    .replace(/&(?:amp|#38);/gi, "&")
    .replace(/\s+/g, " ")
    .trim();

/** Grayjay has a page instead of a list: each card ends in the link that opens the app. */
function grayjay(html: string, url: string, base: Base): CommunityAddon[] {
  const link = /grayjay:\/\/plugin\/(https:\/\/[^"'\s<>]+Config\.json)/gi;
  const out: CommunityAddon[] = [];
  let from = 0;
  for (const found of html.matchAll(link)) {
    const address = cleanLink(readable(found[1]));
    const card = html.slice(from, found.index);
    from = found.index + found[0].length;
    if (!address || out.some((row) => row.address === address)) continue;
    const file = /([^/]+?)Config\.json$/i.exec(address)?.[1] ?? address;
    const about = readable(
      /class="[^"]*\bplugin_description"[^>]*>([^<]*)</i.exec(card)?.[1] ?? "",
    );
    const words = card
      .slice(card.lastIndexOf("plugin_card"))
      .replace(/^[^>]*>/, "")
      .split(/<[^>]*>/)
      .map(readable)
      .filter(Boolean);
    const name = about ? words[words.indexOf(about) - 1] : undefined;
    out.push(
      addon(base, {
        entryId: file.toLowerCase(),
        name: (name && name.length <= 60 ? name : "") || file,
        icon: webAddress(/<img[^>]+src="(https?:\/\/[^"]+)"/i.exec(card)?.[1] ?? "", url) || undefined,
        kinds: ["sites"],
        languages: ["multi"],
        summary: about || undefined,
        adult: false,
        address,
        file: address,
        format: "grayjay",
        plugin: "site",
      }),
    );
  }
  return out;
}

const AT_ONCE = 6;

async function inTurns<In, Out>(items: In[], job: (item: In) => Promise<Out>): Promise<Out[]> {
  const out: Out[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const at = next++;
      out[at] = await job(items[at]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, items.length) }, worker));
  return out;
}

/** The plugin layer only needs "movie" and "series"; the list itself also says what is anime. */
function animeIn(json: unknown): Map<string, boolean> {
  const rows = Array.isArray(json) ? json : object(json)?.plugins;
  return new Map(
    (Array.isArray(rows) ? rows : []).flatMap((raw): [string, boolean][] => {
      const row = object(raw);
      if (typeof row?.internalName !== "string" || !Array.isArray(row.tvTypes)) return [];
      return [[row.internalName, row.tvTypes.some((type) => /anime|ova/i.test(String(type)))]];
    }),
  );
}

const AGE = /\bnsfw\b|\bxxx\b|18\+/i;

/** CloudStream's list only names repositories, and each of those names lists of its own. A
 * repository that is gone is left out; nothing is said unless none of them answer. */
async function cloudstream(
  body: string,
  base: Base,
  get: CommunityFetch,
): Promise<CommunityAddon[]> {
  const listed = readJson(body);
  const repos = (Array.isArray(listed) ? listed : [])
    .map((row) => (typeof row === "string" ? row : object(row)?.url))
    .filter((url): url is string => typeof url === "string" && /^https:\/\/\S+$/i.test(url));
  let answered = 0;
  const found = await inTurns([...new Set(repos)].slice(0, 100), async (repo) => {
    try {
      const json = readJson(await get(repo));
      const box = object(json) ?? {};
      const anime = new Map<string, boolean>();
      const read = (listing: unknown, url: string) => {
        for (const [id, has] of animeIn(listing)) anime.set(id, has);
        return parseAndroidExtensionList(listing, url);
      };
      const lists = androidExtensionListUrls(box, repo).slice(0, 10);
      const entries = lists.length
        ? (
            await Promise.all(
              lists.map(async (list) => {
                try {
                  return read(readJson(await get(list)), list);
                } catch {
                  return [];
                }
              }),
            )
          ).flat()
        : read(json, repo);
      answered += 1;
      return entries.flatMap((entry) =>
        entry.enabled
          ? [
              addon(base, {
                entryId: entry.id,
                name: entry.name,
                icon: entry.icon?.replace("%size%", "128"),
                kinds: (anime.get(entry.id) ? ["video", "anime"] : ["video"]) as CommunityKind[],
                languages: shortLanguages(entry.lang),
                author: entry.author,
                site: typeof box.name === "string" ? box.name.slice(0, 120) : undefined,
                summary: entry.description,
                adult: entry.nsfw || AGE.test(entry.name),
                address: repo,
                file: entry.entry,
                format: "android-extension",
                plugin: "stream",
              }),
            ]
          : [],
      );
    } catch {
      return [];
    }
  });
  if (repos.length && !answered) throw new Error("no-answer");
  return found.flat();
}

/** Reads one list. Rejects when it doesn't answer, or answers with something else. */
export async function readCommunityList(
  list: CommunityListInfo,
  get: CommunityFetch,
): Promise<CommunityAddon[]> {
  const body = await get(list.url);
  const base: Base = { list: list.id, family: list.family, listAddress: list.url };
  const rows = await (() => {
    switch (list.family) {
      case "Seanime":
        return seanime(body, list.url, base);
      case "Aidoku":
        return aidoku(body, list.url, base);
      case "Mangayomi":
        return mangayomi(body, list.url, base);
      case "LNReader":
        return lnreader(body, list.url, base);
      case "Nuvio":
        return nuvio(body, list.url, base);
      case "Grayjay":
        return grayjay(body, list.url, base);
      case "CloudStream":
        return cloudstream(body, base, get);
    }
  })();
  // Seanime's own list has nothing Pier runs at times; the others are never empty.
  if (!rows.length && list.family !== "Seanime") throw new Error("empty-list");
  return rows;
}

/** One row per add-on, from the first list that has it: known again by its id, then its address. */
export function mergeCommunity(lists: readonly (readonly CommunityAddon[])[]): CommunityAddon[] {
  const seen = new Set<string>();
  return lists.flat().filter((row) => {
    const marks = [`${row.format}|${row.entryId.toLowerCase()}`];
    if (row.file) marks.push(row.file.toLowerCase());
    if (marks.some((mark) => seen.has(mark))) return false;
    for (const mark of marks) seen.add(mark);
    return true;
  });
}

export type CommunitySearch = {
  text?: string;
  kinds?: readonly CommunityKind[] | null;
  /** Only these languages, or every one when empty. Multi-language add-ons always stay. */
  languages?: readonly string[] | null;
  adult?: boolean;
  /** With nothing typed, these languages come first, in this order. */
  first?: readonly string[];
  /** A language's names, to find "German" or "Deutsch" as well as "de". */
  languageNames?: (code: string) => string;
};

const inKinds = (row: CommunityAddon, kinds: CommunitySearch["kinds"]): boolean =>
  !kinds?.length || row.kinds.some((kind) => kinds.includes(kind));

/** Every word typed has to be somewhere in the row. The closest names come first. */
export function searchCommunity(
  rows: readonly CommunityAddon[],
  { text = "", kinds, languages, adult = false, first = [], languageNames }: CommunitySearch,
): CommunityAddon[] {
  const typed = foldText(text).trim();
  const words = typed.split(/\s+/).filter(Boolean);
  const found = rows.filter((row) => {
    if (row.adult && !adult) return false;
    if (!inKinds(row, kinds)) return false;
    if (
      languages?.length &&
      !row.languages.includes("multi") &&
      !row.languages.some((code) => languages.includes(code))
    )
      return false;
    if (!words.length) return true;
    const spoken = row.languages.map((code) => `${code} ${languageNames?.(code) ?? ""}`).join(" ");
    const all = foldText(
      `${row.name} ${row.site ?? ""} ${row.family} ${row.author ?? ""} ${spoken}`,
    );
    return words.every((word) => all.includes(word));
  });
  const closeness = (row: CommunityAddon): number => {
    if (!typed) {
      const at = first.findIndex((code) => row.languages.includes(code));
      return at >= 0 ? at : first.length + (row.languages.includes("multi") ? 0 : 1);
    }
    const name = foldText(row.name);
    return name === typed ? 0 : name.startsWith(typed) ? 1 : name.includes(typed) ? 2 : 3;
  };
  return found
    .map((row) => ({ row, close: closeness(row) }))
    .sort((a, b) => a.close - b.close || a.row.name.localeCompare(b.row.name))
    .map(({ row }) => row);
}

/** The languages there is something in, without "multi". */
export function communityLanguages(
  rows: readonly CommunityAddon[],
  { kinds, adult = false }: Pick<CommunitySearch, "kinds" | "adult">,
): string[] {
  const out = new Set<string>();
  for (const row of rows)
    if ((adult || !row.adult) && inKinds(row, kinds)) for (const code of row.languages) out.add(code);
  out.delete("multi");
  return [...out].sort();
}
