import { useEffect, useState } from "react";
import type { DownloadItem } from "@/lib/download/downloads-store";
import { torrentEngineStats } from "@/lib/torrent/local-engine";

export type PeerCount = { peers: number; unchoked: number };

const POLL_MS = 2000;

/** Peers for each torrent download that is moving, read from the engine while the page shows. */
export function useTorrentPeers(items: DownloadItem[], active: boolean): Map<string, PeerCount> {
  const [peers, setPeers] = useState<Map<string, PeerCount>>(() => new Map());
  const watched = items
    .filter((d) => d.status === "downloading" && !d.waiting && d.torrentInfoHash)
    .map((d) => `${d.id}|${d.torrentInfoHash}|${d.torrentFileIdx ?? ""}`)
    .join(",");

  useEffect(() => {
    if (!active || !watched) {
      setPeers((cur) => (cur.size === 0 ? cur : new Map()));
      return;
    }
    const rows = watched.split(",").map((row) => {
      const [id, hash, idx] = row.split("|");
      return { id, hash, idx: idx === "" ? null : Number(idx) };
    });
    let cancelled = false;
    const tick = async () => {
      const answers = await Promise.all(
        rows.map(async (row) => [row.id, await torrentEngineStats(row.hash, row.idx)] as const),
      );
      if (cancelled) return;
      const next = new Map<string, PeerCount>();
      for (const [id, stats] of answers)
        if (stats) next.set(id, { peers: stats.peers, unchoked: stats.unchoked });
      setPeers(next);
    };
    void tick();
    const timer = window.setInterval(() => void tick(), POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [active, watched]);

  return peers;
}
