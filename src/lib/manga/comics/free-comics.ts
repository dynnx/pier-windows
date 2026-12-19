import { safeFetch } from "@/lib/safe-fetch";
import { MANGA_PAGE, type MangaChapter, type MangaProvider, type MangaSummary } from "../types";
import { FREE_COMICS_ID } from "./holds";

// Public domain comics of the 1940s and 50s from the Internet Archive.

export { FREE_COMICS_ID };
export const FREE_COMICS_NAME = "Free comics";
export const FREE_COMICS_ABOUT = "Public domain comics from the Internet Archive.";
export const FREE_COMICS_SITE = "https://archive.org";
export const FREE_COMICS_PAGE = 50;

/** Only these two: the general collections hold uploads nobody had the right to share. */
const COLLECTIONS = ["fawcett-comics", "ace-comics"];
const READ_MS = 40_000;
const ITEMS_KEPT = 60;
const ITEM_MS = 10 * 60_000;

type Json = Record<string, any>;
export type ArchiveItem = {
  server?: string;
  dir?: string;
  metadata?: Json;
  files?: Array<{ name?: string }>;
};

const first = (value: unknown): string | undefined => {
  const one = Array.isArray(value) ? value[0] : value;
  return one === undefined || one === null || one === "" ? undefined : String(one);
};

