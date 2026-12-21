import { selectionContextForMetaType } from "@/lib/streams/selection";
import { playbackEpisodeSpan, verifiedPlaybackFileName } from "@/lib/streams/episode-file";
import { isLivePlaybackSrc } from "@/lib/player/live-src";
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { Meta } from "@/lib/cinemeta";
import type { DebridStore } from "@/lib/debrid/types";
import { invalidatePreparedDebridLink } from "@/lib/debrid/playback-preparation";
import {
  savePlayback,
  isPlaybackActorCurrent,
  type PlaybackContinuation,
} from "@/lib/playback-history";
import { saveSeasonLock } from "@/lib/season-lock";
import { markStreamDead, recordStubEvent } from "@/lib/dead-streams";

const PREFLIGHT_STUB_TTL_MS = 15 * 60 * 1000;
const SAME_SOURCE_MAX_RETRIES = 4;
const SAME_SOURCE_RETRY_DELAY_MS = 1500;
const RETRYABLE_ENGINE_FAILURES = new Set([
  "engine-no-peers",
  "engine-not-ready",
  "remote-server-unreachable",
  "remote-server-unreachable-strict",
]);
import {
  engineP2pEligible,
  isHostedTorrentServerUrl,
  mayGoDirect,
  torrentHashInUrl,
  trackersFromSources,
} from "@/lib/torrent/stremio-stream";
import { agreeToDirect, agreeToDownload, noteVideo, videoKey } from "@/lib/torrent/direct-gate";
import { debridStopOf, directOffered, servicesStop } from "@/lib/debrid/stop-flow";
import { answerDebridStop, askDebridStop } from "@/lib/debrid/stop-prompt";
import type { DebridStop } from "@/lib/debrid/stopped";
import { hasUncachedMarker } from "@/lib/streams/cached";
import { PLAY_PREWARM_ABANDON_MS, prewarmP2pStream } from "@/lib/streams/p2p-prewarm";
import { preflightCheck } from "@/lib/streams/preflight";
import { resolveStream, shouldPreferP2pDownload } from "@/lib/streams/resolve";
import { resolvePlaybackRedirect } from "@/lib/streams/playback-redirect";
import {
  beginPlaybackTrace,
  finishPlaybackTrace,
  markPlaybackTrace,
} from "@/lib/perf/playback-trace";
import { proxyLink, unregisterStreamProxy } from "@/lib/stream-proxy";
import type { ScoredStream } from "@/lib/streams/types";
import type { PlayInvite } from "@/lib/together/protocol";
import { buildPlayInvite } from "@/lib/together/build-invite";
import { type PlayEpisode, type PlayerSrc } from "@/lib/view";
import { parseKitsuId } from "@/lib/providers/kitsu";
import { splitFranchiseDisplaySeason } from "@/lib/streams/anime-identity-core";
import { openInAppBrowser, openUrl } from "@/lib/window";
import { enqueueDownload } from "@/lib/download/downloads-store";
import { downloadSeasonFromPack } from "@/lib/download/season-download";
import { isDownloadableSeasonPack } from "@/lib/download/season-pack";
import {
  formatStreamQuality,
  debridMayHold,
  isDebridFailure,
  playError,
  streamIdentity,
  type PickerError,
} from "./picker-utils";

export type ResolvingSelection = { stream: ScoredStream; p2p: boolean };

function mediaSubtitle(meta: Meta, episode: PlayEpisode): string {
  const part =
    splitFranchiseDisplaySeason(parseKitsuId(episode.kitsuStreamId ?? "")) ??
    splitFranchiseDisplaySeason(parseKitsuId(meta.id));
  if (part != null) return `${meta.name} · S${part} · E${episode.episode}`;
  return `${meta.name} · S${episode.imdbSeason ?? episode.season} · E${episode.imdbEpisode ?? episode.episode}`;
}

function playbackSourceClass(
  stream: ScoredStream,
  debridCount: number,
  forceP2p: boolean,
): "direct" | "debrid" | "p2p" | "unknown" {
  if (forceP2p || (!!stream.infoHash && !stream.url && debridCount === 0)) return "p2p";
  if (stream.url) return "direct";
  if (stream.infoHash && debridCount > 0) return "debrid";
  return "unknown";
}

