import { alertDialog, confirmDialog } from "@/lib/dialog";
import { harborServer } from "@/lib/server/info";
import { ServerSublingStorage } from "@/lib/server/subling-storage";
import { openUrl } from "@/lib/window";
import {
  abortFetch,
  detectLanguage,
  loadStorage,
  macEars,
  saveStorage,
  sublingFetch,
  type FetchRequest,
} from "./native";
import { setSublingLanguagesFrom, withLanguages, type SublingLanguages } from "./languages";
import { sublingSlot } from "./owner";
import { openSublingPage } from "./pages";
import { SublingStorage, type StorageArea, type StorageChanges } from "./storage";
import { sublingTheme, type SublingTheme } from "./theme";

/**
 * Runs Subling's own code inside Harbor. Its pages (public/subling) load in same-origin frames:
 * the engine (translation, dictionaries, words, cards, GitHub sync), the overlay over the player,
 * and the pages of the Subling section. `ios/shim.js` gives each the extension APIs and sends the
 * requests here, as it does to Swift in Subling's own apps.
 */

export type FrameKind = "engine" | "page" | "content";

type Shim = {
  dispatch(message: string, sender: string): Promise<string>;
  changed(area: StorageArea, changes: StorageChanges): void;
  call(op: string, data?: object): Promise<unknown>;
};
export type SublingWindow = Window & {
  __slShim?: Shim;
  __slTheme?: () => void;
  __slMpv?: { recv(message: object): unknown };
  __slHarbor?: {
    chrome(next: object): void;
    status(): OverlayStatus;
    wants(key: KeyPress): boolean;
    key(key: KeyPress): boolean;
  };
  SL?: {
    LangSheet?: { open(options: object): void };
    Palette?: { open(options: object): void };
    sync?: { link?(given: { token: string }): Promise<{ login: string }> };
  };
};

/** A key as Subling reads it. */
export type KeyPress = Pick<KeyboardEvent, "key" | "code" | "shiftKey" | "altKey">;

export type OverlayStatus = {
  /** Draws a line of subtitles. */
  showing: boolean;
  /** A card, menu or sheet, which the next click anywhere closes. */
  open: boolean;
  /** The list of lines beside the picture. */
  panel: boolean;
  learning: string;
  native: string;
};

/** The player under the overlay. */
export type PlayerPort = {
  title: string;
  capture(): Promise<string>;
  handle(op: string, message: Record<string, unknown>): Promise<unknown>;
  listen(language: string, asked: boolean, tell: (message: object) => void): () => void;
  /** May Subling offer to make subtitles when a video has none? */
  offersMade(): boolean;
};

type Request = { op: string; area?: StorageArea; keys?: string[] | null } & Record<string, unknown>;

const SENDER_ID = "io.github.dynnx.subling.app";
const NO_ANSWER = '{"has":false}';
const ENGINE_WAIT_MS = 20_000;
const answered = (reply: string | null): reply is string => !!reply?.startsWith('{"has":true');

const frames = new Map<SublingWindow, FrameKind>();
const pageListeners = new Set<(page: SublingWindow) => void>();
let port: PlayerPort | null = null;
let engineReady: () => void;
let engine = new Promise<void>((resolve) => (engineReady = resolve));

const tellFrames = (area: StorageArea, changes: StorageChanges) => {
  for (const [frame] of live()) frame.__slShim?.changed(area, changes);
  if (area === "sync" && changes.settings) setSublingLanguagesFrom(changes.settings.newValue);
  if (area === "local") tellWatchers(Object.keys(changes));
};
const tellWatchers = (keys: string[] | null) => {
  for (const watcher of storageWatchers) watcher(keys);
};
const storageWatchers = new Set<(keys: string[] | null) => void>();
const onServer = harborServer() ? new ServerSublingStorage(tellFrames) : null;

