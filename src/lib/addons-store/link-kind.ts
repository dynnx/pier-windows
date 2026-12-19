import { parseAidokuListing } from "@/lib/addon-formats/aidoku/listing";
import { parseListing } from "@/lib/addon-formats/grayjay/config";
import { parseHarborEbookListing } from "@/lib/addon-formats/harbor-ebook/listing";
import { parseLnreaderListing } from "@/lib/addon-formats/lnreader/listing";
import type { AddonEntry } from "@/lib/addon-formats/shared/text";
import { linkFrom, object, text } from "@/lib/addon-formats/shared/text";
import type { PluginKind } from "@/lib/plugins/types";
import { foreignListing, seanimeRepoUrls } from "@/lib/streams/plugins/foreign";
import {
  looksLikeAndroidExtensionRepo,
  looksLikeStremioAddon,
} from "@/lib/streams/plugins/manifest";

/** What an add-on is for. These are the filters on the Add-ons page. */
export type AddonCover =
  "video" | "anime" | "manga" | "comics" | "books" | "subtitles" | "live" | "sports" | "sites";

/** The family an add-on was made for. Its label is the small text beside the name. */
export type AddonFamily =
  | "stremio"
  | "seanime"
  | "sora"
  | "harbor"
  | "script"
  | "android"
  | "aidoku"
  | "mangayomi"
  | "lnreader"
  | "grayjay";

export type LinkEntry = { name: string; icon?: string; link?: string };

/** What a link leads to, read from the JSON behind it. Nothing has been added yet. */
export type LinkFound = {
  family: AddonFamily;
  /** Which part of Harbor takes it. "ask" is a Harbor list that doesn't say its own kind. */
  goesTo: "stremio" | "site" | "site-list" | PluginKind | "ask";
  url: string;
  name: string;
  icon?: string;
  description?: string;
  author?: string;
  covers: AddonCover[];
  /** Everything in it that Harbor can run. Empty when the list doesn't name them. */
  entries: LinkEntry[];
  /** More lists this one only points to. */
  lists: string[];
  /** A list to pick from, where the link of one add-on is that add-on. */
  isList: boolean;
};

export type LinkProblem =
  | "empty"
  | "bad-link"
  | "app-link"
  | "no-answer"
  | "unknown"
  | "mihon"
  | "paperback"
  | "cannot-run";

export class LinkError extends Error {
  readonly problem: LinkProblem;
  constructor(problem: LinkProblem) {
    super(problem);
    this.name = "LinkError";
    this.problem = problem;
  }
}

type Row = Record<string, unknown>;

const unique = <V>(values: V[]): V[] => [...new Set(values)];

const rowsOf = (value: unknown): Row[] =>
  Array.isArray(value) ? value.map(object).filter((row): row is Row => !!row) : [];

function nameFrom(url: string): string {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    return /(^|\.)(githubusercontent|github|gitlab)\.com$/.test(u.hostname) && parts.length > 1
      ? `${parts[0]}/${parts[1]}`
      : u.hostname;
  } catch {
    return url;
  }
}

export function coversOfFormat(format: string): AddonCover[] {
  if (format === "seanime-manga" || format === "aidoku" || format === "mangayomi") return ["manga"];
  if (format === "seanime-stream" || format === "seanime-torrent") return ["anime"];
  if (format === "lnreader" || format === "harbor-ebook") return ["books"];
  return ["video"];
}

/** What a plugin gives, from its kind, its format and the types it names itself. */
export function coversOfPlugin(
  kind: PluginKind,
  format: string,
  types: readonly string[] = [],
): AddonCover[] {
  if (kind === "manga") return ["manga"];
  if (kind === "ebook") return ["books"];
  if (format.startsWith("seanime")) return coversOfFormat(format);
  const named = types.map((type) => type.toLowerCase());
  const anime = named.some((type) => type.includes("anime"));
  const video = named.some((type) => /movie|series|tv|show|cartoon|drama|documentary/.test(type));
  const live = named.some((type) => type === "live" || type === "channel");
  const covers: AddonCover[] = [
    ...(video || (!anime && !live) ? (["video"] as const) : []),
    ...(anime ? (["anime"] as const) : []),
    ...(live ? (["live"] as const) : []),
  ];
  return covers;
}

export function familyOfFormat(format: string): AddonFamily {
  if (format.startsWith("seanime")) return "seanime";
  if (format === "provider-script") return "script";
  if (format === "android-extension") return "android";
  if (format === "sora" || format === "aidoku" || format === "mangayomi" || format === "lnreader")
    return format;
  return "harbor";
}

