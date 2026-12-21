import { magnetFromHash } from "@/lib/debrid/types";
import {
  lastEngineAddError,
  localEngineStreamRef,
  torrentEngineAdd,
  torrentEngineSelect,
  type LocalEngineStreamRef,
} from "@/lib/torrent/local-engine";
import { debridLinked, directAllowedFor, neverWithoutDebrid } from "@/lib/torrent/direct-gate";
import { localTorrentAllowed, torrentsDisabled } from "@/lib/torrent/stremio-stream";

/**
 * Puts a torrent back into the engine and says where its file is now: the engine
 * forgets a torrent when Pier closes and may answer on another port after it.
 */
export async function prepareTorrentDownload(
  torrent: LocalEngineStreamRef,
  trackers: string[],
): Promise<{ url: string } | { problem: string }> {
  if (torrentsDisabled() || !localTorrentAllowed()) return { problem: "torrents-off" };
  // Waiting would not help: only a new "Play without debrid" may put it back.
  if (!directAllowedFor(torrent.infoHash))
    return { problem: neverWithoutDebrid() && !debridLinked() ? "no-debrid" : "debrid-only" };
  const added = await torrentEngineAdd(
    magnetFromHash(torrent.infoHash),
    trackers,
    torrent.fileIdx,
    "download",
  );
  if (!added) {
    console.warn("[downloads] torrent not ready", lastEngineAddError());
    return { problem: "wait" };
  }
  await torrentEngineSelect(added.info_hash, torrent.fileIdx);
  const url = `${added.stream_base}/${added.info_hash.toLowerCase()}/${torrent.fileIdx}`;
  return localEngineStreamRef(url) ? { url } : { problem: "torrent-gone" };
}
