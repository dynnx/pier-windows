// The first script of the server version (`vite build --mode server`). It brings what is saved on
// the server, puts the storage and the network of the server in place, and then starts the app.
import { clipboardForHttp } from "./clipboard";
import { serverFetch } from "./fetch";
import { idsForHttp } from "./ids";
import { serverImages } from "./image";
import { callServer, type ServerCan } from "./info";
import { addonFetch, ServerSocket } from "./socket";
import { asLocalStorage, ServerStorage, type Items } from "./storage";

type State = {
  rev: number;
  items: Items;
  ticket: string;
  version: string;
  ffmpeg: boolean;
  can?: ServerCan;
};

let note: HTMLElement | null = null;

/** A line at the bottom of the page, for what the owner has to know. */
function tell(text: string | null): void {
  if (!text) {
    note?.remove();
    note = null;
    return;
  }
  if (!note) {
    note = document.createElement("div");
    note.setAttribute("role", "status");
    note.style.cssText =
      "position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483647;max-width:min(90vw,520px);padding:10px 16px;border-radius:12px;background:#1d1f26;color:#fff;font:500 14px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgb(0 0 0/.4)";
    document.body.append(note);
  }
  note.textContent = text;
}

/** YouTube refuses to play in a page that does not say where it is. */
function nameFrames(): void {
  const create = Document.prototype.createElement;
  Document.prototype.createElement = function (this: Document, name: string, options?: unknown) {
    const element = create.call(this, name, options as ElementCreationOptions);
    if (element instanceof HTMLIFrameElement)
      element.referrerPolicy = "strict-origin-when-cross-origin";
    return element;
  } as typeof create;
}

async function start(): Promise<void> {
  const state = await callServer<State>("/api/state");
  const page = crypto.getRandomValues(new Uint32Array(4)).join("-");
  window.__HARBOR_SERVER__ = {
    page,
    version: state.version,
    ffmpeg: state.ffmpeg,
    can: state.can,
  };

  const store = new ServerStorage(window.localStorage, page);
  store.fill(state.rev, state.items);
  const storage = asLocalStorage(store);
  Object.defineProperty(window, "localStorage", { value: storage, configurable: true });
  store.onTrouble = tell;
  store.onChange = (key, oldValue, newValue) => {
    const event = new StorageEvent("storage", { key, oldValue, newValue, url: location.href });
    Object.defineProperty(event, "storageArea", { value: storage });
    window.dispatchEvent(event);
  };

  const socket = new ServerSocket(page, state.ticket);
  socket.onChange = (change) => store.remote(change);
  socket.onSubling = () => window.dispatchEvent(new Event("harbor:server-subling"));
  socket.onNotice = (notice) =>
    window.dispatchEvent(new CustomEvent(`harbor:server-${notice.t}`, { detail: notice }));
  socket.onHello = async (rev) => {
    socket.onSubling();
    // What was saved or recorded while the line was down.
    socket.onNotice({ t: "saved", event: "changed" });
    socket.onNotice({ t: "recordings", event: "changed" });
    if (rev <= store.rev) return;
    const now = await callServer<State>("/api/state").catch(() => null);
    if (now) store.refill(now.rev, now.items);
  };
  socket.connect();
  const native = window.fetch.bind(window);
  window.fetch = serverFetch(native, socket);
  window.__HARBOR_SERVER__.addonFetch = addonFetch(socket);
  window.__HARBOR_SERVER__.remote = socket.remote;
  window.__HARBOR_SERVER__.images = serverImages(window.fetch.bind(window), addonFetch(socket));
  const { sendToGitHubWith } = await import("@/lib/cloud/send");
  sendToGitHubWith(serverFetch(native, socket, true));
  document.documentElement.dataset.inBrowser = "";
  nameFrames();
  idsForHttp();
  clipboardForHttp();

  window.addEventListener("pagehide", () => {
    store.closing = true;
    store.flush();
  });
  window.addEventListener("pageshow", () => {
    store.closing = false;
  });
  window.addEventListener("online", () => socket.wake());
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden) return void store.save();
    socket.wake();
    // The settings changed on another device while nobody looked at this page. The app reads them
    // when it starts, so start again, unless that would interrupt something.
    if (!store.settingsMoved || document.querySelector("video") || isTyping()) return;
    await store.save();
    location.reload();
  });

  await import("@/boot-artwork");
  await import("@/main");
}

function isTyping(): boolean {
  const at = document.activeElement;
  return at instanceof HTMLInputElement || at instanceof HTMLTextAreaElement;
}

start().catch((error) => {
  console.error("[harbor-server]", error);
  tell(
    error instanceof TypeError
      ? "The server can't be reached. Check that it is on, then reload this page."
      : `Pier could not start: ${(error as Error).message}`,
  );
});
