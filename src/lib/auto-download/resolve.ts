import { selectionContextForMetaType } from "@/lib/streams/selection";
import type { Addon } from "@/lib/addons";
import type { Meta } from "@/lib/cinemeta";
import type { DebridStore } from "@/lib/debrid/types";
import { buildEpisodePipelineInput } from "@/lib/streams/episode-pipeline-input";
import type { EpisodeHint } from "@/lib/streams/episode-file";
import { runPipeline } from "@/lib/streams/pipeline";
import { resolveStream } from "@/lib/streams/resolve";
import { buildStreamIdsWithIdentity } from "@/lib/streams/anime-identity";
import { withListedVideoId } from "@/lib/streams/stream-ids";
import type { Resolution, ScoredStream } from "@/lib/streams/types";
import { mayGoDirect } from "@/lib/torrent/stremio-stream";
import type { PlayEpisode } from "@/lib/view";
import { readSettings } from "./context";
import { evaluateRelease, type DownloadProfile } from "./profiles";

export type DownloadPick = {
  url: string;
  headers?: Record<string, string>;
  label: string;
  /** The release's file name or title, for showing and comparing releases. */
  release?: string;
  height?: number | null;
};

export type ResolveOptions = {
  allowP2p: boolean;
  maxHeight: number | null;
  imdbId: string | null;
  debrids: DebridStore[];
  addons: Addon[];
  signal: AbortSignal;
  /** Download profiles that filter and reorder the candidates. */
  profiles?: readonly DownloadProfile[];
};

/** A ranked candidate with what the rule editor's preview shows. */
export type RankedCandidate = {
  stream: ScoredStream;
  label: string;
  release: string;
  height: number | null;
  cached: boolean;
};

const HEIGHT: Record<Resolution, number> = {
  "4K": 2160,
  "1080p": 1080,
  "720p": 720,
  "480p": 480,
  SD: 480,
};

const MIN_FILE_BYTES = 10 * 1024 * 1024;
const MAX_CACHED_TRIES = 8;
const MAX_P2P_TRIES = 4;

function passesMaxHeight(s: ScoredStream, maxHeight: number | null): boolean {
  if (maxHeight == null) return true;
  const h = HEIGHT[s.resolution];
  if (h == null) return false;
  return h <= maxHeight;
}

function isStub(s: ScoredStream): boolean {
  const filename = s.behaviorHints?.filename ?? s.behaviorHints?.fileName ?? "";
  if (/\bsample\b/i.test(filename)) return true;
  if (s.size != null && s.size < MIN_FILE_BYTES) return true;
  return false;
}

function isCached(s: ScoredStream, debrids: DebridStore[]): boolean {
  return debrids.some((d) => s.cached[d.slug] === true || s.inLibrary[d.slug] === true);
}

/** The text a release is known by: its file name, else the add-on's title lines. */
export function releaseText(s: ScoredStream): string {
  const filename = s.behaviorHints?.filename ?? s.behaviorHints?.fileName;
  if (filename) return filename;
  return [s.title, s.description, s.name].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

export function streamHeight(s: ScoredStream): number | null {
  return HEIGHT[s.resolution] ?? null;
}

function pickOf(s: ScoredStream, url: string, headers?: Record<string, string>): DownloadPick {
  return { url, headers, label: labelFor(s), release: releaseText(s), height: streamHeight(s) };
}

function labelFor(s: ScoredStream): string {
  const parts = [s.resolution, s.hdrFormat, s.source !== "Other" ? s.source : null].filter(Boolean);
  const quality = parts.join(" ").trim();
  return quality ? `${quality} · ${s.addonName}` : s.addonName;
}

/** Runs the stream pipeline and returns the candidates a download may use, best first. */
export async function rankDownloadCandidates(
  meta: Meta,
  wanted: PlayEpisode | undefined,
  opts: ResolveOptions,
): Promise<ScoredStream[]> {
  const episode = withListedVideoId(meta, wanted);
  const imdbId = meta.id.startsWith("tt") ? meta.id : opts.imdbId;
  const streamIds = await buildStreamIdsWithIdentity(
    meta.id,
    episode,
    imdbId,
    undefined,
    meta.name,
  );
  if (streamIds.length === 0) return [];

  const input = buildEpisodePipelineInput({
    meta,
    episode,
    imdbId,
    imdbIdVerified: imdbId != null,
    streamIds,
    addons: opts.addons,
    debrids: opts.debrids,
    settings: readSettings(),
    strictMode: false,
    filterDisabled: false,
    resolvePinnedPlugin: false,
  });

  const result = await runPipeline(input, opts.signal);
  if (opts.signal.aborted) return [];
  const filtered = result.picker.all.filter(
    (s) => passesMaxHeight(s, opts.maxHeight) && !isStub(s),
  );
  const profiles = opts.profiles ?? [];
  if (profiles.length === 0) return filtered.sort((a, b) => b.score - a.score);
  const bonus = new Map<ScoredStream, number>();
  for (const s of filtered) {
    const verdict = evaluateRelease(profiles, releaseText(s), streamHeight(s));
    if (verdict.allowed) bonus.set(s, verdict.score);
  }
  return [...bonus.keys()].sort(
    (a, b) => (bonus.get(b) ?? 0) - (bonus.get(a) ?? 0) || b.score - a.score,
  );
}

/** The ranked candidates for the rule editor's preview, without resolving any link. */
export async function previewDownloadCandidates(
  meta: Meta,
  episode: PlayEpisode | undefined,
  opts: ResolveOptions,
  limit = 3,
): Promise<RankedCandidate[]> {
  const candidates = await rankDownloadCandidates(meta, episode, opts);
  return candidates
    .filter((s) => isCached(s, opts.debrids) || (opts.allowP2p && Boolean(s.infoHash)))
    .slice(0, limit)
    .map((s) => ({
      stream: s,
      label: labelFor(s),
      release: releaseText(s),
      height: streamHeight(s),
      cached: isCached(s, opts.debrids),
    }));
}

export async function resolveBestDownload(
  meta: Meta,
  episode: PlayEpisode | undefined,
  opts: ResolveOptions,
): Promise<DownloadPick | null> {
  const candidates = await rankDownloadCandidates(meta, episode, opts);
  if (opts.signal.aborted) return null;
  const hint: EpisodeHint = { season: episode?.season ?? null, episode: episode?.episode ?? null };

  const cached = candidates.filter((s) => isCached(s, opts.debrids)).slice(0, MAX_CACHED_TRIES);
  for (const pick of cached) {
    if (opts.signal.aborted) return null;
    const r = await resolveStream(
      pick,
      opts.debrids,
      opts.signal,
      false,
      false,
      hint,
      false,
      false,
      selectionContextForMetaType(meta.type, pick, hint),
    );
    if (r.ok && r.data.url && r.via !== "youtube") return pickOf(pick, r.data.url, r.data.headers);
  }

  if (!opts.allowP2p || !mayGoDirect(opts.debrids)) return null;

  const p2p = candidates
    .filter((s) => Boolean(s.infoHash) && !isCached(s, opts.debrids))
    .slice(0, MAX_P2P_TRIES);
  for (const pick of p2p) {
    if (opts.signal.aborted) return null;
    const r = await resolveStream(
      pick,
      opts.debrids,
      opts.signal,
      true,
      false,
      hint,
      true,
      false,
      selectionContextForMetaType(meta.type, pick, hint),
    );
    if (r.ok && r.data.url && r.via !== "youtube") return pickOf(pick, r.data.url, r.data.headers);
  }
  return null;
}
