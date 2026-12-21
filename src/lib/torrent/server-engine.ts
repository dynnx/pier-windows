// The torrent engine of Pier Server, for Pier in a browser. The file is read by the server itself,
// so what the player gets is a name the server knows (torrent://<hash>/<file>), not an address.
import { callServer } from "@/lib/server/info";
import { readActiveSettingsRaw } from "@/lib/settings/profile-store";
import type {
  AddResult,
  EngineFile,
  EngineStatus,
  LocalEngineStreamRef,
  TorrentEngineStats,
  TorrentListItem,
} from "./local-engine";

type Overview = {
  on: boolean;
  reason: string;
  ready: boolean;
  last_error: string | null;
  dht_nodes: number;
  items: TorrentListItem[];
};
type Added = { info_hash: string; files: EngineFile[]; idx: number; url: string };

const URL_RE = /^torrent:\/\/([a-f0-9]{40})\/(\d{1,6})$/i;

export function parseServerTorrentUrl(url: string): LocalEngineStreamRef | null {
  const match = URL_RE.exec(url);
  return match && { infoHash: match[1].toLowerCase(), fileIdx: Number(match[2]) };
}

/** The magnet with the trackers the source named added to it, each once. */
export function magnetWithTrackers(magnet: string, trackers: string[]): string {
  const known = new Set(
    [...magnet.matchAll(/[?&]tr=([^&]*)/g)].map((match) => {
      try {
        return decodeURIComponent(match[1]);
      } catch {
        return match[1];
      }
    }),
  );
  let out = magnet;
  for (const given of trackers) {
    const tracker = given.replace(/^tracker:/, "").trim();
    if (!tracker || known.has(tracker)) continue;
    known.add(tracker);
    out += `&tr=${encodeURIComponent(tracker)}`;
  }
  return out;
}

/** The person's own setting: fetch the whole file, not only what is about to be watched. */
function wholeFile(): boolean {
  try {
    const settings = JSON.parse(readActiveSettingsRaw() ?? "{}") as { torrentFullDownload?: boolean };
    return settings.torrentFullDownload === true;
  } catch {
    return false;
  }
}

export const serverTorrents = {
  async status(): Promise<EngineStatus | null> {
    const now = await callServer<Overview>("/api/torrents").catch(() => null);
    if (!now) return null;
    // The engine starts with the first torrent, so "on" is as good as ready.
    return {
      ready: now.on,
      port: null,
      active_torrents: now.items.length,
      last_error: now.on ? now.last_error : now.reason || now.last_error,
      dht_nodes: now.dht_nodes,
    };
  },
  async add(source: string, trackers: string[], fileIdx?: number): Promise<AddResult> {
    const added = await callServer<Added>("/api/torrents/add", {
      ...(/^https?:/i.test(source)
        ? { torrentUrl: source }
        : { magnet: magnetWithTrackers(source, trackers) }),
      // torrentEngineAdd has checked the debrid rules. The server takes no torrent without this.
      direct: true,
      idx: typeof fileIdx === "number" && fileIdx >= 0 ? fileIdx : undefined,
      full: wholeFile() || undefined,
    });
    return {
      info_hash: added.info_hash,
      files: added.files,
      stream_base: "torrent:/",
      // Nothing here has to remove it later: the server drops what nobody watches.
      already_managed: true,
    };
  },
  async select(hash: string, idx: number): Promise<boolean> {
    await callServer("/api/torrents/select", { hash, idx, full: wholeFile() || undefined });
    return true;
  },
  stats: (hash: string, idx: number | null) =>
    callServer<TorrentEngineStats>("/api/torrents/stats", { hash, idx: idx ?? undefined }),
  list: async () => (await callServer<Overview>("/api/torrents")).items,
  async change(what: "pause" | "resume" | "remove", hash: string): Promise<void> {
    await callServer(`/api/torrents/${what}`, { hash });
  },
};
