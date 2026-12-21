import { invoke } from "@tauri-apps/api/core";
import { exists, mkdir } from "@tauri-apps/plugin-fs";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { useSyncExternalStore } from "react";
import type { Meta } from "@/lib/cinemeta";
import type { PlayEpisode, PlayerStreamRef } from "@/lib/view";
import { confirmAction } from "@/lib/confirm-action";
import { t } from "@/lib/i18n/translate";
import { agreeToDownload, directAllowedFor, neverWithoutDebrid } from "@/lib/torrent/direct-gate";
import { pickCompletedTorrentDownload } from "./completed-torrent-match";
import { avoidReservedName, buildDefaultFilename, sanitizeName } from "./filename";
import { startDownload, type DownloadHandle } from "./video-download";
import { isAndroidTv, isWindowsDesktop } from "@/lib/platform";
import { nextInQueue, plainProblem, type DownloadWait } from "./tv-queue";
import { prepareTorrentDownload } from "./tv-torrent";
import {
  addSaved,
  changeSaved,
  downloadToDevice,
  isSavedUrl,
  savedFileAddress,
  savedItems,
  savesOnServer,
  subscribeSaved,
} from "@/lib/server/saved";
import { streamNeeds } from "@/lib/server/streams";
import { fromSaved, type SavedExtra } from "./saved-download";
import {
  localEngineStreamRef,
  pauseTorrentUsage,
  releaseTorrentUsage,
  retainTorrentUsage,
  torrentEnginePause,
  torrentEngineSelectSet,
} from "@/lib/torrent/local-engine";

export type DownloadItem = {
  id: string;
  metaId: string;
  title: string;
  subtitle: string | null;
  poster: string | null;
  season: number | null;
  episode: number | null;
  streamLabel: string | null;
  /** How the file is fetched: a debrid slug ("rd", "tb"…), "p2p" for the built-in torrent
   * client or "direct" for a plain link. Missing on downloads saved before this was kept. */
  via?: string | null;
  /** Online release identity retained for automatic next-episode matching offline. */
  sourceRef?: PlayerStreamRef | null;
  url: string;
  torrentInfoHash?: string | null;
  torrentFileIdx?: number | null;
  path: string;
  /** Title folder chosen by automatic download organization. */
  organizedFolder?: string | null;
  status: "downloading" | "paused" | "done" | "error" | "canceled" | "interrupted";
  /** Set only by explicit cancellation, not network/engine AbortErrors. */
  canceledAt?: number;
  receivedBytes: number;
  totalBytes: number | null;
  ratio: number;
  bytesPerSec: number;
  error: string | null;
  startedAt: number;
  kind?: "video" | "ebook";
  format?: "epub" | "pdf";
  author?: string | null;
  publishedYear?: number | null;
  summary?: string | null;
  phaseLabel?: string | null;
  etaSeconds?: number | null;
  canPause?: boolean;
  /** Headers stay in memory; this flag prevents an incomplete restart after relaunch. */
  requiresHeaders?: boolean;
  /** Only on a TV: what a "downloading" item is waiting for, null while it moves. */
  waiting?: DownloadWait | null;
  /** Only on a TV, where a download goes on by itself after a restart. */
  headers?: Record<string, string>;
  trackers?: string[];
  /** Subtitles were looked for once this was saved. */
  subtitlesTried?: boolean;
};

export type ManagedDownloadProgress = {
  receivedBytes: number;
  totalBytes: number | null;
  ratio: number;
  bytesPerSec: number;
  etaSeconds?: number | null;
  label?: string | null;
};

type ManagedDownloadRunner = (
  signal: AbortSignal,
  onProgress: (progress: ManagedDownloadProgress) => void,
) => Promise<void>;

export type ManagedDownloadArgs = {
  metaId: string;
  title: string;
  subtitle?: string | null;
  poster?: string | null;
  path: string;
  format: "epub" | "pdf";
  author?: string | null;
  publishedYear?: number | null;
  summary?: string | null;
  /** The row goes when this is done, because the server then has a row of its own for it. */
  endsOnServer?: boolean;
  run: ManagedDownloadRunner;
};

type EnqueueArgs = {
  meta: Meta;
  episode?: PlayEpisode;
  streamLabel?: string | null;
  /** See `DownloadItem.via`. */
  via?: string | null;
  sourceRef?: PlayerStreamRef | null;
  url: string;
  headers?: Record<string, string> | null;
  /** Where the torrent engine finds others, to pick a torrent up again after a restart. */
  trackers?: string[];
  destinationPath?: string | null;
  /** A folder that replaces the download location setting for this download. */
  directory?: string | null;
};

// See tv-queue.ts for how a TV saves.
const ON_TV = isAndroidTv();

