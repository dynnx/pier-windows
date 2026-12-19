// Manga chapters kept on Pier Server. The server fetches the pages and has the one list; this only
// puts that list in the shape the manga screens already draw.
import { chapterPages } from "@/lib/manga/api";
import { isSuwayomiServerUrl } from "@/lib/manga/sources/suwayomi/auth-registry";
import {
  addSaved,
  changeSaved,
  savedItems,
  savedPageUrl,
  savedPoster,
  savesOnServer,
  sendSaved,
  subscribeSaved,
  type SavedItem,
} from "@/lib/server/saved";
import type {
  MangaDownloadBatchRec,
  MangaDownloadChapterItem,
  MangaDownloadGroup,
  MangaDownloadInfo,
  MangaDownloadRec,
} from "@/lib/manga-downloads";
import { pageHeadersFor } from "./plugins/adapter";
import { hasPageWork } from "./plugins/page-work";

export const chaptersOnServer = savesOnServer;
export const subscribeServerChapters = subscribeSaved;

const IDLE: MangaDownloadRec = { status: "idle", done: 0, total: 0, files: [] };
const records = new WeakMap<SavedItem, MangaDownloadRec>();
/** Chapters this page is working on before, or while, the server has them. */
const sending = new Map<string, { rec: MangaDownloadRec; job: Promise<boolean>; stop: AbortController }>();
const refused = new Map<string, MangaDownloadRec>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

export function onServerChapterWork(listener: () => void): void {
  listeners.add(listener);
}

const chapters = (): SavedItem[] =>
  savedItems().filter((item) => item.kind === "manga" && !!item.chapterId);
const find = (chapterId: string) => chapters().find((item) => item.chapterId === chapterId);

const numberOf = (chapter: string | null | undefined) =>
  chapter == null ? NaN : parseFloat(chapter);

function recordOf(item: SavedItem): MangaDownloadRec {
  let rec = records.get(item);
  if (!rec) {
    rec = {
      status: item.status === "queued" ? "downloading" : item.status,
      done: item.done,
      total: item.total,
      files: [],
      mangaId: item.mangaId ?? item.metaId,
      title: item.title,
      cover: savedPoster(item) ?? undefined,
      chapter: item.chapter,
      num: numberOf(item.chapter),
    };
    records.set(item, rec);
  }
  return rec;
}

export function serverChapter(chapterId: string): MangaDownloadRec {
  const item = find(chapterId);
  if (item) return recordOf(item);
  return sending.get(chapterId)?.rec ?? refused.get(chapterId) ?? IDLE;
}

export function serverChapterPages(chapterId: string): string[] | null {
  const item = find(chapterId);
  if (!item || item.status !== "done" || item.total <= 0) return null;
  return Array.from(
    { length: item.total },
    (_, page) => new URL(savedPageUrl(item.id, page), location.origin).href,
  );
}

export function serverChapterGroups(which: "done" | "active"): MangaDownloadGroup[] {
  const groups = new Map<string, MangaDownloadGroup>();
  const put = (chapterId: string, rec: MangaDownloadRec) => {
    if ((rec.status === "done") !== (which === "done")) return;
    const key = rec.mangaId ?? "manga";
    let group = groups.get(key);
    if (!group) {
      group = { key, title: rec.title || "Manga", cover: rec.cover, chapters: [] };
      groups.set(key, group);
    }
    group.cover ??= rec.cover;
    const entry: MangaDownloadChapterItem = {
      chapterId,
      label: rec.chapter == null ? "Oneshot" : `Chapter ${rec.chapter}`,
      chapterRaw: rec.chapter,
      pages: rec.done,
      files: rec.files,
      num: rec.num ?? NaN,
    };
    if (which === "active") entry.rec = rec;
    group.chapters.push(entry);
  };
  const known = new Set<string>();
  for (const item of chapters()) {
    known.add(item.chapterId!);
    put(item.chapterId!, recordOf(item));
  }
  for (const [id, { rec }] of sending) if (!known.has(id)) put(id, rec);
  for (const [id, rec] of refused) if (!known.has(id) && !sending.has(id)) put(id, rec);
  const order = (num: number) => (Number.isFinite(num) ? num : Infinity);
  const out = [...groups.values()];
  for (const group of out)
    group.chapters.sort((a, b) => order(a.num) - order(b.num) || a.label.localeCompare(b.label));
  return out.sort((a, b) => a.title.localeCompare(b.title));
}

export const serverChapterCount = (): number =>
  chapters().filter((item) => item.status === "done").length;

/** Hands a chapter to the server. True once the server has all it needs from this page. */
export function saveChapterOnServer(
  mangaId: string,
  chapterId: string,
  info?: MangaDownloadInfo,
): Promise<boolean> {
  const running = sending.get(chapterId);
  if (running) return running.job;
  if (find(chapterId)?.status === "done") return Promise.resolve(true);
  const stop = new AbortController();
  const rec: MangaDownloadRec = {
    ...IDLE,
    status: "downloading",
    mangaId,
    title: info?.title,
    cover: info?.cover,
    chapter: info?.chapter ?? null,
    num: numberOf(info?.chapter),
  };
  const job = send(mangaId, chapterId, info, stop.signal)
    .catch((error) => {
      if (!stop.signal.aborted) {
        console.error("[manga-download] chapter failed", chapterId, error);
        refused.set(chapterId, { ...rec, status: "error" });
      }
      return false;
    })
    .finally(() => {
      sending.delete(chapterId);
      tell();
    });
  refused.delete(chapterId);
  sending.set(chapterId, { rec, job, stop });
  tell();
  return job;
}

