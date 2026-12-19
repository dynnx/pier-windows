// The app's calls to other sites go through the server over one connection: the browser's own
// rules about other sites don't apply there, and neither does its limit of six calls at once.
import { type AddonFetch, callServer, toSignIn } from "./info";
import type { PageRemote } from "./phone-remote";
import type { Change } from "./storage";

type Job = {
  id: number;
  header: Record<string, unknown>;
  body: Uint8Array;
  repeatable: boolean;
  head?: (message: Head) => void;
  fail: (error: Error) => void;
  stream?: ReadableStreamDefaultController<Uint8Array>;
};
type Head = { status: number; headers: [string, string][] | Record<string, string>; url: string };

export type ServerNotice = {
  t: "saved" | "recordings";
  /** "changed" means: read the list again. The others bring the one thing that moved. */
  event: "progress" | "done" | "error" | "changed";
  item?: unknown;
  session?: unknown;
};

const SIGNED_OUT = 4401;

export class ServerSocket {
  private ws: WebSocket | null = null;
  private jobs = new Map<number, Job>();
  private nextId = 1;
  private tries = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private page: string;
  private ticket: string;
  onHello: (rev: number) => void = () => {};
  onChange: (change: Change) => void = () => {};
  /** The iPhone remote; see phone-remote.ts. */
  remote: PageRemote = {
    send: (message) => {
      if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
    },
    hear: () => {},
  };

  /** Subling's words changed in another page (subling-storage.ts asks what). */
  onSubling: () => void = () => {};

  /** Something the server saves or records moved on. */
  onNotice: (notice: ServerNotice) => void = () => {};

  constructor(page: string, ticket: string) {
    this.page = page;
    this.ticket = ticket;
  }

  connect(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    const scheme = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(
      `${scheme}://${location.host}/api/socket?page=${encodeURIComponent(this.page)}`,
      ["harbor", this.ticket],
    );
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    ws.onopen = () => {
      this.tries = 0;
      for (const job of this.jobs.values()) this.send(job);
    };
    ws.onmessage = (event) => this.read(event.data);
    ws.onclose = (event) => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (event.code === SIGNED_OUT) return toSignIn();
      // What had no answer yet is asked again, if asking twice does no harm.
      for (const job of [...this.jobs.values()])
        if (!job.repeatable || job.stream || this.tries > 3) this.drop(job, offline());
      this.tries += 1;
      this.timer = setTimeout(() => void this.again(), Math.min(15_000, 250 * 2 ** this.tries));
    };
  }

  /** Tries at once, for a laptop that just woke up. */
  wake(): void {
    if (this.ws || this.timer === undefined) return;
    this.connect();
  }

  private async again(): Promise<void> {
    this.timer = undefined;
    // A refused connection says nothing about why, so ask first: the sign-in may be over.
    const session = await callServer<{ state: string }>("/api/session").catch(() => null);
    if (session && session.state !== "in") return toSignIn();
    if (!this.ws) this.connect();
  }

  private send(job: Job): void {
    const header = new TextEncoder().encode(JSON.stringify(job.header));
    const message = new Uint8Array(4 + header.length + job.body.length);
    new DataView(message.buffer).setUint32(0, header.length);
    message.set(header, 4);
    message.set(job.body, 4 + header.length);
    this.ws?.send(message);
  }

  private drop(job: Job, error: Error): void {
    this.jobs.delete(job.id);
    if (job.stream) job.stream.error(error);
    else job.fail(error);
  }

  private read(data: string | ArrayBuffer): void {
    if (typeof data !== "string") {
      const job = this.jobs.get(new DataView(data).getUint32(0));
      job?.stream?.enqueue(new Uint8Array(data, 4));
      return;
    }
    const message = JSON.parse(data);
    if (message.t === "hello") {
      this.remote.hear({ t: "remote-hello" });
      return this.onHello(message.rev);
    }
    if (message.t.startsWith("remote")) return this.remote.hear(message);
    if (message.t === "change") return this.onChange(message);
    if (message.t === "subling") return this.onSubling();
    if (message.t === "saved" || message.t === "recordings") return this.onNotice(message);
    const job = this.jobs.get(message.id);
    if (!job) return;
    if (message.t === "head") job.head?.(message);
    else if (message.t === "end") {
      this.jobs.delete(job.id);
      job.stream?.close();
    } else if (message.t === "error") {
      if (message.blocked) console.warn(`[harbor-server] ${message.message}`);
      const error = new TypeError(message.message);
      this.drop(job, message.blocked ? Object.assign(error, { blocked: true }) : error);
    }
  }

  async fetch(request: {
    url: string;
    method: string;
    headers: Record<string, string>;
    body: Uint8Array;
    redirect: RequestRedirect;
    signal: AbortSignal | null | undefined;
    /** Never ask a second time, not even when the connection broke before the answer. */
    once?: boolean;
    /** Set for a call an add-on makes: only public addresses, and never more than this. */
    addon?: { limit: number; timeout: number };
    onHead?: (head: Head) => void;
  }): Promise<Response> {
    const { url, method, headers, body, redirect, signal, once, addon, onHead } = request;
    if (signal?.aborted) throw stopped(signal);
    const id = this.nextId++;
    return new Promise<Response>((resolve, reject) => {
      const stop = () => {
        if (!this.jobs.has(id)) return;
        if (this.ws?.readyState === WebSocket.OPEN)
          this.ws.send(JSON.stringify({ t: "cancel", id }));
        this.drop(job, stopped(signal!));
      };
      const job: Job = {
        id,
        header: { id, url, method, headers, redirect, addon },
        body,
        repeatable: !once && (method === "GET" || method === "HEAD"),
        fail: (error) => {
          signal?.removeEventListener("abort", stop);
          reject(error);
        },
      };
      job.head = (head) => {
        onHead?.(head);
        if (redirect === "error" && head.status >= 300 && head.status < 400 && head.status !== 304)
          return this.drop(job, new TypeError("The site sent the call somewhere else."));
        const stream = new ReadableStream<Uint8Array>({
          start: (controller) => {
            job.stream = controller;
          },
          cancel: () => {
            if (!this.jobs.delete(id)) return;
            if (this.ws?.readyState === WebSocket.OPEN)
              this.ws.send(JSON.stringify({ t: "cancel", id }));
          },
        });
        const empty = method === "HEAD" || [204, 205, 304].includes(head.status);
        const answer = new Response(empty ? null : stream, {
          status: head.status,
          headers: shownHeaders(head.headers),
        });
        if (head.url) {
          Object.defineProperty(answer, "url", { value: head.url });
          Object.defineProperty(answer, "redirected", { value: head.url !== url });
          answer.headers.set("x-harbor-final-url", head.url);
        }
        resolve(answer);
      };
      signal?.addEventListener("abort", stop, { once: true });
      this.jobs.set(id, job);
      if (this.ws?.readyState === WebSocket.OPEN) this.send(job);
      else this.wake();
    });
  }
}

