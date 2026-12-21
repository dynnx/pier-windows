import { useEffect, useRef, useState, type RefObject } from "react";
import { debridStopOf, directOffered, servicesStop } from "@/lib/debrid/stop-flow";
import { answerDebridStop, askDebridStop } from "@/lib/debrid/stop-prompt";
import { DEBRID_REASONS, type DebridStop } from "@/lib/debrid/stopped";
import type { DebridStore } from "@/lib/debrid/types";
import type { PlayerBridge, PlayerSnapshot } from "@/lib/player/bridge";
import { isLivePlaybackSrc } from "@/lib/player/live-src";
import { isLocalUrl } from "@/lib/player/local-url";
import { getPlaybackBuffered, getPlaybackPosition } from "@/lib/player/playback-clock";
import { saveResumeMs } from "@/lib/resume";
import { proxyLink, unregisterStreamProxy } from "@/lib/stream-proxy";
import { resolveStream, resolveViaDebrids } from "@/lib/streams/resolve";
import { selectionContextForMetaType } from "@/lib/streams/selection";
import type { ScoredStream } from "@/lib/streams/types";
import { agreeToDirect, noteVideo, videoKey } from "@/lib/torrent/direct-gate";
import { isBundledEngineUrl, isLocalEngineUrl } from "@/lib/stremio-server";
import { torrentHashInUrl } from "@/lib/torrent/stremio-stream";
import type { PlayerSrc } from "@/lib/view";

/** A video with nothing new to show for this long may have lost its debrid service. */
export const STALL_CHECK_MS = 12_000;
const MID_VIDEO_SEC = 5;
/** A fresh address that dies again this soon didn't help. */
const DIED_AGAIN_MS = 30_000;

/** A torrent that plays through debrid, not through a torrent engine and not from a file. */
export function playsThroughDebrid(src: PlayerSrc, debrids: readonly unknown[]): boolean {
  return (
    debrids.length > 0 &&
    !!src.streamRef?.infoHash &&
    !isLivePlaybackSrc(src) &&
    !isLocalUrl(src.url) &&
    !isBundledEngineUrl(src.url) &&
    !isLocalEngineUrl(src.url) &&
    !torrentHashInUrl(src.url)
  );
}

/**
 * Debrid can stop in mid-video. The video then pauses with its place kept and the dialog says why.
 * Nothing here goes around debrid unless "Play without debrid" is pressed.
 */