/** A Stremio manifest says what it answers for; a name or a tag is only a hint. */
export function coversOfManifest(manifest: unknown): AddonCover[] {
  const m = object(manifest);
  if (!m) return [];
  const resources = (Array.isArray(m.resources) ? m.resources : []).map((r) =>
    typeof r === "string" ? r : (text(object(r)?.name) ?? ""),
  );
  const catalogs = rowsOf(m.catalogs);
  const types = unique(
    [
      ...(Array.isArray(m.types) ? m.types : []),
      ...rowsOf(m.resources).flatMap((r) => (Array.isArray(r.types) ? r.types : [])),
      ...catalogs.map((c) => c.type),
    ]
      .filter((t): t is string => typeof t === "string")
      .map((t) => t.toLowerCase()),
  );
  const prefixes = Array.isArray(m.idPrefixes) ? m.idPrefixes.map(String) : [];
  const words = [m.name, m.id].filter((w) => typeof w === "string").join(" ");
  const plays = resources.some((r) => r === "stream" || r === "catalog" || r === "meta");
  const covers: AddonCover[] = [];
  const onlyAnime =
    prefixes.length > 0 && prefixes.every((p) => /^(kitsu|mal|anidb|anilist)/.test(p));
  if (plays && !onlyAnime && types.some((t) => t === "movie" || t === "series"))
    covers.push("video");
  if (plays && (onlyAnime || types.some((t) => t.includes("anime")) || /\banime\b/i.test(words)))
    covers.push("anime");
  if (resources.includes("subtitles")) covers.push("subtitles");
  if (types.some((t) => t === "tv" || t === "channel")) covers.push("live");
  if (plays && /\bsports?\b|\bfootball\b|\bnba\b|\bnfl\b|\bformula ?1\b/i.test(words))
    covers.push("sports");
  return covers;
}

function fromEntries(
  entries: AddonEntry[],
  url: string,
  json: unknown,
  goesTo: PluginKind,
  family: AddonFamily,
): LinkFound {
  const runs = entries.filter((entry) => !entry.problem);
  if (!runs.length) throw new LinkError("cannot-run");
  const box = object(json);
  const alone =
    entries.length === 1 && !!box && !Array.isArray(box.modules) && !Array.isArray(box.plugins);
  const one = runs.length === 1 ? runs[0] : null;
  return {
    family,
    goesTo,
    url,
    name: alone ? runs[0].name : (text(box?.name, 120) ?? one?.name ?? nameFrom(url)),
    icon: one?.icon ?? linkFrom(box?.icon, url),
    description: one?.description ?? text(box?.description, 300),
    author: one?.author ?? text(box?.author, 120),
    covers: unique(
      runs.flatMap((entry) =>
        entry.format === "sora"
          ? coversOfPlugin("stream", "sora", entry.animeOnly ? ["anime"] : entry.types)
          : coversOfFormat(entry.format),
      ),
    ),
    entries: runs.map(({ name, icon }) => ({ name, icon })),
    lists: [],
    isList: !alone,
  };
}

function plain(
  family: AddonFamily,
  goesTo: LinkFound["goesTo"],
  covers: AddonCover[],
  box: Row | null,
  rows: Row[],
  url: string,
  lists: string[] = [],
): LinkFound {
  const entries = rows.flatMap((row): LinkEntry[] => {
    const name = text(row.name, 120);
    return name ? [{ name, icon: linkFrom(row.icon ?? row.iconUrl ?? row.logo, url) }] : [];
  });
  return {
    family,
    goesTo,
    url,
    name: text(box?.name, 120) ?? (entries.length === 1 ? entries[0].name : nameFrom(url)),
    icon:
      linkFrom(box?.icon ?? box?.iconUrl, url) ??
      (entries.length === 1 ? entries[0].icon : undefined),
    description: text(box?.description, 300),
    author: text(box?.author, 120),
    covers,
    entries,
    lists,
    isList: true,
  };
}