/** A browser keeps cookies out of an answer, and several of them are no valid header either. */
function shownHeaders(given: Head["headers"]): Headers {
  const list = Array.isArray(given) ? given : Object.entries(given);
  return new Headers(list.filter(([name]) => name.toLowerCase() !== "set-cookie"));
}

/** What add-ons use. Their code runs shut off from every network, so the page asks for them. */
export function addonFetch(socket: ServerSocket): AddonFetch {
  return async (asked) => {
    const method = (asked.method || "GET").toUpperCase();
    // The server stops in time as well. This one also ends a call the server never got.
    const stop = AbortSignal.timeout(asked.timeoutMs + 5_000);
    let head: Head | undefined;
    const answer = await socket.fetch({
      url: asked.url,
      method,
      headers: asked.headers ?? {},
      body:
        asked.body == null || method === "GET" || method === "HEAD"
          ? new Uint8Array()
          : new Uint8Array(await new Response(asked.body).arrayBuffer()),
      redirect: asked.redirect ?? "follow",
      signal: asked.signal ? AbortSignal.any([asked.signal, stop]) : stop,
      addon: { limit: asked.limit, timeout: asked.timeoutMs },
      onHead: (value) => {
        head = value;
      },
    });
    const bytes = new Uint8Array(await answer.arrayBuffer());
    const list = head ? (Array.isArray(head.headers) ? head.headers : Object.entries(head.headers)) : [];
    return {
      status: answer.status,
      ok: answer.ok,
      headers: Object.fromEntries(list.map(([name, value]) => [name.toLowerCase(), value])),
      url: head?.url || asked.url,
      bytes,
    };
  };
}

const offline = () => new TypeError("The server can't be reached.");
const stopped = (signal: AbortSignal) =>
  signal.reason ?? new DOMException("The call was stopped.", "AbortError");