/** The profile whose store is open, null for the main one. Saved into until another is opened. */
let slot: string | null = null;
let lastSave: Promise<void> = Promise.resolve();
const storage =
  onServer ??
  new SublingStorage(tellFrames, {
    load: async () => {
      await lastSave.catch(() => {});
      slot = sublingSlot();
      return await loadStorage(slot);
    },
    save: (text) => (lastSave = saveStorage(text, slot)),
  });

const savedSettings = (): unknown =>
  (JSON.parse(storage.read("sync", ["settings"])) as { settings?: unknown }).settings;

/** Reads which languages were chosen in Subling, before anything plays. */
export async function readSublingLanguages(): Promise<void> {
  await storage.ready();
  setSublingLanguagesFrom(savedSettings());
}

/** Chooses them from Pier's own pages. Subling's open pages and its sync hear of it as usual. */
export async function chooseSublingLanguages(next: SublingLanguages | null): Promise<void> {
  await storage.ready();
  storage.write("sync", { settings: JSON.stringify(withLanguages(savedSettings(), next)) });
}

function* live(kind?: FrameKind): Generator<[SublingWindow, FrameKind]> {
  for (const entry of frames) {
    if (entry[0].closed) frames.delete(entry[0]);
    else if (!kind || entry[1] === kind) yield entry;
  }
}

async function dispatch(frame: SublingWindow, message: string, sender: string) {
  try {
    return (await frame.__slShim?.dispatch(message, sender)) ?? null;
  } catch {
    return null;
  }
}

async function engineFrame(): Promise<SublingWindow | null> {
  await Promise.race([engine, new Promise((resolve) => setTimeout(resolve, ENGINE_WAIT_MS))]);
  for (const [frame] of live("engine")) return frame;
  return null;
}

function tab() {
  for (const [frame] of live("content")) {
    return {
      id: 1,
      index: 0,
      windowId: 1,
      active: true,
      highlighted: true,
      pinned: false,
      incognito: false,
      url: frame.location.href,
      title: port?.title ?? "",
      status: "complete",
      lastAccessed: Date.now(),
    };
  }
  return null;
}

function senderOf(kind: FrameKind, frame: SublingWindow): string {
  return JSON.stringify({
    id: SENDER_ID,
    url: frame.location.href,
    origin: frame.location.origin,
    ...(kind === "content" ? { frameId: 0, tab: tab() } : {}),
  });
}

/** runtime.sendMessage: the engine first, unless it sent it, then the open pages. */
async function route(kind: FrameKind, from: SublingWindow, message: string): Promise<string> {
  const sender = senderOf(kind, from);
  if (kind !== "engine") {
    const frame = await engineFrame();
    const reply = frame && (await dispatch(frame, message, sender));
    if (answered(reply)) return reply;
  }
  for (const [page] of live("page")) {
    if (page === from) continue;
    const reply = await dispatch(page, message, sender);
    if (answered(reply)) return reply;
  }
  return NO_ANSWER;
}

async function toOverlay(message: string, sender: string): Promise<string> {
  for (const [frame] of live("content"))
    return (await dispatch(frame, message, sender)) ?? NO_ANSWER;
  return NO_ANSWER;
}

function openPage(address: string): void {
  const url = new URL(address, location.href);
  if (url.host !== location.host && /^https?:$/.test(url.protocol)) openUrl(url.href);
  else if (url.pathname.startsWith("/subling/")) {
    openSublingPage(url.pathname.slice("/subling/".length) + url.hash);
  }
}