async function send(
  mangaId: string,
  chapterId: string,
  info: MangaDownloadInfo | undefined,
  signal: AbortSignal,
): Promise<boolean> {
  const before = find(chapterId);
  const urls = await chapterPages(chapterId, Boolean(before));
  signal.throwIfAborted();
  if (!urls.length || urls.some((url) => !/^https?:\/\//i.test(url)))
    throw new Error("This chapter has no pages to save.");
  // Pictures an add-on puts together, or that need this page's sign-in, can't be fetched by the server.
  const own = (url: string) => hasPageWork(url) || isSuwayomiServerUrl(url);
  // A chapter that stopped half way has the old addresses, which may have run out.
  if (before?.status === "error") await changeSaved("remove", [before.id]);
  signal.throwIfAborted();
  const item = await addSaved({
    kind: "manga",
    metaId: mangaId,
    mangaId,
    chapterId,
    chapter: info?.chapter ?? null,
    title: info?.title || before?.title || "Manga",
    poster: info?.cover ?? before?.poster ?? null,
    pages: urls.map((url) => (own(url) ? null : { url, headers: pageHeadersFor(url) })),
  });
  if (signal.aborted) {
    await changeSaved("remove", [item.id]);
    return false;
  }
  if (item.status === "paused") await changeSaved("resume", [item.id]);
  const mine = urls.flatMap((url, page) => (own(url) ? [{ url, page }] : []));
  if (!mine.length) return true;
  const { chapterImageBlob } = await import("@/views/manga/manga-reader/chapter-image-cache");
  for (const { url, page } of mine) {
    signal.throwIfAborted();
    const blob = await chapterImageBlob(url, pageHeadersFor(url), { priority: "near" });
    await sendSaved(item.id, `page/${page}`, new Uint8Array(await blob.arrayBuffer()), signal);
  }
  return true;
}

export function changeServerChapters(
  what: "pause" | "resume" | "remove",
  chapterIds: string[],
): void {
  const wanted = new Set(chapterIds);
  if (what === "remove")
    for (const id of wanted) {
      sending.get(id)?.stop.abort();
      refused.delete(id);
    }
  const ids = chapters()
    .filter((item) => wanted.has(item.chapterId!))
    .filter((item) =>
      what === "pause"
        ? item.status === "queued" || item.status === "downloading"
        : what === "resume"
          ? item.status === "paused"
          : true,
    )
    .map((item) => item.id);
  if (ids.length) void changeSaved(what, ids).catch((error) => console.warn("[saved]", error));
  else tell();
}

const NO_BATCH: MangaDownloadBatchRec = { status: "idle", done: 0, total: 0, failed: 0 };
type Batch = { ids: string[]; adding: boolean; paused: boolean; wake: (() => void) | null };
const batches = new Map<string, Batch>();

export function serverBatch(mangaId: string): MangaDownloadBatchRec {
  const batch = batches.get(mangaId);
  if (!batch) return NO_BATCH;
  const states = batch.ids.map((id) => serverChapter(id).status);
  const done = states.filter((state) => state === "done").length;
  const failed = states.filter((state) => state === "error").length;
  const busy = batch.adding || states.some((state) => state === "downloading");
  const status = batch.paused
    ? "paused"
    : busy
      ? "downloading"
      : states.includes("paused")
        ? "paused"
        : failed
          ? "error"
          : "done";
  return { status, done, total: batch.ids.length, failed };
}

/** Gives the server every chapter in turn. It carries on with them when this page closes. */
export async function saveChaptersOnServer(
  mangaId: string,
  items: { chapterId: string; info?: MangaDownloadInfo }[],
): Promise<void> {
  if (batches.get(mangaId)?.adding) return;
  const pending = items.filter((item) => {
    const { status } = serverChapter(item.chapterId);
    return status === "idle" || status === "error";
  });
  const batch: Batch = {
    ids: pending.map((item) => item.chapterId),
    adding: true,
    paused: false,
    wake: null,
  };
  batches.set(mangaId, batch);
  tell();
  try {
    for (const item of pending) {
      if (batch.paused) await new Promise<void>((resolve) => (batch.wake = resolve));
      await saveChapterOnServer(mangaId, item.chapterId, item.info);
    }
  } finally {
    batch.adding = false;
    tell();
  }
}

export function pauseServerBatch(mangaId: string, paused: boolean): void {
  const batch = batches.get(mangaId);
  if (!batch) return;
  batch.paused = paused;
  if (!paused) {
    batch.wake?.();
    batch.wake = null;
  }
  changeServerChapters(paused ? "pause" : "resume", batch.ids);
  tell();
}