const runsMangayomi = (row: Row): boolean => {
  const language = String(row.sourceCodeLanguage ?? "").toLowerCase();
  const isManga = typeof row.itemType === "number" ? row.itemType === 0 : row.isManga !== false;
  return (
    isManga &&
    (language
      ? ["1", "js", "javascript"].includes(language)
      : !/\.dart(?:[?#]|$)/i.test(text(row.sourceCodeUrl ?? row.pkgPath) ?? ""))
  );
};

/** Works out what a link leads to from the JSON it answered with, in the same order the plugin
 * layer does, so what is shown is what gets added. Throws a LinkError for anything else. */
export function readAddonJson(json: unknown, url: string): LinkFound {
  const box = object(json);
  const list = rowsOf(json);

  const novels = parseLnreaderListing(json);
  if (novels.length) return fromEntries(novels, url, json, "ebook", "lnreader");

  const lists = seanimeRepoUrls(json);
  if (lists.length) return plain("seanime", "stream", [], box, [], url, lists);

  const foreign = foreignListing(json, url);
  if (foreign)
    return fromEntries(
      foreign,
      url,
      json,
      "stream",
      foreign[0].format === "sora" ? "sora" : "seanime",
    );

  if (looksLikeAndroidExtensionRepo(box ?? {}, json)) {
    const more = Array.isArray(box?.pluginLists)
      ? box.pluginLists.filter((l): l is string => typeof l === "string")
      : [];
    return plain("android", "stream", ["video"], box, box ? rowsOf(box.plugins) : list, url, more);
  }

  if (
    box &&
    (looksLikeStremioAddon(box) || (text(box.id) && text(box.name) && Array.isArray(box.catalogs)))
  )
    return {
      family: "stremio",
      goesTo: "stremio",
      url,
      name: text(box.name, 120) ?? nameFrom(url),
      icon: linkFrom(box.logo, url),
      description: text(box.description, 300),
      covers: coversOfManifest(box),
      entries: [],
      lists: [],
      isList: false,
    };

  if (box && Array.isArray(box.scrapers))
    return plain("script", "stream", ["video"], box, rowsOf(box.scrapers), url);
  if (list.some((row) => "filename" in row))
    return plain("script", "stream", ["video"], null, list, url);

  const books = parseHarborEbookListing(json, url);
  if (books.length) return fromEntries(books, url, json, "ebook", "harbor");

  // A Grayjay plugin names its script, which none of the lists below do.
  if (box && text(box.scriptUrl)) {
    try {
      const read = parseListing(json, url);
      if (read.kind === "config")
        return {
          family: "grayjay",
          goesTo: "site",
          url,
          name: read.config.name,
          icon: read.config.icon || undefined,
          description: read.config.description || undefined,
          author: read.config.author || undefined,
          covers: ["sites"],
          entries: [],
          lists: [],
          isList: false,
        };
    } catch {
      throw new LinkError("unknown");
    }
  }

  if (box && Array.isArray(box.plugins)) {
    const rows = rowsOf(box.plugins).filter((row) => text(row.entry));
    const type = text(box.type);
    if (rows.length) {
      if (type === "manga") return plain("harbor", "manga", ["manga"], box, rows, url);
      if (type === "stream") return plain("harbor", "stream", ["video"], box, rows, url);
      return plain("harbor", "ask", [], box, rows, url);
    }
  }

  const rows = list.length ? list : rowsOf(box?.sources ?? box?.mangayomiSources);
  if (rows.some((row) => typeof row.apk === "string" && "pkg" in row)) throw new LinkError("mihon");

  const aidoku = parseAidokuListing(json, url);
  if (aidoku.length) return fromEntries(aidoku, url, json, "manga", "aidoku");

  const mangayomi = rows.filter(
    (row) =>
      !!text(row.sourceCodeUrl) ||
      typeof row.pkgPath === "string" ||
      row.sourceCodeLanguage != null ||
      (typeof row.typeSource === "string" && typeof row.baseUrl === "string"),
  );
  if (mangayomi.length) {
    const runs = mangayomi.filter(runsMangayomi);
    if (!runs.length) throw new LinkError("cannot-run");
    return plain("mangayomi", "manga", ["manga"], box, runs, url);
  }

  if (rows.some((row) => "contentRating" in row || "intents" in row))
    throw new LinkError("paperback");

  const sites = rowsOf(list.length ? list : (box?.sources ?? box?.plugins ?? box?.configs)).filter(
    (row) =>
      /config[^/]*\.json(?:[?#]|$)/i.test(text(row.configUrl ?? row.sourceUrl ?? row.url) ?? ""),
  );
  if (sites.length) {
    try {
      const read = parseListing(json, url);
      if (read.kind === "list" && read.entries.length)
        return {
          ...plain("grayjay", "site-list", ["sites"], box, [], url),
          entries: read.entries.map((e) => ({
            name: e.name,
            icon: e.icon || undefined,
            link: e.configUrl,
          })),
        };
    } catch {
      /* not a list of sites after all */
    }
  }
  throw new LinkError("unknown");
}
