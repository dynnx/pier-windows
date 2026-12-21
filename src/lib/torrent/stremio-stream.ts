import { harborServer, serverCan } from "@/lib/server/info";
import { readActiveSettingsRaw } from "@/lib/settings/profile-store";
import {
  DEFAULT_BUNDLED_PORT,
  getStremioServerUrl,
  isBundledEngineUrl,
  remoteStreamServerUrl,
} from "@/lib/stremio-server";
import { directAllowedFor, needsDirectYes } from "@/lib/torrent/direct-gate";

export type TorrentFile = {
  idx: number;
  name: string;
  path: string;
  length: number;
};

type RawFile = {
  name?: string;
  path?: string;
  length?: number;
  size?: number;
  idx?: number;
};

const VIDEO_EXT = /\.(mkv|mp4|m4v|avi|mov|webm|ts|wmv|flv|mpg|mpeg|m2ts)$/i;

export function trackersFromSources(sources?: string[]): string[] {
  if (!sources) return [];
  const out: string[] = [];
  for (const s of sources) {
    if (s.startsWith("tracker:")) out.push(s.slice(8));
    else if (s.startsWith("dht:")) continue;
    else if (/^(udp|https?|wss?):\/\//.test(s)) out.push(s);
  }
  return out;
}

export function buildTorrentStreamUrl(opts: {
  infoHash: string;
  fileIdx?: number | null;
  sources?: string[];
  trackers?: string[];
  filename?: string | null;
  base?: string;
}): string {
  const idx = opts.fileIdx == null || opts.fileIdx < 0 ? -1 : opts.fileIdx;
  const params = new URLSearchParams();
  const trackers = opts.trackers ?? trackersFromSources(opts.sources);
  for (const t of trackers) params.append("tr", t);
  if (opts.filename) params.set("f", opts.filename);
  const qs = params.toString();
  return `${opts.base ?? getStremioServerUrl()}/${opts.infoHash.toLowerCase()}/${idx}${qs ? `?${qs}` : ""}`;
}

const HOSTED_TORRENT_PATH_RX = /\/[0-9a-f]{40}\/-?\d+(?:\/|$)/i;

function parsedUrlOrNull(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

export function isHostedTorrentServerUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  if (isBundledEngineUrl(url)) return false;
  const parsed = parsedUrlOrNull(url);
  if (!parsed) return false;
  if (!HOSTED_TORRENT_PATH_RX.test(parsed.pathname)) return false;
  const host = parsed.hostname.toLowerCase();
  if (host === "strem.io" || host.endsWith(".strem.io")) return true;
  return parsed.port === String(DEFAULT_BUNDLED_PORT);
}

const HASH_RX = /[0-9a-f]{40}/i;

/**
 * The torrent behind a link that a torrent engine or streaming server plays, or null. Opening such
 * a link joins the torrent, so it counts as playing without debrid.
 */
export function torrentHashInUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const hash = HASH_RX.exec(url)?.[0].toLowerCase() ?? null;
  if (!hash) return null;
  if (/^(?:magnet|torrent):/i.test(url)) return hash;
  const parsed = parsedUrlOrNull(url);
  if (!parsed) return null;
  if (isHostedTorrentServerUrl(url)) return hash;
  const path = parsed.pathname;
  const remote = remoteStreamServerUrl();
  if (HOSTED_TORRENT_PATH_RX.test(path)) {
    if (isBundledEngineUrl(url) || (remote && url.startsWith(remote))) return hash;
  }
  // Pier's own engine.
  if (
    /^(?:127\.0\.0\.1|localhost|\[::1\])$/i.test(parsed.hostname) &&
    /\/stream\/[0-9a-f]{40}(?:\/|$)/i.test(path)
  )
    return hash;
  // TorrServer: /stream/<name>?link=<hash or magnet>&index=1&play
  const link = parsed.searchParams.get("link");
  if (link && /\/stream(?:\/|$)/i.test(path)) return HASH_RX.exec(link)?.[0].toLowerCase() ?? null;
  return null;
}

export function isVideoFileName(name: string): boolean {
  return VIDEO_EXT.test(name);
}