export function useDebridStop(params: {
  bridgeRef: RefObject<PlayerBridge | null>;
  src: PlayerSrc;
  snap: PlayerSnapshot;
  debrids: DebridStore[];
  active: boolean;
  canPick: boolean;
  pickAnother: () => void;
  captureExitSnapshot: () => Promise<void>;
  onReopened: (url: string, historyUrl: string) => void;
}) {
  const now = useRef(params);
  now.current = params;
  const video = videoKey(params.src.meta, params.src.episode);

  // The last good place. The clock can read zero once a file has failed.
  const spot = useRef(0);
  const busy = useRef(false);
  const held = useRef<DebridStop | null>(null);
  const asking = useRef(false);
  const reopened = useRef<number[]>([]);
  const ac = useRef<AbortController | null>(null);
  /** This says what is wrong, so the general "stream failed" note stays away. */
  const [stopped, setStopped] = useState(false);
  const proxySession = useRef<string | null>(null);

  useEffect(() => {
    noteVideo(video);
    spot.current = 0;
    held.current = null;
    busy.current = false;
    reopened.current = [];
    setStopped(false);
    return () => {
      ac.current?.abort();
      if (asking.current) answerDebridStop("close");
    };
  }, [video]);

  useEffect(
    () => () => {
      if (proxySession.current) void unregisterStreamProxy(proxySession.current).catch(() => {});
    },
    [],
  );

  const ours = () => now.current.active && playsThroughDebrid(now.current.src, now.current.debrids);

  /** Plays the same source from its place again. Says why when that didn't work. */
  const reopen = async (direct: boolean): Promise<DebridStop | null> => {
    const { src, debrids, bridgeRef } = now.current;
    const ref = src.streamRef;
    const hash = ref?.infoHash;
    if (!ref || !hash) return { kind: "refused" };
    ac.current?.abort();
    const mine = new AbortController();
    ac.current = mine;
    const hint = src.episode
      ? { season: src.episode.season ?? null, episode: src.episode.episode ?? null }
      : undefined;
    const stream = {
      infoHash: hash,
      fileIdx: ref.fileIdx ?? undefined,
      behaviorHints: { filename: ref.resolvedFilename ?? undefined },
      title: ref.title ?? undefined,
      size: ref.size ?? null,
    } as ScoredStream;
    const base =
      ref.selection ??
      selectionContextForMetaType(src.meta.type, stream, hint, { provenance: "fallback" });
    const known = ref.fileIdentity?.infoHash?.trim().toLowerCase() === hash.trim().toLowerCase();
    const selection =
      base && known && ref.fileIdentity ? { ...base, file: ref.fileIdentity } : base;
    const fileName =
      (selection?.scope === "file"
        ? (selection.file?.torrentPath ?? selection.file?.name)
        : ref.resolvedFilename) ?? undefined;
    const r = direct
      ? await resolveStream(stream, debrids, mine.signal, true, true, hint, true, false, selection)
      : await resolveViaDebrids(
          hash,
          ref.fileIdx ?? undefined,
          Object.fromEntries((ref.cachedSlugs ?? []).map((slug) => [slug, true])),
          debrids,
          mine.signal,
          // It was just playing from there, whether or not the add-on said it was cached.
          true,
          {},
          hint,
          true,
          fileName,
          selection,
        );
    if (mine.signal.aborted) return null;
    if (!r.ok) return (direct ? null : await debridStopOf(r, debrids)) ?? { kind: "refused" };
    let url = r.data.url;
    let session: string | null = null;
    if (r.data.headers && Object.keys(r.data.headers).length > 0) {
      const proxied = await proxyLink(r.data).catch(() => null);
      if (proxied) {
        url = proxied.url;
        session = proxied.sessionId;
      }
    }
    const bridge = bridgeRef.current;
    if (mine.signal.aborted || !bridge) {
      if (session) void unregisterStreamProxy(session).catch(() => {});
      return null;
    }
    held.current = null;
    setStopped(false);
    reopened.current = [...reopened.current, Date.now()].slice(-2);
    await bridge.load({
      url,
      subtitles: src.subtitles,
      notWebReady: r.data.notWebReady ?? src.notWebReady,
      isLive: false,
      startAtSec: spot.current > 1 ? spot.current : undefined,
    });
    await bridge.play({ reason: "stream-switch" }).catch(() => {});
    const before = proxySession.current;
    proxySession.current = session;
    if (before) void unregisterStreamProxy(before).catch(() => {});
    now.current.onReopened(url, r.data.url);
    return null;
  };

  const ask = async (stop: DebridStop, askAtOnce = false): Promise<void> => {
    const { src, bridgeRef, debrids, canPick } = now.current;
    const hash = src.streamRef?.infoHash;
    bridgeRef.current?.pause();
    if (spot.current > MID_VIDEO_SEC) {
      saveResumeMs(src.meta.id, spot.current * 1000, src.episode?.season, src.episode?.episode);
      void now.current.captureExitSnapshot().catch(() => {});
    }
    busy.current = true;
    held.current = stop;
    setStopped(true);
    asking.current = true;
    const choice = await askDebridStop({
      stop,
      // Without a place there is nothing to come back to, so the dialog says "Play" instead.
      inVideo: spot.current > 1,
      canDirect: directOffered({ infoHash: hash }, stop),
      canPick,
      services: debrids,
      askAtOnce,
      tryAgain: () => reopen(false),
    });
    asking.current = false;
    if (choice === "direct" && hash) {
      agreeToDirect(videoKey(src.meta, src.episode), hash);
      const failed = await reopen(true);
      if (failed) return ask(stop);
    }
    if (choice === "close") ac.current?.abort();
    busy.current = false;
    if (choice === "pick") now.current.pickAnother();
  };

  const linkDied = (): boolean => {
    if (!ours() || spot.current <= MID_VIDEO_SEC) return false;
    if (busy.current) return true;
    busy.current = true;
    setStopped(true);
    const [first] = reopened.current;
    const tooOften = reopened.current.length === 2 && Date.now() - first < DIED_AGAIN_MS * 2;
    const start = tooOften
      ? Promise.resolve<DebridStop>({
          kind: "refused",
          slug: now.current.debrids[0]?.slug,
          reason: DEBRID_REASONS.link,
        })
      : reopen(false).catch((): DebridStop => ({ kind: "refused" }));
    void start.then((stop) => {
      if (stop) return ask(stop);
      busy.current = false;
    });
    return true;
  };

  /** Play was pressed while debrid is stopped: ask debrid first. True when that took over. */
  const beforePlay = (): boolean => {
    if (!held.current || busy.current || !ours()) return false;
    void ask(held.current, true);
    return true;
  };

  useEffect(() => {
    let still = { pos: -1, buffered: -1, at: Date.now() };
    let checking = false;
    const id = window.setInterval(() => {
      const { snap, debrids } = now.current;
      const pos = getPlaybackPosition();
      const good = snap.errorCode == null && (snap.status === "playing" || snap.status === "paused");
      if (good && pos > 1) spot.current = pos;
      const buffered = getPlaybackBuffered();
      const waiting = snap.buffering && snap.status !== "paused" && snap.status !== "ended";
      if (!waiting || pos !== still.pos || buffered !== still.buffered) {
        still = { pos, buffered, at: Date.now() };
        if (snap.status === "playing" && !snap.buffering && held.current) {
          held.current = null;
          setStopped(false);
        }
        return;
      }
      if (checking || busy.current || !ours() || spot.current <= MID_VIDEO_SEC) return;
      if (Date.now() - still.at < STALL_CHECK_MS) return;
      checking = true;
      const stuck = still;
      void servicesStop(debrids).then((stop) => {
        checking = false;
        if (stuck !== still || busy.current || !ours()) return;
        still = { ...still, at: Date.now() };
        if (stop) void ask(stop);
      });
    }, 1000);
    return () => window.clearInterval(id);
    // Everything it reads comes from refs.
  }, []);

  return { linkDied, beforePlay, stopped };
}