const items = new Map<string, DownloadItem>();
const handles = new Map<string, DownloadHandle>();
const completions = new Map<string, Promise<void>>();
const requestHeaders = new Map<string, Record<string, string>>();
const speed = new Map<string, { bytes: number; at: number }>();
const managedControllers = new Map<string, AbortController>();
const managedRunners = new Map<string, ManagedDownloadRunner>();
const removing = new Set<string>();
const sessionSources = new Set<string>();
const listeners = new Set<() => void>();

let snapshot: DownloadItem[] = [];

const PERSIST_KEY = "harbor.downloads.v1";

/** On Pier Server the files are on the server, and so is the list of them. */
const isSaved = (item: DownloadItem | undefined): boolean => isSavedUrl(item?.path);

/** What the button that shows a finished file says. */
export const SHOW_FILE_LABEL = savesOnServer() ? "Download to this device" : "Show in folder";

function writeItems(next: DownloadItem[]) {
  const durable = next.map((d) => ({ ...d, bytesPerSec: 0 }));
  localStorage.setItem(PERSIST_KEY, JSON.stringify(durable));
}

function persist() {
  if (savesOnServer()) return;
  try {
    writeItems([...items.values()]);
  } catch {
    /* ignore */
  }
}

function rebuild() {
  snapshot = [...items.values()].sort((a, b) => b.startedAt - a.startedAt);
  persist();
  listeners.forEach((l) => l());
}

function hydrate() {
  try {
    const raw = localStorage.getItem(PERSIST_KEY);
    if (!raw) return;
    const arr = JSON.parse(raw) as DownloadItem[];
    if (!Array.isArray(arr)) return;
    for (const d of arr) {
      if (!d || typeof d.id !== "string" || typeof d.path !== "string") continue;
      const stopped = d.status === "downloading" || d.status === "paused";
      if (ON_TV && stopped && d.kind !== "ebook") {
        items.set(d.id, {
          ...d,
          waiting: d.status === "downloading" ? "queue" : null,
          bytesPerSec: 0,
        });
        if (d.headers) requestHeaders.set(d.id, d.headers);
        continue;
      }
      const status = stopped ? "interrupted" : d.status;
      items.set(d.id, { ...d, status, bytesPerSec: 0 });
    }
    snapshot = [...items.values()].sort((a, b) => b.startedAt - a.startedAt);
  } catch {
    /* ignore */
  }
}

function followServer() {
  for (const [id, item] of items) if (isSaved(item)) items.delete(id);
  for (const saved of savedItems())
    if (saved.kind !== "manga") items.set(saved.id, fromSaved(saved));
  rebuild();
}

if (savesOnServer()) {
  subscribeSaved(followServer);
  followServer();
} else hydrate();

function patch(id: string, next: Partial<DownloadItem>) {
  const cur = items.get(id);
  if (!cur) return;
  items.set(id, { ...cur, ...next });
  rebuild();
}

function sep(): string {
  return isWindowsDesktop() ? "\\" : "/";
}

async function resolveDir(): Promise<string> {
  try {
    const raw = localStorage.getItem("harbor.settings");
    const fromSettings = raw
      ? (JSON.parse(raw) as { downloadDir?: string }).downloadDir?.trim()
      : "";
    if (fromSettings) return fromSettings;
  } catch {
    /* fall through to system default */
  }
  return invoke<string>("harbor_download_dir");
}

async function pathTaken(path: string): Promise<boolean> {
  for (const d of items.values()) if (d.path === path) return true;
  try {
    return await fileThere(path);
  } catch {
    return false;
  }
}

// The file plugin may not look at a TV's USB stick; Pier's own command may.
async function fileThere(path: string): Promise<boolean> {
  return ON_TV ? (await inspectFile(path)).exists : exists(path);
}

async function uniquePath(path: string): Promise<string> {
  if (!(await pathTaken(path))) return path;
  const s = sep();
  const slash = path.lastIndexOf(s);
  const dir = slash >= 0 ? path.slice(0, slash + 1) : "";
  const file = slash >= 0 ? path.slice(slash + 1) : path;
  const dot = file.lastIndexOf(".");
  const stem = dot > 0 ? file.slice(0, dot) : file;
  const ext = dot > 0 ? file.slice(dot) : "";
  for (let i = 2; i < 1000; i++) {
    const candidate = `${dir}${stem} (${i})${ext}`;
    if (!(await pathTaken(candidate))) return candidate;
  }
  return path;
}

function randomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}${Math.floor(performance.now()).toString(36)}`;
}

// P2P engine downloads read from a shared torrent via /stream/<hash>/<idx>.
// Keep that torrent selecting exactly the files that still have an active
// download; when none are left, pause it so it stops pulling the rest of a pack.
function reconcileEngineSelection(hash: string): void {
  const wanted = new Set<number>();
  for (const d of items.values()) {
    if (d.status !== "downloading" || d.waiting === "queue") continue;
    const ref = localEngineStreamRef(d.url);
    if (ref && ref.infoHash.toLowerCase() === hash) wanted.add(ref.fileIdx);
  }
  if (wanted.size === 0) void torrentEnginePause(hash);
  else void torrentEngineSelectSet(hash, [...wanted]);
}

function reconcileFromUrl(url: string): void {
  const ref = localEngineStreamRef(url);
  if (ref) reconcileEngineSelection(ref.infoHash.toLowerCase());
}

function torrentOwnerId(id: string): string {
  return `download:${id}`;
}

function retainDownloadTorrent(item: DownloadItem): void {
  const engine = downloadTorrentRef(item);
  if (engine) retainTorrentUsage(engine.infoHash, torrentOwnerId(item.id));
}

function releaseDownloadTorrent(item: DownloadItem): void {
  const engine = downloadTorrentRef(item);
  if (!engine) return;
  // The destination file is now authoritative. Remove the temporary engine
  // copy once no player or other intentional download is still using it.
  releaseTorrentUsage(engine.infoHash, torrentOwnerId(item.id), { deleteFiles: true });
}

function downloadTorrentRef(item: DownloadItem) {
  if (item.torrentInfoHash && item.torrentFileIdx != null) {
    return { infoHash: item.torrentInfoHash.toLowerCase(), fileIdx: item.torrentFileIdx };
  }
  return localEngineStreamRef(item.url);
}

/** The torrent a download reads from, if it reads from one. */
export function downloadTorrentHash(id: string): string | null {
  const item = items.get(id);
  return (item && downloadTorrentRef(item)?.infoHash) || null;
}

export async function completedTorrentDownloadFor(
  infoHash: string,
  fileIdx?: number,
  hint?: { season?: number | null; episode?: number | null },
): Promise<DownloadItem | null> {
  const match = pickCompletedTorrentDownload(
    items.values(),
    downloadTorrentRef,
    infoHash,
    fileIdx,
    hint,
  );
  if (!match || isSaved(match)) return match;
  return (await fileThere(match.path).catch(() => false)) ? match : null;
}

export async function completedDownloadFor(
  metaId: string,
  season: number | null,
  episode: number | null,
): Promise<DownloadItem | null> {
  const candidates = [...items.values()]
    .filter((d) => {
      if (d.status !== "done" || d.metaId !== metaId) return false;
      if (season == null && episode == null) return d.season == null && d.episode == null;
      return d.season === season && d.episode === episode;
    })
    .sort((a, b) => b.startedAt - a.startedAt);
  for (const item of candidates) {
    if (isSaved(item) || (await fileThere(item.path).catch(() => false))) return item;
  }
  return null;
}

export function activeDownloadFor(
  metaId: string,
  season?: number | null,
  episode?: number | null,
): DownloadItem | null {
  for (const d of items.values()) {
    if (d.metaId !== metaId) continue;
    if (season != null && episode != null) {
      if (d.season !== season || d.episode !== episode) continue;
    } else if (d.season != null || d.episode != null) {
      continue;
    }
    return d;
  }
  return null;
}

const episodeLine = (meta: Meta, episode?: PlayEpisode): string | null =>
  episode
    ? `S${episode.imdbSeason ?? episode.season} · E${String(episode.imdbEpisode ?? episode.episode).padStart(2, "0")}${episode.name ? ` · ${episode.name}` : ""}`
    : (meta.releaseInfo ?? null);

async function saveOnServer(args: EnqueueArgs): Promise<string> {
  const { meta, episode, url } = args;
  if (isSavedUrl(url)) throw new Error("This is already saved on the server.");
  const torrent = localEngineStreamRef(url);
  const needs = streamNeeds(url);
  const extra: SavedExtra = {
    sourceRef: args.sourceRef ?? null,
    torrentInfoHash: torrent?.infoHash ?? null,
    torrentFileIdx: torrent?.fileIdx ?? null,
  };
  const saved = await addSaved({
    kind: "video",
    metaId: meta.id,
    title: meta.name ?? "Download",
    subtitle: episodeLine(meta, episode),
    poster: meta.poster ?? null,
    season: episode?.season ?? null,
    episode: episode?.episode ?? null,
    streamLabel: args.streamLabel ?? null,
    url,
    headers: args.headers ?? needs?.headers,
    addon: needs?.addon,
    extra,
  });
  return saved.id;
}

export async function enqueueDownload(args: EnqueueArgs): Promise<string> {
  const { meta, episode, streamLabel, url, headers, destinationPath } = args;
  if (savesOnServer()) return saveOnServer(args);
  const existing = [...items.values()].find(
    (item) =>
      item.metaId === meta.id &&
      item.url === url &&
      item.season === (episode?.season ?? null) &&
      item.episode === (episode?.episode ?? null) &&
      (item.status === "downloading" || item.status === "paused"),
  );
  if (existing) return existing.id;
  const torrentRef = localEngineStreamRef(url);
  let dir = "";
  let organizedFolder: string | null = null;
  if (!destinationPath) {
    dir = args.directory?.trim() || (await resolveDir());
    if (args.directory?.trim()) await mkdir(dir, { recursive: true }).catch(() => {});
    try {
      const raw = localStorage.getItem("harbor.settings");
      const settings = raw ? (JSON.parse(raw) as { downloadCreateFolders?: boolean }) : null;
      const folderName = avoidReservedName(sanitizeName(meta.name || "download"));
      if (settings?.downloadCreateFolders && dir && folderName) {
        dir = `${dir}${dir.endsWith(sep()) ? "" : sep()}${folderName}`;
        organizedFolder = dir;
        await mkdir(dir, { recursive: true }).catch(() => {});
      }
    } catch {}
  }
  const filename = buildDefaultFilename(meta, episode, url, streamLabel);
  const path =
    destinationPath ??
    (await uniquePath(dir ? `${dir}${dir.endsWith(sep()) ? "" : sep()}${filename}` : filename));
  if (ON_TV) dropFailed(meta.id, episode);
  const id = randomId();
  const item: DownloadItem = {
    id,
    metaId: meta.id,
    title: meta.name ?? "Download",
    subtitle: episodeLine(meta, episode),
    poster: meta.poster ?? null,
    season: episode?.season ?? null,
    episode: episode?.episode ?? null,
    streamLabel: streamLabel ?? null,
    via: args.via ?? (torrentRef ? "p2p" : null),
    sourceRef: args.sourceRef ? { ...args.sourceRef } : undefined,
    url,
    torrentInfoHash: torrentRef?.infoHash ?? null,
    torrentFileIdx: torrentRef?.fileIdx ?? null,
    path,
    organizedFolder,
    status: "downloading",
    receivedBytes: 0,
    totalBytes: null,
    ratio: 0,
    bytesPerSec: 0,
    error: null,
    startedAt: Date.now(),
    kind: "video",
    canPause: true,
    requiresHeaders: !!headers && Object.keys(headers).length > 0,
    ...(ON_TV && {
      waiting: "queue" as const,
      headers: headers ?? undefined,
      trackers: args.trackers,
    }),
  };
  items.set(id, item);
  sessionSources.add(id);
  if (headers && Object.keys(headers).length > 0) requestHeaders.set(id, headers);
  rebuild();

  if (ON_TV) runQueue();
  else beginDownload(id);
  return id;
}

/** Choosing a title again replaces the try that failed. */
function dropFailed(metaId: string, episode: PlayEpisode | undefined): void {
  for (const d of [...items.values()]) {
    if (d.metaId !== metaId || d.kind === "ebook") continue;
    if (d.season !== (episode?.season ?? null) || d.episode !== (episode?.episode ?? null))
      continue;
    if (d.status !== "error" && d.status !== "canceled" && d.status !== "interrupted") continue;
    void removeDownload(d.id).catch(() => {});
  }
}

let preparing = false;

/** Starts the next one when nothing else is being saved. */
function runQueue(): void {
  if (!ON_TV || preparing) return;
  for (const id of handles.keys()) if (items.get(id)?.kind !== "ebook") return;
  const next = nextInQueue(items.values());
  if (!next || removing.has(next.id)) return;
  preparing = true;
  void prepareOnTv(next)
    .then((ready) => {
      const current = items.get(next.id);
      if (!ready || current?.status !== "downloading" || removing.has(next.id)) return;
      beginDownload(next.id);
    })
    .finally(() => {
      preparing = false;
      if (handles.size === 0 && [...items.values()].some((d) => d.waiting === "queue")) {
        setTimeout(runQueue, 0);
      }
    });
}

// After a restart a torrent has to be added to the engine again, which may also
// listen on another port. A stick that is out is worth waiting for.
async function prepareOnTv(item: DownloadItem): Promise<boolean> {
  const slash = item.path.lastIndexOf("/");
  const folder = item.path.slice(0, slash) || "/";
  if (!(await invoke("storage_room", { path: folder }).catch(() => null))) {
    patch(item.id, { waiting: "storage" });
    return false;
  }
  const torrent = downloadTorrentRef(item);
  if (!torrent) return true;
  const answer = await prepareTorrentDownload(torrent, item.trackers ?? []);
  if (items.get(item.id)?.status !== "downloading") return false;
  if ("url" in answer) {
    patch(item.id, { url: answer.url });
    return true;
  }
  if (answer.problem === "wait") patch(item.id, { waiting: "network" });
  else patch(item.id, { status: "error", error: plainProblem(answer.problem), waiting: null });
  return false;
}

const TRY_AGAIN_MS = 60_000;

/** Goes on with what was left when Pier closed, and keeps trying what is stuck. */
export function startDownloadQueue(): () => void {
  if (!ON_TV) return () => {};
  runQueue();
  const timer = setInterval(runQueue, TRY_AGAIN_MS);
  window.addEventListener("online", runQueue);
  return () => {
    clearInterval(timer);
    window.removeEventListener("online", runQueue);
  };
}

export function markSubtitlesTried(id: string): void {
  if (items.has(id)) patch(id, { subtitlesTried: true });
}

/** A USB stick came or went. */
export function storageChanged(): void {
  runQueue();
}

export function enqueueManagedDownload(args: ManagedDownloadArgs): string {
  const existing = [...items.values()].find(
    (item) =>
      item.kind === "ebook" &&
      item.metaId === args.metaId &&
      item.format === args.format &&
      (item.status === "downloading" || item.status === "paused"),
  );
  if (existing) return existing.id;
  const id = randomId();
  items.set(id, {
    id,
    metaId: args.metaId,
    title: args.title,
    subtitle: args.subtitle ?? null,
    poster: args.poster ?? null,
    season: null,
    episode: null,
    streamLabel: args.format.toUpperCase(),
    url: `harbor-ebook://${encodeURIComponent(args.metaId)}/${args.format}`,
    path: args.path,
    status: "downloading",
    receivedBytes: 0,
    totalBytes: null,
    ratio: 0,
    bytesPerSec: 0,
    error: null,
    startedAt: Date.now(),
    kind: "ebook",
    format: args.format,
    author: args.author ?? null,
    publishedYear: args.publishedYear ?? null,
    summary: args.summary ?? null,
    phaseLabel: "Queued",
    etaSeconds: null,
    canPause: false,
  });
  managedRunners.set(id, args.run);
  rebuild();
  beginManagedDownload(id, args.endsOnServer);
  return id;
}