export function isVideoFile(f: TorrentFile): boolean {
  return isVideoFileName(f.name);
}

export type CreatedTorrent = { files: TorrentFile[]; guessedFileIdx: number | null };

export async function createAndListFiles(
  infoHash: string,
  trackers: string[],
  seriesInfo?: { season?: number | null; episode?: number | null } | null,
  timeoutMs = 15000,
  base?: string,
): Promise<CreatedTorrent | null> {
  const hash = infoHash.toLowerCase();
  if (!directAllowedFor(hash)) return null;
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  const guessFileIdx =
    seriesInfo && seriesInfo.season != null && seriesInfo.episode != null
      ? { season: seriesInfo.season, episode: seriesInfo.episode }
      : {};
  try {
    const res = await fetch(`${base ?? getStremioServerUrl()}/${hash}/create`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        torrent: { infoHash: hash },
        peerSearch: { sources: [`dht:${hash}`, ...trackers], min: 40, max: 200 },
        guessFileIdx,
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      files?: RawFile[];
      torrent?: { files?: RawFile[] };
      guessedFileIdx?: number;
    };
    const raw = json.files ?? json.torrent?.files;
    if (!Array.isArray(raw)) return null;
    const files = raw.map((f, idx) => ({
      idx: typeof f.idx === "number" ? f.idx : idx,
      name: fileName(f),
      path: (f.path || fileName(f)).replace(/\\/g, "/"),
      length: Number(f.length ?? f.size ?? 0) || 0,
    }));
    const guessedFileIdx =
      typeof json.guessedFileIdx === "number" && json.guessedFileIdx >= 0
        ? json.guessedFileIdx
        : null;
    return { files, guessedFileIdx };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function fileName(f: RawFile): string {
  if (f.name) return f.name;
  if (f.path) {
    const parts = f.path.split(/[\\/]/);
    return parts[parts.length - 1] || f.path;
  }
  return "Unknown file";
}

export function localTorrentAllowed(): boolean {
  if (harborServer() && !serverCan("torrents")) return false;
  try {
    const raw = readActiveSettingsRaw();
    if (!raw) return true;
    return (JSON.parse(raw) as { directTorrentStream?: boolean }).directTorrentStream !== false;
  } catch {
    return true;
  }
}

export function torrentsDisabled(): boolean {
  try {
    const raw = readActiveSettingsRaw();
    if (!raw) return false;
    return (JSON.parse(raw) as { torrentsDisabled?: boolean }).torrentsDisabled === true;
  } catch {
    return false;
  }
}

/**
 * Somebody said yes, for good, to connecting straight to the other people in a torrent. That only
 * counts without a debrid account: with one, every video needs its own yes (see direct-gate.ts).
 */
export function directTorrentAgreed(): boolean {
  if (needsDirectYes()) return false;
  try {
    const raw = readActiveSettingsRaw();
    if (!raw) return false;
    const saved = JSON.parse(raw) as { p2pAutoConsent?: boolean; streamMode?: string };
    return saved.p2pAutoConsent === true || saved.streamMode === "p2p";
  } catch {
    return false;
  }
}

/** With a debrid account, or the "Never play without debrid" switch on, nothing goes direct by itself. */
export function mayGoDirect(debrids: readonly unknown[]): boolean {
  return debrids.length === 0 && !needsDirectYes();
}

export function directTorrentEnabled(): boolean {
  if (torrentsDisabled()) return false;
  if (remoteStreamServerUrl()) return true;
  return localTorrentAllowed();
}

export function directStreamAvailable(stream: { infoHash?: string | null }): boolean {
  if (torrentsDisabled()) return false;
  if (!stream.infoHash) return false;
  if (!("__TAURI_INTERNALS__" in window) && !serverCan("torrents")) return false;
  return directTorrentEnabled();
}

const P2P_MIN_SEEDERS = 2;

export function engineP2pEligible(stream: {
  infoHash?: string | null;
  seeders?: number | null;
}): boolean {
  if (torrentsDisabled()) return false;
  if (!directStreamAvailable(stream)) return false;
  if (stream.seeders != null && stream.seeders < P2P_MIN_SEEDERS) return false;
  return true;
}
