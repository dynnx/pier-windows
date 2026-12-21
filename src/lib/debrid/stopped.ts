import { safeFetch } from "@/lib/safe-fetch";
import { isPierWeb } from "@/lib/web/flag";

export type DebridStopKind =
  | "offline"
  | "no-internet"
  | "missing"
  | "account"
  | "refused"
  | "no-account";

/** Why debrid can't play this now. `reason` is a whole sentence that goes through translation. */
export type DebridStop = { kind: DebridStopKind; slug?: string; reason?: string };

/** What one service answered when it was asked for the video. */
export type DebridAnswer = {
  slug: string;
  code: string;
  cause?: string;
  status?: number;
  raw?: unknown;
};

const NAMES: Record<string, string> = {
  rd: "Real-Debrid",
  tb: "TorBox",
  ad: "AllDebrid",
  pm: "Premiumize",
  dl: "Debrid-Link",
};

export function debridServiceName(slug: string | undefined): string {
  return (slug && NAMES[slug]) || "Debrid";
}

export const DEBRID_REASONS = {
  key: "The key was rejected. Check that it was copied in full.",
  premium: "This account has no active premium subscription.",
  traffic: "This account has used up its traffic for now.",
  busy: "The service is rate limiting requests. Try again in a moment.",
  link: "The service couldn't produce a download link for this file.",
  unreadable: "It sent an answer Pier couldn't read.",
} as const;

const MISSING = new Set([
  "not-cached",
  "missing",
  "still-downloading",
  "timeout",
  "no-video-file",
  "exact-file-unavailable",
  "episode-unconfirmed",
  "stub-or-error-video",
  "uncached-not-committed",
  "infringing_file",
  "dead",
  "virus",
  "magnet_error",
  "magnet-error",
]);
const TRAFFIC = /traffic|fair_usage|quota|maxlink|maxdata/i;
const PREMIUM = /premium|free_trial|subscription/i;
const KEY = /^auth_|unauthorized|bad_?token|expired_?token|invalid_?key|account_?locked/i;

type Verdict = { kind: "down" | "missing" | "account" | "refused"; reason?: string };

function verdictOf(answer: DebridAnswer): Verdict {
  // A wrapped failure names what really happened in `cause`.
  const code = (answer.cause || answer.code).trim();
  const status = answer.status ?? 0;
  // Real-Debrid refuses a removed file with the same status as a wrong key.
  const said = String((answer.raw as { error?: unknown } | null | undefined)?.error ?? "");
  if (MISSING.has(code.toLowerCase()) || MISSING.has(said)) return { kind: "missing" };
  if (status === 509 || TRAFFIC.test(code)) return { kind: "account", reason: DEBRID_REASONS.traffic };
  if (status === 402 || PREMIUM.test(code)) return { kind: "account", reason: DEBRID_REASONS.premium };
  if (KEY.test(code)) return { kind: "account", reason: DEBRID_REASONS.key };
  if (code === "network-error" || code === "upstream-unavailable" || /^http-5\d\d$/.test(code))
    return { kind: "down" };
  if (status >= 500 && status < 600) return { kind: "down" };
  if (status === 429 || code === "rate-limited")
    return { kind: "refused", reason: DEBRID_REASONS.busy };
  if (code === "parse-error") return { kind: "refused", reason: DEBRID_REASONS.unreadable };
  return { kind: "refused", reason: DEBRID_REASONS.link };
}

const isConnectionError = (answer: DebridAnswer): boolean =>
  (answer.cause || answer.code) === "network-error";

/** Does this failure mean the service itself isn't answering? */
export function debridIsDown(answer: DebridAnswer): boolean {
  return verdictOf(answer).kind === "down";
}

/**
 * Turns the answers of every linked service into the one thing to say. `online` is only asked when
 * no service could be reached at all: then it may be this device that has no internet.
 */
export async function debridStopFrom(
  answers: readonly DebridAnswer[],
  online: () => Promise<boolean> = internetWorks,
): Promise<DebridStop | null> {
  const asked = answers.filter((a) => a.code !== "aborted");
  if (asked.length === 0) return null;
  const verdicts = asked.map((answer) => ({ answer, verdict: verdictOf(answer) }));
  const found = (kind: Verdict["kind"]) => verdicts.find((v) => v.verdict.kind === kind);
  const missing = found("missing");
  if (missing) return { kind: "missing", slug: missing.answer.slug };
  for (const kind of ["account", "refused"] as const) {
    const hit = found(kind);
    if (hit) return { kind, slug: hit.answer.slug, reason: hit.verdict.reason };
  }
  const slug = asked[0].slug;
  if (asked.every(isConnectionError) && !(await online())) return { kind: "no-internet", slug };
  return { kind: "offline", slug };
}

/** The services' own answers inside a failed resolve. Null when debrid isn't what stopped it. */
export function debridAnswersOf(failure: {
  code: string;
  tried?: readonly { slug: string; code: string }[];
  diagnostics?: readonly (DebridAnswer & { stage?: string })[];
}): DebridAnswer[] | null {
  const real = (slug: string) => slug !== "engine" && slug !== "direct";
  const detailed = (failure.diagnostics ?? []).filter((d) => real(d.slug));
  if (detailed.length > 0) return detailed;
  const tried = (failure.tried ?? []).filter((t) => real(t.slug));
  if (tried.length > 0) return [...tried];
  return null;
}

const PROBE_URL = "https://v3-cinemeta.strem.io/manifest.json";

/** Asks something Pier already talks to whether this device has internet. */
export async function internetWorks(): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  try {
    await safeFetch(PROBE_URL, { signal: AbortSignal.timeout(6000) });
    return true;
  } catch {
    return false;
  }
}

/** The dialog's words. `inVideo`: something is paused behind it. */
export function debridStopText(
  stop: DebridStop,
  options: { inVideo: boolean; canDirect: boolean; back?: boolean },
  t: (text: string, vars?: Record<string, string>) => string,
): { title: string; text: string } {
  if (options.back) {
    return {
      title: stop.kind === "no-internet" ? t("You're back online") : t("Debrid is back"),
      text: options.inVideo ? t("Your place is saved.") : t("You can play it now."),
    };
  }
  const paused = t("Your video is paused and your place is saved.");
  switch (stop.kind) {
    case "offline":
      return {
        title: t("Debrid is offline"),
        text: options.inVideo ? paused : t("Your debrid service isn't answering right now."),
      };
    case "no-internet":
      return {
        title: t("You're offline"),
        text: options.inVideo ? paused : t("Check your internet connection."),
      };
    case "missing":
      return {
        title: t("Debrid doesn't have this one"),
        text: options.canDirect
          ? t("Pick another source, or play it without debrid.")
          : t("Pick another source."),
      };
    case "no-account":
      return {
        title: t("No debrid service linked"),
        text: isPierWeb()
          ? t(
              "Pier in a browser plays through debrid only, because a browser can't play torrents. Link a debrid service in Settings.",
            )
          : t(
              '"Never play without debrid" is on. Link a debrid service in Settings, or turn it off to play torrents without one.',
            ),
      };
    default:
      return {
        title:
          stop.kind === "account"
            ? t("Check your debrid sign-in")
            : t("Debrid couldn't open this one"),
        text: `${debridServiceName(stop.slug)}: ${t(stop.reason ?? DEBRID_REASONS.link)}`,
      };
  }
}