function beginManagedDownload(id: string, endsOnServer = false): void {
  const item = items.get(id);
  const run = managedRunners.get(id);
  if (!item || !run || managedControllers.has(id)) return;
  const controller = new AbortController();
  managedControllers.set(id, controller);
  const completion = run(controller.signal, (progress) => {
    if (items.get(id)?.status !== "downloading") return;
    patch(id, {
      receivedBytes: progress.receivedBytes,
      totalBytes: progress.totalBytes,
      ratio: Math.max(0, Math.min(1, progress.ratio)),
      bytesPerSec: progress.bytesPerSec,
      etaSeconds: progress.etaSeconds ?? null,
      phaseLabel: progress.label ?? null,
    });
  })
    .then(() => {
      if (endsOnServer) {
        items.delete(id);
        rebuild();
      } else if (items.get(id)?.status === "downloading")
        patch(id, {
          status: "done",
          ratio: 1,
          bytesPerSec: 0,
          etaSeconds: 0,
          phaseLabel: item.format === "pdf" ? "Print dialog opened" : "Saved",
        });
    })
    .catch((error: unknown) => {
      if (error instanceof Error && error.name === "AbortError") {
        if (items.get(id)?.status === "downloading")
          patch(id, { status: "canceled", bytesPerSec: 0, etaSeconds: null });
        return;
      }
      if (items.get(id)?.status === "canceled") return;
      patch(id, {
        status: "error",
        error: error instanceof Error ? error.message : "Download failed",
        bytesPerSec: 0,
        etaSeconds: null,
      });
    })
    .finally(() => {
      managedControllers.delete(id);
      managedRunners.delete(id);
      if (completions.get(id) === completion) completions.delete(id);
    });
  completions.set(id, completion);
}

