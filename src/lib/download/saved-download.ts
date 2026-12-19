import { savedPoster, savedUrl, type SavedItem } from "@/lib/server/saved";
import type { PlayerStreamRef } from "@/lib/view";
import type { DownloadItem } from "./downloads-store";

/** What Downloads needs besides the server's own fields. It goes along as "extra". */
export type SavedExtra = {
  sourceRef?: PlayerStreamRef | null;
  torrentInfoHash?: string | null;
  torrentFileIdx?: number | null;
  publishedYear?: number | null;
  summary?: string | null;
};

/** A file on Pier Server, as a row of the Downloads page. */
export function fromSaved(item: SavedItem): DownloadItem {
  const extra = (item.extra && typeof item.extra === "object" ? item.extra : {}) as SavedExtra;
  const ebook = item.kind === "ebook";
  return {
    id: item.id,
    metaId: item.metaId,
    title: item.title,
    subtitle: item.subtitle,
    poster: savedPoster(item),
    season: item.season,
    episode: item.episode,
    streamLabel: item.streamLabel ?? (ebook ? (item.format?.toUpperCase() ?? null) : null),
    sourceRef: extra.sourceRef ?? undefined,
    url: savedUrl(item.id),
    torrentInfoHash: extra.torrentInfoHash ?? null,
    torrentFileIdx: extra.torrentFileIdx ?? null,
    path: savedUrl(item.id),
    status: item.status === "queued" ? "downloading" : item.status,
    receivedBytes: item.receivedBytes,
    totalBytes: item.totalBytes,
    ratio: item.status === "done" ? 1 : item.ratio,
    bytesPerSec: item.status === "downloading" ? item.bytesPerSec : 0,
    error: item.error,
    startedAt: item.startedAt,
    kind: ebook ? "ebook" : "video",
    // Only the EPUB has a reader here; the type knows no other kind of book file.
    format: ebook ? "epub" : undefined,
    author: item.author,
    publishedYear: extra.publishedYear ?? null,
    summary: extra.summary ?? null,
    phaseLabel: item.status === "queued" ? "Queued" : null,
    etaSeconds: item.etaSeconds,
    canPause: !ebook,
    requiresHeaders: false,
  };
}