async function request(
  kind: FrameKind,
  frame: SublingWindow,
  body: string,
): Promise<string | undefined> {
  frames.set(frame, kind);
  const r = JSON.parse(body) as Request;
  const area = r.area ?? "local";
  if (r.op.startsWith("storage.")) {
    const { document } = frame;
    await storage.ready();
    // A page on its way out must not mix the last profile's words into the next one's.
    if (leaving.has(document)) throw new Error("Another profile is open.");
  }
  switch (r.op) {
    case "storage.get":
      return storage.read(area, r.keys ?? null);
    case "storage.set":
      storage.write(area, r.items as Record<string, string>);
      return;
    case "storage.remove":
      storage.remove(area, r.keys ?? []);
      return;
    case "storage.clear":
      storage.remove(area, storage.keys(area));
      return;
    case "storage.keys":
      return JSON.stringify(storage.keys(area));
    case "runtime.sendMessage":
      return await route(kind, frame, r.msg as string);
    case "tabs.query":
      return JSON.stringify([tab()].filter(Boolean));
    case "tabs.get":
      return JSON.stringify(r.tabId === 1 ? tab() : null);
    case "tabs.create":
    case "tabs.update": {
      const { url } = (r.props ?? {}) as { url?: string };
      if (url) openPage(url);
      return JSON.stringify(tab() ?? { id: 1 });
    }
    case "tabs.sendMessage":
      return await toOverlay(r.msg as string, senderOf(kind, frame));
    case "tabs.capture":
      if (!port) throw new Error("Nothing is playing.");
      return JSON.stringify(await port.capture());
    case "fetch":
      try {
        return JSON.stringify(await sublingFetch(r as unknown as FetchRequest));
      } catch (error) {
        return JSON.stringify({ error: String(error) });
      }
    case "fetch.abort":
      abortFetch(r.id as string);
      return;
    case "i18n.detect":
      return JSON.stringify(await detectLanguage(String(r.text ?? "")));
    case "engine.ready":
      if (kind === "engine") engineReady();
      return;
    case "app.event":
      if (kind === "page" && r.name === "tab") openPage("/subling/cards/cards.html");
      return;
    case "tabs.reload":
    case "hello":
      return;
    default:
      throw new Error(`Not available in Pier: ${r.op}`);
  }
}

const bridge = {
  request,
  async player(_frame: SublingWindow, message: Record<string, unknown>) {
    if (message.op === "home") return openPage("/subling/home/home.html");
    return await port?.handle(String(message.op), message);
  },
  openExternal: (url: string) => openUrl(url),
  ask: async (text: string, alertOnly: boolean): Promise<boolean> => {
    if (!alertOnly) return await confirmDialog(text);
    await alertDialog(text);
    return true;
  },
  made: {
    /** Can this computer turn sound into text at all? */
    available: async () => !!(await macEars.check("en")).ok,
    offers: () => port?.offersMade() ?? false,
    listen: (language: string, asked: boolean, tell: (message: object) => void) =>
      port?.listen(language, asked, tell) ?? null,
  },
  theme: (): SublingTheme => sublingTheme(),
  navigated(page: SublingWindow) {
    shareWebFonts(page.document);
    for (const listener of pageListeners) listener(page);
  },
};

/** Pier's web fonts in a Subling page, so its titles can use Studio's lettering. */
function shareWebFonts(page: Document): void {
  for (const link of document.querySelectorAll<HTMLLinkElement>(
    'link[rel="stylesheet"][href^="https://"]',
  )) {
    if (!/fontshare|fonts\.googleapis/.test(link.href)) continue;
    if ([...page.querySelectorAll<HTMLLinkElement>("link")].some((l) => l.href === link.href)) {
      continue;
    }
    const copy = page.createElement("link");
    copy.rel = "stylesheet";
    copy.href = link.href;
    page.head?.append(copy);
  }
}

let installed = false;
/** Before the first Subling frame loads. */
export function installSublingHost(): void {
  if (installed) return;
  installed = true;
  Object.defineProperty(window, "__sublingHost", { value: bridge });
  if (onServer) followServer(onServer);
  else {
    window.addEventListener("pagehide", () => void storage.flush());
    window.addEventListener("harbor:active-profile-changed", followProfile);
  }
  new MutationObserver(() => {
    for (const [page] of live("page")) page.__slTheme?.();
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: [
      "style",
      "data-theme-mode",
      "data-theme-layout",
      "data-living-color",
      "class",
    ],
  });
}