function beginDownload(id: string): void {
  const item = items.get(id);
  if (!item || handles.has(id)) return;
  retainDownloadTorrent(item);
  if (ON_TV) patch(id, { waiting: null });
  speed.set(id, { bytes: item.receivedBytes, at: Date.now() });
  const handle = startDownload(
    id,
    item.url,
    item.path,
    (p) => {
      const now = Date.now();
      const s = speed.get(id);
      let bps = 0;
      if (s && now - s.at >= 500) {
        bps = ((p.receivedBytes - s.bytes) / (now - s.at)) * 1000;
        speed.set(id, { bytes: p.receivedBytes, at: now });
      }
      patch(id, {
        receivedBytes: p.receivedBytes,
        totalBytes: p.totalBytes,
        ratio: p.ratio,
        ...(bps > 0 ? { bytesPerSec: bps } : {}),
        ...(ON_TV && { waiting: p.waiting ?? null }),
        ...(ON_TV && p.waiting && { bytesPerSec: 0 }),
        ...(p.path && { path: p.path }),
      });
    },
    requestHeaders.get(id),
  );
  handles.set(id, handle);
  const completion = handle.promise
    .then(() => patch(id, { status: "done", ratio: 1, bytesPerSec: 0 }))
    .catch((e: unknown) => {
      if (e instanceof Error && e.name === "AbortError") {
        if (items.get(id)?.status === "paused") return;
        patch(id, { status: "canceled", bytesPerSec: 0 });
        return;
      }
      const message = e instanceof Error ? e.message : "Download failed";
      if (ON_TV && message === "network") {
        if (items.get(id)?.status === "downloading")
          patch(id, { waiting: "network", bytesPerSec: 0 });
        return;
      }
      patch(id, {
        status: "error",
        error: (ON_TV && plainProblem(message)) || message,
        bytesPerSec: 0,
        waiting: null,
      });
    })
    .finally(() => {
      if (handles.get(id) === handle) handles.delete(id);
      if (completions.get(id) === completion) completions.delete(id);
      speed.delete(id);
      const current = items.get(id);
      const goesOn = current?.status === "paused" || !!current?.waiting;
      if (!goesOn) {
        if (current?.status === "done") {
          requestHeaders.delete(id);
          sessionSources.delete(id);
        }
        if (current) releaseDownloadTorrent(current);
      }
      reconcileFromUrl(item.url);
      runQueue();
    });
  completions.set(id, completion);
}

