// What Pier Server keeps on its own disk: videos, books and manga chapters. The server has the one
// list, so nothing of it goes into the browser's storage; this page only holds a copy to draw from.
import { callServer, serverCan } from "./info";
import type { ServerNotice } from "./socket";

export type SavedItem = {
  id: string;
  kind: "video" | "ebook" | "manga";
  metaId: string;
  title: string;
  subtitle: string | null;
  poster: string | null;
  hasPoster: boolean;
  season: number | null;
  episode: number | null;
  streamLabel: string | null;
  status: "queued" | "downloading" | "paused" | "done" | "error";
  receivedBytes: number;
  totalBytes: number | null;
  ratio: number;
  bytesPerSec: number;
  etaSeconds: number | null;
  error: string | null;
  startedAt: number;
  doneAt: number | null;
  url: string | null;
  format: "epub" | "pdf" | "cbz" | "txt" | "mobi" | "azw3" | "fb2" | null;
  author: string | null;
  mangaId: string | null;
  chapterId: string | null;
  chapter: string | null;
  done: number;
  total: number;
  extra: unknown;
};

export type SavedRequest = {
  kind: SavedItem["kind"];
  metaId: string;
  title: string;
  subtitle?: string | null;
  poster?: string | null;
  posterHeaders?: Record<string, string>;
  season?: number | null;
  episode?: number | null;
  streamLabel?: string | null;
  extra?: unknown;
  url?: string;
  headers?: Record<string, string>;
  addon?: boolean;
  format?: SavedItem["format"];
  author?: string | null;
  mangaId?: string;
  chapterId?: string;
  chapter?: string | null;
  /** null: this page sends the picture itself, because it has to be put together first. */
  pages?: ({ url: string; headers?: Record<string, string> } | null)[];
};

type Overview = { items: SavedItem[]; limitBytes: number; usedBytes: number; freeBytes: number };

const SCHEME = "saved://";
const items = new Map<string, SavedItem>();
const listeners = new Set<() => void>();
let space = { limitBytes: 0, usedBytes: 0, freeBytes: 0 };
let asked = 0;

export const savesOnServer = (): boolean => serverCan("saved");
export const isSavedUrl = (url: string | null | undefined): boolean => !!url?.startsWith(SCHEME);
export const savedUrl = (id: string): string => `${SCHEME}${id}`;

const folder = (id: string) => `/files/saved/${encodeURIComponent(id)}`;
export const savedPageUrl = (id: string, page: number): string => `${folder(id)}/page/${page}`;

/** The cover on the server when there is one, so it also shows without the internet. */
export function savedPoster(item: SavedItem): string | null {
  return item.hasPoster ? `${folder(item.id)}/poster` : item.poster;
}

/** The address of a whole file, from its "saved://<id>" name. */
export function savedFileAddress(url: string, download = false): string {
  return `${folder(url.slice(SCHEME.length))}/file${download ? "?download=1" : ""}`;
}

/** Lets the browser save a file of the server on this device. */
export function downloadToDevice(address: string): void {
  const link = document.createElement("a");
  link.href = address;
  link.download = "";
  document.body.append(link);
  link.click();
  link.remove();
}

export const savedItems = (): SavedItem[] => [...items.values()];
export const savedById = (id: string): SavedItem | undefined => items.get(id);
export const savedSpace = () => space;

export function subscribeSaved(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const tell = () => listeners.forEach((listener) => listener());

function put(item: SavedItem): void {
  items.set(item.id, item);
  tell();
}

export async function refreshSaved(): Promise<void> {
  const turn = ++asked;
  const now = await callServer<Overview>("/api/saved").catch(() => null);
  if (!now || turn !== asked) return;
  space = { limitBytes: now.limitBytes, usedBytes: now.usedBytes, freeBytes: now.freeBytes };
  items.clear();
  for (const item of now.items) items.set(item.id, item);
  tell();
}

export async function addSaved(request: SavedRequest): Promise<SavedItem> {
  const item = await callServer<SavedItem>("/api/saved/add", request);
  put(item);
  return item;
}

export async function changeSaved(
  what: "pause" | "resume" | "remove",
  ids: string[],
): Promise<void> {
  if (!ids.length) return;
  try {
    await callServer(`/api/saved/${what}`, { ids });
  } finally {
    await refreshSaved();
  }
}

/** Sends bytes that were made in this page: a book, or a picture that came in pieces. */
export async function sendSaved(
  id: string,
  part: "file" | "poster" | `page/${number}`,
  bytes: Uint8Array,
  signal?: AbortSignal,
): Promise<void> {
  const answer = await window.fetch(`/api/saved/${encodeURIComponent(id)}/${part}`, {
    method: "PUT",
    headers: { "x-harbor": "1", "content-type": "application/octet-stream" },
    body: new Uint8Array(bytes).buffer as ArrayBuffer,
    signal,
  });
  if (answer.ok) return;
  const value = (await answer.json().catch(() => ({}))) as { error?: string };
  throw new Error(value.error || "The server did not answer.");
}

if (savesOnServer()) {
  window.addEventListener("harbor:server-saved", (event) => {
    const notice = (event as CustomEvent<ServerNotice>).detail;
    const item = notice.item as SavedItem | undefined;
    if (notice.event === "changed" || !item) void refreshSaved();
    else put(item);
  });
  void refreshSaved();
}