/** The most opened first, and no words for everything. Null when only symbols were typed. */
export function freeSearchAddress(words: string, page: number): string | null {
  const plain = (words.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(" ");
  if (!plain && words.trim()) return null;
  const query = new URLSearchParams([
    [
      "q",
      `collection:(${COLLECTIONS.join(" OR ")}) AND mediatype:texts${plain ? ` AND title:(${plain})` : ""}`,
    ],
    ["fl[]", "identifier"],
    ["fl[]", "title"],
    ["fl[]", "year"],
    ["sort[]", "downloads desc"],
    ["rows", String(FREE_COMICS_PAGE)],
    ["page", String(Math.max(1, page))],
    ["output", "json"],
  ]);
  return `${FREE_COMICS_SITE}/advancedsearch.php?${query}`;
}

export const freeCover = (identifier: string): string =>
  `${FREE_COMICS_SITE}/services/img/${encodeURIComponent(identifier)}`;

const yearOf = (value: unknown): number | undefined =>
  Number(/^\d{4}/.exec(first(value) ?? "")?.[0]) || undefined;

export function freeTitles(answer: Json): MangaSummary[] {
  const docs: Json[] = Array.isArray(answer?.response?.docs) ? answer.response.docs : [];
  return docs.flatMap((doc) =>
    typeof doc?.identifier === "string" && doc.identifier
      ? [
          {
            id: doc.identifier,
            title: first(doc.title) ?? doc.identifier,
            cover: freeCover(doc.identifier),
            year: yearOf(doc.year),
          },
        ]
      : [],
  );
}

const plainText = (html: string | undefined): string | undefined =>
  html
    ?.replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim() || undefined;

/** Whether the item is one of the two collections' own, whoever asked for it. */
const isFree = (item: ArchiveItem): boolean =>
  [item.metadata?.collection].flat().some((name) => COLLECTIONS.includes(String(name)));

export function freeDetail(identifier: string, item: ArchiveItem): MangaSummary | null {
  if (!isFree(item)) return null;
  const about = item.metadata!;
  return {
    id: identifier,
    title: first(about.title) ?? identifier,
    cover: freeCover(identifier),
    year: yearOf(about.year) ?? yearOf(about.date),
    description: plainText(first(about.description)),
  };
}

/** A chapter here is its title's identifier with the issue behind it: the page list needs both. */
export const freeChapterId = (identifier: string, issue: string): string =>
  `${identifier}~${issue}`;

export function splitFreeChapter(id: string): { identifier: string; issue: string } | null {
  const at = id.indexOf("~");
  return at > 0 && at < id.length - 1
    ? { identifier: id.slice(0, at), issue: id.slice(at + 1) }
    : null;
}

/** One item can hold a single comic or dozens. The archive's reader opens each with scan data. */
export function freeChapters(identifier: string, item: ArchiveItem): MangaChapter[] {
  if (!isFree(item)) return [];
  const issues = [
    ...new Set(
      (item.files ?? []).flatMap(({ name }) => {
        const found = /^([\s\S]+)(?:_scandata\.xml|_page_numbers\.json)$/.exec(name ?? "");
        return found ? [found[1]] : [];
      }),
    ),
  ].sort((a, b) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" }));
  const words = (path: string) => path.split(/[_\- ]+/).filter(Boolean).join(" ");
  const names = issues.map((issue) => words(issue.split("/").at(-1) ?? "") || issue);
  return issues.map((issue, at) => ({
    id: freeChapterId(identifier, issue),
    chapter: null,
    title:
      issues.length === 1
        ? (first(item.metadata?.title) ?? names[at])
        : // Two folders can each have a file of the same name.
          names.filter((name) => name === names[at]).length > 1
          ? words(issue.replaceAll("/", " "))
          : names[at],
    pages: 0,
    language: "en",
  }));
}

/** The server an item is on can change, so this is worked out anew each time a comic opens. */
export function freePagesAddress(
  identifier: string,
  issue: string,
  item: ArchiveItem,
): string | null {
  const { server, dir } = item;
  if (!server || !dir || !isFree(item) || !/^[a-z0-9.-]+\.archive\.org$/.test(server)) return null;
  const query = Object.entries({
    id: identifier,
    itemPath: dir,
    server,
    format: "json",
    subPrefix: issue,
  })
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
    .join("&");
  return `https://${server}/BookReader/BookReaderJSIA.php?${query}`;
}

export function freePages(answer: Json): string[] {
  const spreads: unknown = answer?.data?.brOptions?.data;
  return (Array.isArray(spreads) ? spreads.flat() : []).flatMap((page: Json | null) => {
    if (typeof page?.uri !== "string" || !page.uri.startsWith("https://")) return [];
    // The smallest picture that is still a thousand points wide.
    const scale = [4, 2].find((by) => (Number(page.width) || 0) / by >= 1000) ?? 1;
    return [`${page.uri}&scale=${scale}&rotate=0`];
  });
}

async function read(address: string): Promise<Json> {
  const response = await safeFetch(address, { signal: AbortSignal.timeout(READ_MS) });
  if (!response.ok) throw new Error(`The Internet Archive answered with HTTP ${response.status}`);
  const answer = (await response.json()) as unknown;
  return answer && typeof answer === "object" ? (answer as Json) : {};
}

const items = new Map<string, { at: number; item: Promise<ArchiveItem> }>();

function itemOf(identifier: string, refresh = false): Promise<ArchiveItem> {
  const held = items.get(identifier);
  if (held && !refresh && Date.now() - held.at < ITEM_MS) return held.item;
  const item = read(`${FREE_COMICS_SITE}/metadata/${encodeURIComponent(identifier)}`);
  items.delete(identifier);
  items.set(identifier, { at: Date.now(), item });
  if (items.size > ITEMS_KEPT) items.delete(items.keys().next().value!);
  item.catch(() => items.delete(identifier));
  return item;
}

const search = async (words: string, offset: number): Promise<MangaSummary[]> => {
  // The app counts in pages of its own size.
  const address = freeSearchAddress(words, Math.floor(offset / MANGA_PAGE) + 1);
  return address ? freeTitles(await read(address)) : [];
};

export const freeComicsProvider: MangaProvider = {
  id: FREE_COMICS_ID,
  name: FREE_COMICS_NAME,
  requestTimeoutMs: READ_MS,
  popular: (offset) => search("", offset),
  search,
  detail: async (id) => freeDetail(id, await itemOf(id)),
  chapters: async (id, opts) => freeChapters(id, await itemOf(id, opts?.refresh)),
  pageUrls: async (chapterId) => {
    const at = splitFreeChapter(chapterId);
    if (!at) return [];
    const address = freePagesAddress(at.identifier, at.issue, await itemOf(at.identifier));
    return address ? freePages(await read(address)) : [];
  },
};