export function cancelDownload(id: string): void {
  const item = items.get(id);
  if (!item || (item.status !== "downloading" && item.status !== "paused")) return;
  if (isSaved(item)) return void changeSaved("remove", [id]).catch(() => {});
  const wasPaused = item.status === "paused" || (ON_TV && !handles.has(id));
  patch(id, { status: "canceled", canceledAt: Date.now(), bytesPerSec: 0 });
  managedControllers.get(id)?.abort();
  handles.get(id)?.abort();
  if (wasPaused) releaseDownloadTorrent(item);
  reconcileFromUrl(item.url);
}

export function pauseDownload(id: string): void {
  const item = items.get(id);
  const handle = handles.get(id);
  if (isSaved(item)) return void changeSaved("pause", [id]).catch(() => {});
  if (
    !item ||
    removing.has(id) ||
    item.canPause === false ||
    item.status !== "downloading" ||
    (!handle && !ON_TV)
  )
    return;
  patch(id, { status: "paused", bytesPerSec: 0, waiting: null });
  handle?.abort();
  const engine = downloadTorrentRef(item);
  if (engine) pauseTorrentUsage(engine.infoHash, torrentOwnerId(id));
}

// Going on with a torrent joins the people sharing it, which the engine does on the next read.
// With debrid linked that is asked first, and with "Never play without debrid" on it is refused.
async function mayGoOnWithoutDebrid(item: DownloadItem): Promise<boolean> {
  const engine = downloadTorrentRef(item);
  if (!engine || directAllowedFor(engine.infoHash)) return true;
  if (neverWithoutDebrid())
    throw new Error(
      t(
        "Torrents only play through your debrid service, so nobody sharing the file sees your IP address.",
      ),
    );
  const yes = await confirmAction({
    title: t("Download without debrid"),
    message: t("Playing without debrid lets other people sharing this file see your IP address."),
    confirmLabel: t("Resume"),
  });
  if (yes) agreeToDownload(engine.infoHash);
  return yes;
}

export async function resumeDownload(id: string): Promise<void> {
  if (removing.has(id) || items.get(id)?.status !== "paused") return;
  if (isSaved(items.get(id))) return changeSaved("resume", [id]);
  await completions.get(id);
  if (removing.has(id) || items.get(id)?.status !== "paused" || handles.has(id)) return;
  if (!(await mayGoOnWithoutDebrid(items.get(id)!))) return;
  if (removing.has(id) || items.get(id)?.status !== "paused" || handles.has(id)) return;
  patch(id, { status: "downloading", error: null, bytesPerSec: 0 });
  if (ON_TV) {
    patch(id, { waiting: "queue" });
    runQueue();
    return;
  }
  beginDownload(id);
  const url = items.get(id)?.url;
  if (url) reconcileFromUrl(url);
}

export function downloadById(id: string): DownloadItem | null {
  return items.get(id) ?? null;
}

function isPrintReceipt(item: DownloadItem): boolean {
  return item.kind === "ebook" && item.format === "pdf";
}