/** The server version: words changed elsewhere come in, and each profile has its own. */
function followServer(saved: ServerSublingStorage): void {
  window.addEventListener("pagehide", () => saved.leave());
  window.addEventListener("harbor:server-subling", () => void saved.news());
  window.addEventListener("harbor:active-profile-changed", async () => {
    if (!(await saved.profileChanged().catch(() => false))) return;
    void readSublingLanguages().catch(() => {});
    engineClosed();
    for (const [frame] of live()) frame.location.reload();
  });
}

const leaving = new WeakSet<Document>();
let following: Promise<void> = Promise.resolve();

/** In the app, once one profile has the main store to itself (owner.ts). */
function followProfile(): void {
  following = following
    .then(async () => {
      if (sublingSlot() === slot) return;
      await storage.reopen();
      void readSublingLanguages().catch(() => {});
      engineClosed();
      for (const [frame] of live()) {
        leaving.add(frame.document);
        frame.location.reload();
      }
      tellWatchers(null);
    })
    .catch((error) => console.warn("[subling] the profile's words could not be opened", error));
}

/** Values of Subling's own storage, for the account (account.ts). */
export async function sublingValues(keys: string[]): Promise<Record<string, unknown>> {
  await storage.ready();
  return JSON.parse(storage.read("local", keys)) as Record<string, unknown>;
}

export async function setSublingValues(values: Record<string, unknown>): Promise<void> {
  await storage.ready();
  storage.write(
    "local",
    Object.fromEntries(Object.entries(values).map(([key, value]) => [key, JSON.stringify(value)])),
  );
}

/** Told which values changed, or null when another profile's store was opened. */
export function watchSublingValues(watcher: (keys: string[] | null) => void): () => void {
  storageWatchers.add(watcher);
  return () => storageWatchers.delete(watcher);
}

/** Gives the other profiles, which shared these words until now, a copy of their own. */
export async function copySublingWords(profiles: string[], leaveOut: string[]): Promise<void> {
  await storage.ready();
  for (const profile of profiles)
    if ((await loadStorage(profile)) === null) await saveStorage(storage.text(leaveOut), profile);
}

/** Signs Subling in with a token of the Pier account (public/subling/host/link.js). */
export async function linkSubling(token: string): Promise<void> {
  const frame = await engineFrame();
  const link = frame?.SL?.sync?.link;
  if (!link) throw new Error("Subling did not answer");
  let stop = () => {};
  // A frame that is gone never answers.
  const gone = new Promise<never>((_, refuse) => {
    stop = watchSublingValues((keys) => {
      if (!keys) refuse(new Error("Another profile is open."));
    });
  });
  await Promise.race([link({ token }), gone]).finally(stop);
}

export function engineClosed(): void {
  engine = new Promise<void>((resolve) => (engineReady = resolve));
}

export function connectPlayer(next: PlayerPort): () => void {
  port = next;
  return () => {
    if (port === next) port = null;
  };
}

/** Told when a page of the Subling section shows another address. */
export function onSublingPage(listener: (page: SublingWindow) => void): () => void {
  pageListeners.add(listener);
  return () => pageListeners.delete(listener);
}

/** Asks Subling's background, as its own pages do. */
export async function askSubling<T>(message: object): Promise<T> {
  const frame = await engineFrame();
  const sender = JSON.stringify({ id: SENDER_ID, url: location.href });
  const reply = frame && (await dispatch(frame, JSON.stringify(message), sender));
  if (!answered(reply)) throw new Error("Subling did not answer");
  const { value } = JSON.parse(reply) as { value: { ok: boolean; data: T; error?: string } };
  if (!value?.ok) throw new Error(value?.error ?? "Subling could not do that");
  return value.data;
}