export function usePickHandler({
  meta,
  queueItemId,
  imdbId,
  imdbIdVerified,
  episode,
  absoluteEpisode,
  attempt,
  resume,
  continuation,
  debrids,
  isCached,
  seasonLock,
  p2pAutoConsent,
  streamMode,
  inSession,
  canInvite,
  inviteSentRef,
  sendInvite,
  claimHost,
  openPlayer,
  intent,
  downloadVia = "auto",
  seasonEpisodes,
  autoActive: pickerAutoActive,
  autoAttemptIdx,
  autoCandidates,
  autoFiredRef,
  setAutoAttemptIdx,
  setAutoExhausted,
  browse,
  tryAutoAgain,
  setFailedStreams,
  setResolveError,
  setResolving,
}: {
  meta: Meta;
  queueItemId?: string;
  imdbId?: string | null;
  imdbIdVerified?: boolean;
  episode?: PlayEpisode;
  absoluteEpisode?: number | null;
  attempt?: number;
  resume?: boolean;
  continuation?: PlaybackContinuation;
  debrids: DebridStore[];
  isCached: (s: ScoredStream) => boolean;
  seasonLock: boolean;
  p2pAutoConsent: boolean;
  streamMode: "both" | "addons" | "p2p";
  inSession: boolean;
  canInvite: boolean;
  inviteSentRef: React.MutableRefObject<string | null>;
  sendInvite: (invite: PlayInvite) => void;
  claimHost: (fresh: boolean) => void;
  openPlayer: (src: PlayerSrc) => void;
  intent?: "play" | "download";
  /** For a download: "p2p" when the built-in torrent client was chosen over debrid. */
  downloadVia?: string;
  seasonEpisodes?: PlayEpisode[];
  autoActive: boolean;
  autoAttemptIdx: number;
  autoCandidates: readonly ScoredStream[];
  autoFiredRef: React.MutableRefObject<boolean>;
  setAutoAttemptIdx: Dispatch<SetStateAction<number>>;
  setAutoExhausted: Dispatch<SetStateAction<boolean>>;
  /** Ends the automatic pick and leaves the list of sources on screen. */
  browse: () => void;
  /** Starts the automatic pick over, after debrid came back. */
  tryAutoAgain: () => void;
  setFailedStreams: Dispatch<SetStateAction<Set<ScoredStream>>>;
  setResolveError: (error: PickerError | null) => void;
  setResolving: Dispatch<SetStateAction<ResolvingSelection | null>>;
}) {
  const [queuedHash, setQueuedHash] = useState<string | null>(null);
  const [queuedDownloadKeys, setQueuedDownloadKeys] = useState<Set<string>>(() => new Set());
  const [p2pConfirm, setP2pConfirm] = useState<{ stream: ScoredStream; forceP2p?: boolean } | null>(
    null,
  );
  const autoStopRef = useRef<{ stream: ScoredStream; stop: DebridStop } | null>(null);
  const askingRef = useRef(false);
  const emptyAskedRef = useRef(false);
  const mountedRef = useRef(true);
  const resolveAcRef = useRef<AbortController | null>(null);
  const autoPickRef = useRef(false);
  const sameSourceRetryRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);

  const scheduleSameSourceRetry = (
    stream: ScoredStream,
    committed: boolean,
    forceP2p: boolean,
  ): boolean => {
    if (!seasonLock && pickerAutoActive && autoPickRef.current) return false;
    if (sameSourceRetryRef.current >= SAME_SOURCE_MAX_RETRIES) return false;
    const n = (sameSourceRetryRef.current += 1);
    const delay = SAME_SOURCE_RETRY_DELAY_MS * n;
    console.warn(`[picker] same-source retry ${n}/${SAME_SOURCE_MAX_RETRIES} in ${delay}ms`);
    if (retryTimerRef.current != null) window.clearTimeout(retryTimerRef.current);
    retryTimerRef.current = window.setTimeout(() => {
      retryTimerRef.current = null;
      void resolveAndOpen(stream, committed, forceP2p);
    }, delay);
    return true;
  };

  /** Asks what to do about a torrent debrid can't play. Only the button itself goes around debrid. */
  const showStop = async (stream: ScoredStream | null, stop: DebridStop) => {
    autoStopRef.current = null;
    browse();
    setResolving(null);
    askingRef.current = true;
    const choice = await askDebridStop({
      stop,
      inVideo: false,
      canDirect: !!stream && directOffered(stream, stop),
      saving: intent === "download",
      services: debrids,
    });
    askingRef.current = false;
    autoPickRef.current = false;
    if (!stream) {
      emptyAskedRef.current = false;
      if (choice === "again") tryAutoAgain();
      return;
    }
    const hash = stream.infoHash ?? torrentHashInUrl(stream.url);
    if (choice === "again") startResolve(stream, true);
    if (choice === "direct" && hash) {
      agreeToDirect(videoKey(meta, episode), hash);
      startResolve(stream, true, true);
    }
  };

  // The service itself can't answer, so another torrent can't either. Other links still can.
  const debridIsOut = (stop: DebridStop | undefined) =>
    stop?.kind === "offline" || stop?.kind === "account" || stop?.kind === "no-account";

  const nextAutoIdx = (): number => {
    const skipTorrents = debridIsOut(autoStopRef.current?.stop);
    for (let i = autoAttemptIdx + 1; i < autoCandidates.length; i++) {
      const s = autoCandidates[i];
      const torrent = !!s.infoHash && (!s.url || !!torrentHashInUrl(s.url));
      if (!skipTorrents || !torrent) return i;
    }
    return -1;
  };

  const advanceAuto = () => {
    if (!pickerAutoActive || !autoPickRef.current) return;
    const nextIdx = nextAutoIdx();
    if (nextIdx >= 0) {
      autoFiredRef.current = false;
      setAutoAttemptIdx(nextIdx);
    } else if (autoStopRef.current) {
      void showStop(autoStopRef.current.stream, autoStopRef.current.stop);
    } else {
      setAutoExhausted(true);
    }
  };

  /** The automatic pick had nothing to start, as debrid holds none of these torrents. */
  const nothingAutomatic = async (sources: readonly ScoredStream[]) => {
    const torrent = sources.find((s) => s.infoHash && (!s.url || torrentHashInUrl(s.url)));
    if (debrids.length === 0 || !torrent) {
      setAutoExhausted(true);
      return;
    }
    if (emptyAskedRef.current) return;
    emptyAskedRef.current = true;
    const stop = await servicesStop(debrids);
    if (mountedRef.current) void showStop(null, stop ?? { kind: "missing" });
  };

  const resolveAndOpen = async (stream: ScoredStream, userCommitted: boolean, forceP2p = false) => {
    const autoActive = pickerAutoActive && autoPickRef.current;
    if (continuation && !isPlaybackActorCurrent(continuation.actor)) {
      setResolveError(playError("The active profile changed. Open the menu again."));
      return;
    }
    const ac = new AbortController();
    resolveAcRef.current?.abort();
    resolveAcRef.current = ac;
    let opened = false;
    let traceTransferred = false;
    let proxySessionId: string | undefined;
    let proxyTransferred = false;
    const playbackTraceId =
      intent === "download"
        ? undefined
        : beginPlaybackTrace(playbackSourceClass(stream, debrids.length, forceP2p));
    markPlaybackTrace(playbackTraceId, "resolve-start");
    try {
      if (intent === "download" && seasonEpisodes && seasonEpisodes.length > 0) {
        if (!isDownloadableSeasonPack(stream)) {
          setFailedStreams((prev) => new Set(prev).add(stream));
          setResolveError({ kind: "play", code: "download-season-package-required" });
          return;
        }
        const label =
          [stream.resolution, stream.source].filter(Boolean).join(" ") ||
          stream.parsedTitle ||
          stream.title ||
          stream.name ||
          stream.addonName ||
          null;
        const batch = await downloadSeasonFromPack({
          meta,
          episodes: seasonEpisodes,
          stream,
          streamLabel: label,
          debrids,
          signal: ac.signal,
        });
        if (ac.signal.aborted) return;
        if (batch.total === 0) {
          opened = true;
          setQueuedDownloadKeys((prev) => new Set(prev).add(streamIdentity(stream)));
          setResolving(null);
          return;
        }
        if (batch.queued === 0) {
          setFailedStreams((prev) => new Set(prev).add(stream));
          setResolveError({ kind: "play", code: "download-season-no-files" });
          return;
        }
        opened = true;
        setQueuedDownloadKeys((prev) => new Set(prev).add(streamIdentity(stream)));
        setResolving(null);
        if (batch.failed > 0) {
          setResolveError({
            kind: "play",
            code: "download-season-partial",
            queued: batch.queued,
            total: batch.total,
          });
        }
        return;
      }
      const hint = episode
        ? { season: episode.season ?? null, episode: episode.episode ?? null }
        : undefined;
      const allowP2pFallback =
        (streamMode !== "addons" || !!stream.infoHash) && mayGoDirect(debrids);
      const selection = selectionContextForMetaType(meta.type, stream, hint);
      // A guess asks only the services that tell nothing beforehand. TorBox would start saving the torrent.
      const asked =
        autoActive && !stream.url && !isCached(stream) && debridMayHold(stream, debrids)
          ? debrids.filter((d) => d.slug === "rd" || d.slug === "ad")
          : debrids;
      // None of the linked services can be asked without saving the torrent there, so this
      // guess says nothing about debrid: go on quietly instead of saying debrid lacks it.
      if (autoActive && debrids.length > 0 && asked.length === 0) {
        advanceAuto();
        return;
      }
      const r = await resolveStream(
        stream,
        asked,
        ac.signal,
        userCommitted,
        forceP2p,
        hint,
        allowP2pFallback,
        intent !== "download",
        selection,
      );
      if (ac.signal.aborted) return;
      if (continuation && !isPlaybackActorCurrent(continuation.actor)) {
        setResolveError(playError("The active profile changed. Open the menu again."));
        return;
      }
      if (!r.ok) {
        if (r.code === "web-page" && r.webUrl) {
          openInAppBrowser(r.webUrl, stream.title ?? stream.name ?? meta.name);
          opened = true;
          setResolving(null);
          return;
        }
        if (!RETRYABLE_ENGINE_FAILURES.has(r.code)) {
          setFailedStreams((prev) => new Set(prev).add(stream));
        }
        // Debrid can't play it. Going around it shows others this device's internet address, so
        // that takes a press. The app's own picks just go on to the next source.
        const stop = forceP2p ? null : await debridStopOf(r, debrids);
        if (ac.signal.aborted) return;
        if (stop) {
          if (!autoActive || stop.kind === "no-internet") {
            void showStop(stream, stop);
            return;
          }
          if (!autoStopRef.current || autoStopRef.current.stop.kind === "missing")
            autoStopRef.current = { stream, stop };
          advanceAuto();
          return;
        }
        const isDebridSide = isDebridFailure(r.code, r.tried);
        if (isDebridSide && scheduleSameSourceRetry(stream, userCommitted, forceP2p)) return;
        const willRetry = autoActive && nextAutoIdx() >= 0;
        if (!willRetry && !(autoActive && autoStopRef.current)) setResolveError(playError(r.code));
        advanceAuto();
        return;
      }
      // A download keeps one file, and YouTube hands over picture and sound as two.
      if (intent === "download" && r.via === "youtube") {
        setResolveError({ kind: "play", code: "youtube-download" });
        return;
      }
      let playUrl = r.data.url;
      if (intent !== "download" && r.via === "direct") {
        markPlaybackTrace(playbackTraceId, "redirect-start");
        playUrl = await resolvePlaybackRedirect({
          url: playUrl,
          headers: r.data.headers,
          signal: ac.signal,
        });
        markPlaybackTrace(playbackTraceId, "redirect-ready");
        if (ac.signal.aborted) return;
      }
      markPlaybackTrace(playbackTraceId, "resolve-ready");
      const hasProxyHeaders = !!r.data.headers && Object.keys(r.data.headers).length > 0;
      // Native mpv can consume ordinary debrid URLs directly. Keep the local
      // proxy off the startup path unless the source actually requires custom
      // request headers.
      if (intent !== "download" && (hasProxyHeaders || r.data.audioUrl || r.data.transcode)) {
        try {
          const proxied = await proxyLink(r.data);
          playUrl = proxied.url;
          proxySessionId = proxied.sessionId;
        } catch {
          setFailedStreams((prev) => new Set(prev).add(stream));
          const willRetry = autoActive && (nextAutoIdx() >= 0 || !!autoStopRef.current);
          if (!willRetry) {
            setResolveError({ kind: "play", code: "stream-proxy-start-failed" });
          }
          advanceAuto();
          return;
        }
      }
      const needsPreflight = !(
        intent === "download" ||
        r.via === "p2p" ||
        r.via === "direct" ||
        r.via === "youtube" ||
        r.via === "local-download" ||
        r.readiness?.exactUrlValidated === true
      );
      if (needsPreflight) markPlaybackTrace(playbackTraceId, "preflight-start");
      const preflight = needsPreflight
        ? await preflightCheck(playUrl, ac.signal)
        : ({ ok: true } as const);
      if (needsPreflight) markPlaybackTrace(playbackTraceId, "preflight-ready");
      if (ac.signal.aborted) return;
      if (!preflight.ok && preflight.reason === "stub") {
        const preparedDebrid = debrids.find((debrid) => debrid.slug === r.via);
        if (preparedDebrid) invalidatePreparedDebridLink(stream, preparedDebrid, hint, selection);
        setFailedStreams((prev) => new Set(prev).add(stream));
        const reasonStr = `preflight_stub_${preflight.sizeBytes ?? 0}b`;
        markStreamDead({ url: r.data.url }, reasonStr, PREFLIGHT_STUB_TTL_MS);
        console.warn(
          `[picker] preflight detected stub (${preflight.sizeBytes ?? "unknown"} bytes); skipping`,
        );
        if (stream.infoHash && !forceP2p && preparedDebrid) {
          const stop: DebridStop = { kind: "missing", slug: preparedDebrid.slug };
          if (!autoActive) {
            void showStop(stream, stop);
            return;
          }
          autoStopRef.current ??= { stream, stop };
        }
        if (!autoActive && scheduleSameSourceRetry(stream, userCommitted, forceP2p)) return;
        recordStubEvent(reasonStr);
        const willRetry = autoActive && nextAutoIdx() >= 0;
        advanceAuto();
        if (!willRetry && !autoActive) {
          setResolveError({ kind: "play", code: "debrid-source-not-ready" });
        }
        return;
      }
      if (intent === "download") {
        const label =
          [stream.resolution, stream.source].filter(Boolean).join(" ") ||
          stream.parsedTitle ||
          stream.title ||
          stream.name ||
          stream.addonName ||
          null;
        await enqueueDownload({
          meta,
          episode,
          streamLabel: label,
          url: r.data.url,
          headers: r.data.headers,
          via: r.via,
          trackers: trackersFromSources(stream.sources),
        });
        opened = true;
        setQueuedDownloadKeys((prev) => {
          const next = new Set(prev);
          next.add(streamIdentity(stream));
          return next;
        });
        setResolving(null);
        return;
      }
      if (continuation && !isPlaybackActorCurrent(continuation.actor)) {
        setResolveError(playError("The active profile changed. Open the menu again."));
        return;
      }
      if (inSession && canInvite && inviteSentRef.current == null) {
        claimHost(true);
        sendInvite(buildPlayInvite(meta, episode));
        inviteSentRef.current = `${meta.id}|${episode?.season ?? ""}|${episode?.episode ?? ""}`;
      }
      const playbackSpan = playbackEpisodeSpan(
        episode?.season ?? stream.season,
        episode?.episode ?? stream.episode,
        // Coverage follows only the file the resolver selected; a direct/YouTube
        // label is an addon hint, not proof of what is playing.
        verifiedPlaybackFileName(r.via, r.data.filename),
      );
      openPlayer({
        meta,
        imdbId: imdbId ?? undefined,
        imdbIdVerified: imdbIdVerified === true,
        episode,
        episodeEnd: playbackSpan?.episodeEnd,
        episodeSpan: playbackSpan,
        url: playUrl,
        title: episode
          ? episode.name ||
            metaEpisodeName(meta, episode) ||
            `Episode ${absoluteEpisode ?? episode.episode}`
          : meta.name,
        subtitle: episode
          ? absoluteEpisode != null
            ? `${meta.name} · E${absoluteEpisode}`
            : mediaSubtitle(meta, episode)
          : meta.releaseInfo,
        isLive: isLivePlaybackSrc({ meta, streamRef: { addonId: stream.addonId } }),
        notWebReady: r.data.notWebReady,
        subtitles: r.data.subtitles,
        attempt: attempt ?? 0,
        autoFired: autoPickRef.current,
        resume: !!resume,
        queueItemId,
        continuation,
        startPositionMs: continuation?.positionMs,
        startFromZero: continuation?.restart,
        playbackTraceId,
        proxySessionId,
        historyUrl: r.data.url,
        streamRef: {
          selection,
          fileIdentity: r.data.fileIdentity,
          resolvedFilename:
            r.data.filename ??
            stream.behaviorHints?.filename ??
            stream.behaviorHints?.fileName ??
            null,
          infoHash: stream.infoHash ?? null,
          fileIdx: r.data.fileIdx ?? stream.fileIdx ?? null,
          addonId: stream.addonId ?? null,
          name: stream.name ?? null,
          addonName: stream.addonName ?? null,
          title: stream.title ?? null,
          parsedTitle: stream.parsedTitle ?? null,
          resolution: stream.resolution ?? null,
          quality: formatStreamQuality(stream),
          releaseGroup: stream.releaseGroupNormalized ?? null,
          source: stream.source ?? null,
          audioLanguages: stream.audioLanguages ?? null,
          bingeGroup: stream.behaviorHints?.bingeGroup ?? null,
          size: stream.size ?? null,
          cachedSlugs: Object.entries(stream.cached ?? {})
            .filter(([, v]) => v === true)
            .map(([k]) => k),
        },
      });
      markPlaybackTrace(playbackTraceId, "player-opened");
      traceTransferred = true;
      proxyTransferred = true;
      opened = true;
      sameSourceRetryRef.current = 0;
      if (meta.id && !meta.id.startsWith("iptv:")) {
        const entry = {
          infoHash: stream.infoHash ?? null,
          fileIdx: r.data.fileIdx ?? stream.fileIdx ?? null,
          addonId: stream.addonId ?? null,
          url: r.data.url,
          title: meta.name,
          parsedTitle: stream.parsedTitle ?? null,
          resolution: stream.resolution ?? null,
          releaseGroup: stream.releaseGroupNormalized ?? null,
          source: stream.source ?? null,
          audioLanguages: stream.audioLanguages ?? null,
          size: stream.size ?? null,
          bingeGroup: stream.behaviorHints?.bingeGroup ?? null,
          cachedSlugs: Object.entries(stream.cached ?? {})
            .filter(([, v]) => v === true)
            .map(([k]) => k),
        };
        savePlayback(meta.id, entry, episode?.season, episode?.episode);
        if (seasonLock && episode) {
          const animeId = /^(kitsu|mal|anilist|anidb):/.test(meta.id);
          saveSeasonLock(meta.id, entry, animeId ? null : (episode.season ?? null), animeId);
        }
      }
    } catch {
      if (!ac.signal.aborted) {
        setResolveError(playError("error"));
        advanceAuto();
      }
    } finally {
      if (proxySessionId && !proxyTransferred) {
        void unregisterStreamProxy(proxySessionId).catch(() => {});
      }
      if (playbackTraceId && !traceTransferred) {
        finishPlaybackTrace(playbackTraceId, ac.signal.aborted ? "aborted" : "failed");
      }
      if (!opened && !ac.signal.aborted && retryTimerRef.current == null) {
        setResolving(null);
      }
    }
  };

  const startResolve = (stream: ScoredStream, committed: boolean, forceP2p = false) => {
    setResolveError(null);
    setQueuedHash(null);
    noteVideo(videoKey(meta, episode));
    sameSourceRetryRef.current = 0;
    if (retryTimerRef.current != null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    // Consent-independent: auto-consent and P2P-only modes never open the
    // prompt, so start metadata/peer discovery here too. The torrent is added
    // paused; if nothing ever plays it, the abandon timer removes it again.
    if (
      committed &&
      intent !== "download" &&
      (forceP2p || debrids.length === 0) &&
      (!stream.url || isHostedTorrentServerUrl(stream.url)) &&
      engineP2pEligible(stream)
    ) {
      prewarmP2pStream(stream, {
        abandonAfterMs: PLAY_PREWARM_ABANDON_MS,
        agreed: true,
      });
    }
    // "Download with: Torrent" was agreed to when it was picked, so it counts for this torrent.
    const viaTorrent = intent === "download" && downloadVia === "p2p";
    const torrentHash = viaTorrent ? (stream.infoHash ?? torrentHashInUrl(stream.url)) : null;
    if (torrentHash) agreeToDownload(torrentHash);
    const effectiveForceP2p =
      forceP2p ||
      !!torrentHash ||
      (intent === "download" && shouldPreferP2pDownload(stream, debrids));
    const p2p =
      effectiveForceP2p ||
      (intent !== "download" &&
        !!stream.infoHash &&
        !stream.url &&
        engineP2pEligible(stream) &&
        mayGoDirect(debrids));
    setResolving({ stream, p2p });
    void resolveAndOpen(stream, committed, effectiveForceP2p);
  };

  const onPlay = (stream: ScoredStream, committed = true, skipP2pConfirm = false, auto = false) => {
    if (continuation && !isPlaybackActorCurrent(continuation.actor)) {
      setResolveError(playError("The active profile changed. Open the menu again."));
      return;
    }
    abortResolve();
    autoPickRef.current = auto;
    if (!auto || autoAttemptIdx === 0) autoStopRef.current = null;
    if (!stream.url && stream.externalUrl) {
      openUrl(stream.externalUrl);
      return;
    }
    if (
      streamMode === "p2p" &&
      mayGoDirect(debrids) &&
      committed &&
      stream.infoHash &&
      engineP2pEligible(stream)
    ) {
      startResolve(stream, committed, true);
      return;
    }
    if (
      intent !== "download" &&
      committed &&
      !skipP2pConfirm &&
      !p2pAutoConsent &&
      !isCached(stream) &&
      engineP2pEligible(stream) &&
      mayGoDirect(debrids) &&
      (hasUncachedMarker(stream) || !stream.url)
    ) {
      setP2pConfirm({ stream, forceP2p: true });
      return;
    }
    startResolve(stream, committed);
  };

  const confirmP2p = () => {
    const c = p2pConfirm;
    setP2pConfirm(null);
    if (c?.stream) startResolve(c.stream, true, c.forceP2p ?? false);
  };
  const cancelP2p = () => setP2pConfirm(null);

  const onCache = async (stream: ScoredStream) => {
    setResolveError(null);
    setQueuedHash(null);
    if (!stream.infoHash) {
      setResolveError(playError("no-source"));
      return;
    }
    const target = debrids.find((d) => d.queueCache);
    if (!target?.queueCache) {
      setResolveError({ kind: "play", code: "debrid-queue-unsupported" });
      return;
    }
    setResolving({ stream, p2p: false });
    const ac = new AbortController();
    resolveAcRef.current?.abort();
    resolveAcRef.current = ac;
    try {
      const r = await target.queueCache(stream.infoHash, ac.signal);
      if (ac.signal.aborted) return;
      if (!r.ok) {
        setResolveError(playError(r.code));
        return;
      }
      setQueuedHash(stream.infoHash);
    } catch {
      if (!ac.signal.aborted) setResolveError(playError("error"));
    } finally {
      if (!ac.signal.aborted) setResolving(null);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      resolveAcRef.current?.abort();
      if (retryTimerRef.current != null) window.clearTimeout(retryTimerRef.current);
      if (askingRef.current) answerDebridStop("close");
    };
  }, []);

  const abortResolve = () => {
    resolveAcRef.current?.abort();
    resolveAcRef.current = null;
    if (retryTimerRef.current != null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    sameSourceRetryRef.current = 0;
  };

  return {
    onPlay,
    nothingAutomatic,
    onCache,
    queuedHash,
    queuedDownloadKeys,
    abortResolve,
    p2pConfirm,
    confirmP2p,
    cancelP2p,
  };
}

function metaEpisodeName(
  meta: {
    videos?: Array<{
      season?: number;
      episode?: number;
      number?: number;
      name?: string;
      title?: string;
    }>;
  },
  episode: { season: number; episode: number },
): string | undefined {
  const match = meta.videos?.find(
    (v) => (v.season ?? 1) === episode.season && (v.episode ?? v.number) === episode.episode,
  );
  return match?.name || match?.title || undefined;
}
