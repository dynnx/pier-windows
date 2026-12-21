import { DEBRID_ONLY, agreeToDirect, neverWithoutDebrid } from "@/lib/torrent/direct-gate";
import { engineP2pEligible, torrentHashInUrl } from "@/lib/torrent/stremio-stream";
import { askDebridStop } from "./stop-prompt";
import {
  debridAnswersOf,
  debridStopFrom,
  type DebridAnswer,
  type DebridStop,
} from "./stopped";
import type { DebridStore } from "./types";

type Failure = Parameters<typeof debridAnswersOf>[0];

/** What to say about a source that didn't start. Null when debrid isn't what stopped it. */
export async function debridStopOf(
  failure: Failure,
  debrids: readonly Pick<DebridStore, "slug" | "account">[],
): Promise<DebridStop | null> {
  if (failure.code === DEBRID_ONLY) {
    if (debrids.length > 0) return { kind: "missing" };
    return neverWithoutDebrid() ? { kind: "no-account" } : null;
  }
  if (debrids.length === 0) return null;
  // Nobody was asked: a service that doesn't answer can't say what it holds either.
  if (failure.code === "uncached-not-committed")
    return (await servicesStop(debrids)) ?? { kind: "missing" };
  const answers = debridAnswersOf(failure);
  return answers ? debridStopFrom(answers) : null;
}

/** May the dialog offer to play this source without debrid? */
export function directOffered(
  stream: { infoHash?: string | null; seeders?: number | null },
  stop: DebridStop,
): boolean {
  if (stop.kind === "no-internet" || stop.kind === "no-account") return false;
  return !neverWithoutDebrid() && engineP2pEligible(stream);
}

/** Asks every service whether it answers at all. Null when at least one of them does. */
export async function servicesStop(
  services: readonly Pick<DebridStore, "slug" | "account">[],
): Promise<DebridStop | null> {
  const answers = await Promise.all(
    services.map(async (service): Promise<DebridAnswer> => {
      const slug = service.slug;
      const reply = await service.account(AbortSignal.timeout(12_000)).catch(() => null);
      if (!reply || (!reply.ok && reply.code === "aborted")) return { slug, code: "network-error" };
      return reply.ok ? { slug, code: "ok" } : { ...reply, slug };
    }),
  );
  return answers.some((a) => a.code === "ok") ? null : debridStopFrom(answers);
}

/**
 * A source somebody picked didn't start. Shows the dialog when debrid is the reason and says what
 * to do next: ask debrid again, or go direct (the yes for this one video is then noted).
 */
export async function offerAfterFailure(options: {
  failure: Failure;
  stream: { infoHash?: string | null; url?: string | null };
  debrids: readonly DebridStore[];
  video: string;
  signal?: AbortSignal;
  saving?: boolean;
  canPick?: boolean;
}): Promise<"again" | "direct" | "stopped" | null> {
  const { failure, stream, debrids, video, signal, saving, canPick } = options;
  const stop = await debridStopOf(failure, debrids);
  if (signal?.aborted) return "stopped";
  if (!stop) return null;
  const choice = await askDebridStop({
    stop,
    inVideo: false,
    canDirect: directOffered(stream, stop),
    saving,
    canPick,
    services: debrids,
  });
  if (signal?.aborted) return "stopped";
  if (choice === "again") return "again";
  const hash = stream.infoHash ?? torrentHashInUrl(stream.url);
  if (choice !== "direct" || !hash) return "stopped";
  agreeToDirect(video, hash);
  return "direct";
}