function retrySourceAvailable(item: DownloadItem): boolean {
  if (isSaved(item)) return item.kind !== "ebook";
  if (item.kind === "ebook") return false;
  if (ON_TV) return true;
  if (downloadTorrentRef(item)) return false;
  if (!/^https?:\/\//i.test(item.url)) return false;
  return sessionSources.has(item.id) || item.requiresHeaders === false;
}

export function downloadCapabilities(id: string) {
  const item = items.get(id);
  if (!item) return null;
  const busy = removing.has(id);
  const file = item.status === "done" && !isPrintReceipt(item);
  return {
    busy,
    play: !busy && file && item.kind !== "ebook",
    read: !busy && file && item.kind === "ebook",
    reveal: !busy && file,
    pause:
      !busy &&
      item.status === "downloading" &&
      item.canPause !== false &&
      (ON_TV || handles.has(id) || isSaved(item)),
    resume: !busy && item.status === "paused" && item.kind !== "ebook",
    cancel: !busy && (item.status === "downloading" || item.status === "paused"),
    retry:
      !busy &&
      ["error", "interrupted", "canceled"].includes(item.status) &&
      retrySourceAvailable(item),
    delete: !busy,
    printReceipt: isPrintReceipt(item),
  };
}

export async function retryDownload(id: string): Promise<void> {
  if (!downloadCapabilities(id)?.retry)
    throw new Error("Choose a download source again to retry this item.");
  if (isSaved(items.get(id))) return changeSaved("resume", [id]);
  await completions.get(id);
  if (!downloadCapabilities(id)?.retry || handles.has(id))
    throw new Error("This download has changed. Try again.");
  patch(id, { status: "downloading", error: null, bytesPerSec: 0 });
  if (ON_TV) {
    patch(id, { waiting: "queue" });
    runQueue();
  } else beginDownload(id);
}

type DownloadFileInfo = { exists: boolean; isFile: boolean; canonicalPath: string | null };

async function inspectFile(path: string): Promise<DownloadFileInfo> {
  if (!path.trim()) throw new Error("This download has no file path.");
  return invoke<DownloadFileInfo>("download_file_info", { path });
}

export async function completedDownloadById(id: string): Promise<DownloadItem> {
  const item = items.get(id);
  if (!item || item.status !== "done" || removing.has(id))
    throw new Error("This download is no longer available.");
  if (isPrintReceipt(item))
    throw new Error("This item opened a PDF print dialog; Pier has no saved file to open.");
  if (isSaved(item)) return item;
  const file = await inspectFile(item.path);
  if (!file.exists) throw new Error("The downloaded file is missing or no longer exists.");
  if (!file.isFile) throw new Error("The download path is not a regular file.");
  const current = items.get(id);
  if (!current || current.path !== item.path || current.status !== "done" || removing.has(id))
    throw new Error("This download has changed. Try again.");
  return current;
}

export type DownloadFileScope = Pick<DownloadItem, "path" | "kind" | "format">;
export type DownloadDeleteOptions = {
  protectedPaths?: () => string[];
  expectedScope?: ReadonlyMap<string, DownloadFileScope>;
  isValid?: () => boolean;
};

function validateDownloadScope(id: string, options: DownloadDeleteOptions) {
  if (options.isValid?.() === false)
    throw new Error("The active profile changed. Open the menu again.");
  if (!options.expectedScope) return;
  const expected = options.expectedScope.get(id);
  const current = items.get(id);
  if (
    !expected ||
    !current ||
    expected.path !== current.path ||
    expected.kind !== current.kind ||
    expected.format !== current.format
  )
    throw new Error("This download's file scope has changed. Review the action again.");
}

function filePaths(item: DownloadItem): string[] {
  if (isPrintReceipt(item)) return [];
  return item.kind === "ebook" ? [item.path] : [item.path, `${item.path}.part`];
}

function pathKey(path: string): string {
  const normalized = path.replace(/\\/g, "/");
  return isWindowsDesktop() ? normalized.toLowerCase() : normalized;
}

/** A film saved in pieces has files next to its list, and any video may have subtitles there. */
async function removeBeside(path: string): Promise<void> {
  if (path.endsWith(".m3u8")) await invoke("dvr_trash", { path });
  await invoke("subtitles_forget", { video: path }).catch(() => {});
}

async function removeEmptyTitleFolder(item: DownloadItem): Promise<void> {
  if (item.kind === "ebook" || item.organizedFolder === null) return;
  const slash = Math.max(item.path.lastIndexOf("/"), item.path.lastIndexOf("\\"));
  if (slash < 0) return;
  const folder = item.path.slice(0, slash);
  const key = pathKey(folder);
  const root = (await resolveDir().catch(() => "")).replace(/[\\/]+$/, "");
  if (key === pathKey(root)) return;
  if (item.organizedFolder !== undefined) {
    if (key !== pathKey(item.organizedFolder)) return;
  } else {
    // Older records have no folder marker. Only recognize the standard title
    // folder directly under the configured download location.
    const title = avoidReservedName(sanitizeName(item.title));
    if (!root || !title || key !== pathKey(`${root}/${title}`)) return;
  }
  if (
    [...items.values()].some(
      (other) => other.id !== item.id && pathKey(other.path).startsWith(`${key}/`),
    )
  )
    return;
  await invoke("download_remove_empty_folder", { folder });
}

async function checkFileOwnership(id: string, paths: string[], protectedPaths: string[]) {
  const targets = await Promise.all(
    paths.map(async (path) => ({ path, info: await inspectFile(path) })),
  );
  for (const target of targets) {
    if (target.info.exists && !target.info.isFile)
      throw new Error("The download path is not a regular file; folders cannot be deleted here.");
  }
  const otherPaths = [...items.values()].filter((d) => d.id !== id).flatMap(filePaths);
  const protectedFiles = await Promise.all(
    [...otherPaths, ...protectedPaths].map(async (path) => ({
      path,
      info: await inspectFile(path),
    })),
  );
  for (const target of targets) {
    for (const other of protectedFiles) {
      const samePath = pathKey(target.path) === pathKey(other.path);
      const sameFile =
        target.info.canonicalPath &&
        other.info.canonicalPath &&
        pathKey(target.info.canonicalPath) === pathKey(other.info.canonicalPath);
      if (samePath || sameFile)
        throw new Error("This file is shared with another download or is in use by the player.");
    }
  }
  return targets;
}

export async function removeDownload(
  id: string,
  options: DownloadDeleteOptions = {},
): Promise<void> {
  if (removing.has(id)) throw new Error("This download is already being deleted.");
  const item = items.get(id);
  if (!item) throw new Error("This download no longer exists.");
  options = {
    ...options,
    expectedScope:
      options.expectedScope ??
      new Map([[id, { path: item.path, kind: item.kind, format: item.format }]]),
  };
  validateDownloadScope(id, options);
  if (savesOnServer()) {
    if (options.protectedPaths?.().includes(item.path))
      throw new Error("This file is shared with another download or is in use by the player.");
    if (isSaved(item)) return changeSaved("remove", [id]);
    // A book that is still being put together, or a printed one: there is only the row.
    cancelDownload(id);
    items.delete(id);
    return rebuild();
  }
  removing.add(id);
  rebuild();
  try {
    cancelDownload(id);
    // The completion includes native command settlement, after its writer is closed.
    await completions.get(id);
    validateDownloadScope(id, options);
    const current = items.get(id);
    if (!current || current.path !== item.path)
      throw new Error("This download has changed. Try again.");
    const paths = filePaths(current);
    const targets = await checkFileOwnership(id, paths, options.protectedPaths?.() ?? []);
    let deletedFiles = 0;
    for (const target of targets) {
      validateDownloadScope(id, options);
      if (!target.info.exists) continue;
      await invoke("download_delete_file", {
        path: target.path,
        expectedCanonicalPath: target.info.canonicalPath,
        protectedPaths: [...items.values()]
          .filter((d) => d.id !== id)
          .flatMap(filePaths)
          .concat(options.protectedPaths?.() ?? []),
      });
      deletedFiles++;
    }
    if (ON_TV) await removeBeside(current.path);
    try {
      validateDownloadScope(id, options);
      // Keep the row and its retry state until its removal is durably acknowledged.
      // A file deletion cannot be rolled back when browser storage is unavailable.
      writeItems([...items.values()].filter((download) => download.id !== id));
    } catch (cause) {
      const message =
        deletedFiles > 0
          ? "Files were deleted, but the download record could not be removed. Retry removal."
          : "The download record could not be removed. Retry removal.";
      items.set(id, { ...current, status: "error", error: message, bytesPerSec: 0 });
      throw new Error(message, { cause });
    }
    requestHeaders.delete(id);
    sessionSources.delete(id);
    speed.delete(id);
    managedRunners.delete(id);
    items.delete(id);
    releaseDownloadTorrent(current);
    reconcileFromUrl(current.url);
    await removeEmptyTitleFolder(current).catch(() => {});
  } finally {
    removing.delete(id);
    rebuild();
  }
}

export async function revealDownload(id: string): Promise<void> {
  const item = await completedDownloadById(id);
  if (isSaved(item)) return downloadToDevice(savedFileAddress(item.path, true));
  await revealItemInDir(item.path);
}

export type DownloadBatchAction = "pause" | "resume" | "cancel" | "retry" | "delete";
export type DownloadBatchResult = {
  succeeded: string[];
  skipped: string[];
  failed: { id: string; error: string }[];
};

export async function runDownloadBatch(
  ids: string[],
  action: DownloadBatchAction,
  options: DownloadDeleteOptions = {},
): Promise<DownloadBatchResult> {
  const result: DownloadBatchResult = { succeeded: [], skipped: [], failed: [] };
  for (const id of new Set(ids)) {
    try {
      validateDownloadScope(id, options);
      if (!downloadCapabilities(id)?.[action]) {
        result.skipped.push(id);
        continue;
      }
      if (action === "delete") await removeDownload(id, options);
      else if (isSaved(items.get(id)))
        await changeSaved(action === "cancel" ? "remove" : action === "retry" ? "resume" : action, [
          id,
        ]);
      else if (action === "retry") await retryDownload(id);
      else if (action === "resume") await resumeDownload(id);
      else {
        if (action === "pause") pauseDownload(id);
        else cancelDownload(id);
        await completions.get(id);
        const expected = action === "pause" ? "paused" : "canceled";
        if (items.get(id)?.status !== expected)
          throw new Error("The download finished or failed before this action completed.");
      }
      result.succeeded.push(id);
    } catch (error) {
      result.failed.push({ id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return result;
}

export function subscribeDownloads(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function downloadsSnapshot(): DownloadItem[] {
  return snapshot;
}

export function useDownloads(): DownloadItem[] {
  return useSyncExternalStore(
    subscribeDownloads,
    () => snapshot,
    () => snapshot,
  );
}

export function useActiveDownloadCount(): number {
  const all = useDownloads();
  return all.filter((d) => d.status === "downloading" || d.status === "paused").length;
}
