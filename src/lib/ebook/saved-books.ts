import { useSyncExternalStore } from "react";
import { roomInside } from "@/lib/download/tv-room";
import { isOffline } from "@/lib/offline-mode";
import { safeFetchBytes } from "@/lib/safe-fetch";
import type { EBook } from "./api";
import {
  sourceEBookChapters,
  sourceEBookContent,
  type EBookChapter,
  type EBookChapterContent,
} from "./providers";

// Books kept on a television to read without a connection: the words of every
// chapter, and its pictures. Saving goes on while another page is open, and a
// book that was cut short goes on where it stopped when it is saved again.

export type SavedBook = {
  id: string;
  book: EBook;
  chapters: EBookChapter[];
  /** Chapters in hand. The book is saved once this is all of them. */
  done: number;
  savedAt: number;
};

export type BookSaving = { status: "none" | "saving" | "saved" | "failed"; done: number; total: number };

const NAME = "harbor-saved-books";
const NONE: BookSaving = { status: "none", done: 0, total: 0 };
const EMPTY: SavedBook[] = [];

const listeners = new Set<() => void>();
const running = new Map<string, AbortController>();
const failed = new Set<string>();
const states = new Map<string, BookSaving>();
const held = new Map<string, SavedBook>();
let whole: SavedBook[] = EMPTY;
let opened: Promise<IDBDatabase> | null = null;
let read: Promise<void> | null = null;

const textKey = (bookId: string, chapterId: string) => `${bookId}\n${chapterId}`;

export const isWhole = (saved: SavedBook) =>
  saved.chapters.length > 0 && saved.done >= saved.chapters.length;

/** How far a book is, from what is kept and what is going on. */
export function bookSaving(
  saved: SavedBook | undefined,
  busy: boolean,
  wentWrong: boolean,
): BookSaving {
  const total = saved?.chapters.length ?? 0;
  const done = saved?.done ?? 0;
  if (saved && isWhole(saved)) return { status: "saved", done, total };
  if (busy) return { status: "saving", done, total };
  return wentWrong ? { status: "failed", done, total } : NONE;
}

function changed(id: string): void {
  states.set(id, bookSaving(held.get(id), running.has(id), failed.has(id)));
  whole = [...held.values()].filter(isWhole).sort((a, b) => b.savedAt - a.savedAt);
  for (const one of listeners) one();
}

function open(): Promise<IDBDatabase> {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const ask = indexedDB.open(NAME, 1);
    ask.onupgradeneeded = () => {
      ask.result.createObjectStore("books", { keyPath: "id" });
      ask.result.createObjectStore("texts");
    };
    ask.onsuccess = () => resolve(ask.result);
    ask.onerror = () => reject(ask.error ?? new Error("storage"));
  }).catch((error: unknown) => {
    opened = null;
    throw error;
  });
  return opened;
}

async function ask<T>(
  stores: string[],
  mode: IDBTransactionMode,
  work: (job: IDBTransaction) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const job = db.transaction(stores, mode);
    const request = work(job);
    job.oncomplete = () => resolve(request ? request.result : undefined);
    job.onerror = () => reject(job.error ?? new Error("storage"));
    job.onabort = () => reject(job.error ?? new Error("storage"));
  });
}

function load(): Promise<void> {
  read ??= ask<SavedBook[]>(["books"], "readonly", (job) => job.objectStore("books").getAll())
    .then((list) => {
      for (const one of list ?? []) {
        held.set(one.id, one);
        changed(one.id);
      }
    })
    .catch(() => {
      read = null;
    });
  return read;
}

const asData = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("picture"));
    reader.readAsDataURL(blob);
  });

/** A picture as part of the book. One that can't be had keeps its address. */
async function keepPicture(src: string, headers?: Record<string, string>): Promise<string> {
  if (!/^https?:/i.test(src)) return src;
  try {
    const answer = await safeFetchBytes(src, { headers });
    if (!answer.ok) return src;
    const blob = await answer.blob();
    return blob.type.startsWith("image/") ? await asData(blob) : src;
  } catch {
    return src;
  }
}

async function keepChapter(content: EBookChapterContent): Promise<EBookChapterContent> {
  if (!content.images?.length) return content;
  const images: string[] = [];
  for (const src of content.images) images.push(await keepPicture(src, content.imageHeaders));
  return { ...content, images };
}

/** Saves a whole book. Pressed again after a stop it only fetches what is missing. */
export function saveBook(book: EBook, chapters: EBookChapter[]): void {
  const { id } = book;
  if (running.has(id) || chapters.length === 0) return;
  const stop = new AbortController();
  running.set(id, stop);
  failed.delete(id);
  changed(id);
  void (async () => {
    await load();
    const { books: _copies, ...alone } = book;
    const saved: SavedBook = {
      id,
      book: { ...alone, cover: book.cover ? await keepPicture(book.cover) : book.cover },
      chapters,
      done: 0,
      savedAt: Date.now(),
    };
    for (const chapter of chapters) {
      if (stop.signal.aborted) return;
      const key = textKey(id, chapter.id);
      const there = await ask<number>(["texts"], "readonly", (job) =>
        job.objectStore("texts").count(key),
      );
      let content: EBookChapterContent | null = null;
      if (!there) {
        if (!(await roomInside())) throw new Error("storage-full");
        content = await keepChapter(await sourceEBookContent(id, chapter.id, chapter.title));
      }
      if (stop.signal.aborted) return;
      const next = { ...saved, done: saved.done + 1 };
      await ask(["books", "texts"], "readwrite", (job) => {
        if (content) job.objectStore("texts").put(content, key);
        job.objectStore("books").put(next);
      });
      // Taken out while the last chapter was being written.
      if (stop.signal.aborted) return;
      saved.done = next.done;
      held.set(id, next);
      changed(id);
    }
  })()
    .catch(() => {
      if (!stop.signal.aborted) failed.add(id);
    })
    .finally(() => {
      if (running.get(id) === stop) running.delete(id);
      if (stop.signal.aborted && !running.has(id)) void wipe(id);
      changed(id);
    });
}

async function wipe(id: string): Promise<void> {
  held.delete(id);
  failed.delete(id);
  changed(id);
  await ask(["books", "texts"], "readwrite", (job) => {
    job.objectStore("books").delete(id);
    job.objectStore("texts").delete(IDBKeyRange.bound(`${id}\n`, `${id}\n\uffff`));
  }).catch(() => undefined);
}

/** Takes a book off the television, or stops saving it. */
export function removeSavedBook(id: string): void {
  const busy = running.get(id);
  if (!busy) return void wipe(id);
  // What it was still writing is cleared away once it has stopped.
  running.delete(id);
  held.delete(id);
  busy.abort();
  changed(id);
}

const subscribe = (one: () => void) => {
  listeners.add(one);
  void load();
  return () => listeners.delete(one);
};

/** The saved books, newest first. */
export function useSavedBooks(): SavedBook[] {
  return useSyncExternalStore(
    subscribe,
    () => whole,
    () => EMPTY,
  );
}

export function useBookSaving(id: string): BookSaving {
  return useSyncExternalStore(
    subscribe,
    () => states.get(id) ?? NONE,
    () => NONE,
  );
}

/** A book's chapters: from the source, or what is kept when it can't be reached. */
export async function bookChapters(id: string): Promise<EBookChapter[]> {
  await load();
  const saved = held.get(id);
  const kept = saved && isWhole(saved) ? saved.chapters : null;
  if (kept && isOffline()) return kept;
  try {
    const list = await sourceEBookChapters(id);
    return list.length || !kept ? list : kept;
  } catch (error) {
    if (kept) return kept;
    throw error;
  }
}

/** A chapter to read: the kept one first, it opens at once. */
export async function bookContent(
  id: string,
  chapterId: string,
  title: string,
): Promise<EBookChapterContent> {
  const kept = await ask<EBookChapterContent>(["texts"], "readonly", (job) =>
    job.objectStore("texts").get(textKey(id, chapterId)),
  ).catch(() => undefined);
  return kept ?? sourceEBookContent(id, chapterId, title);
}
