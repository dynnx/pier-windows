import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { setItemWithRecovery } from "@/lib/storage-recovery";

type Flags = {
  onboarded: boolean;
  nudges: Record<string, boolean>;
  /**
   * The newest welcome this install has finished or skipped. Only the welcome itself writes it,
   * so data from an older Harbor or Pier (which set `onboarded` long ago) still sees a newer one.
   */
  welcome?: number;
};

type OnboardingValue = {
  onboarded: boolean;
  /** The current welcome has been seen here (finished or skipped). */
  welcomed: boolean;
  finishOnboarding: () => void;
  /** Close the current welcome for good; it also counts as onboarded. */
  finishWelcome: () => void;
  resetOnboarding: () => void;
  resetNudges: () => void;
  isDismissed: (key: string) => boolean;
  dismiss: (key: string) => void;
};

// Harbor's name, kept so existing installs keep their flags. It is a durable key (durable-store.ts).
const STORAGE_KEY = "harbor.onboarding";
/** Raise this to show a new welcome once to everyone, existing installs included. */
export const WELCOME_VERSION = 2;
export const CONTENT_ADVISORY_NUDGE = "content-advisory";
const DEFAULT: Flags = { onboarded: false, nudges: { [CONTENT_ADVISORY_NUDGE]: false } };

export function parseOnboardingFlags(raw: string | null): Flags {
  if (!raw) return DEFAULT;
  try {
    const parsed = JSON.parse(raw) as Partial<Flags>;
    // Only fresh installs are invited; upgrades keep their existing advisory preference.
    return {
      ...DEFAULT,
      ...parsed,
      nudges: { [CONTENT_ADVISORY_NUDGE]: true, ...parsed.nudges },
    };
  } catch {
    return DEFAULT;
  }
}

/** Whether the welcome should open: every install that has not seen this version of it yet. */
export function needsWelcome(flags: Pick<Flags, "welcome">): boolean {
  return (flags.welcome ?? 0) < WELCOME_VERSION;
}

/**
 * Which setup opens on a desktop window. Kids profiles and Pier classic keep the original setup on
 * the old flag; everyone else gets the welcome until they have seen this version of it, whatever
 * an older Harbor or Pier left behind. Big Picture has its own setup.
 */
export function welcomeGate(state: {
  onboarded: boolean;
  welcomed: boolean;
  kid: boolean;
  classic: boolean;
  bigPicture: boolean;
}): "none" | "classic" | "welcome" {
  if (state.bigPicture) return "none";
  if (state.kid || state.classic) return state.onboarded ? "none" : "classic";
  return state.welcomed ? "none" : "welcome";
}

const Ctx = createContext<OnboardingValue | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [flags, setFlags] = useState<Flags>(() =>
    parseOnboardingFlags(localStorage.getItem(STORAGE_KEY)),
  );

  useEffect(() => {
    // This provider wraps the whole app, so a bare setItem throwing here (a full store
    // throws on every write) takes the tree down during commit, before anything can
    // signal the boot splash to clear. Prune and keep going instead.
    setItemWithRecovery(STORAGE_KEY, JSON.stringify(flags));
  }, [flags]);

  const finishOnboarding = useCallback(() => setFlags((f) => ({ ...f, onboarded: true })), []);
  const finishWelcome = useCallback(
    () => setFlags((f) => ({ ...f, onboarded: true, welcome: WELCOME_VERSION })),
    [],
  );
  const welcomed = !needsWelcome(flags);
  const resetOnboarding = useCallback(() => setFlags(DEFAULT), []);
  const resetNudges = useCallback(
    () => setFlags((f) => ({ ...f, nudges: { ...DEFAULT.nudges } })),
    [],
  );
  const isDismissed = useCallback((key: string) => !!flags.nudges[key], [flags.nudges]);
  const dismiss = useCallback(
    (key: string) => setFlags((f) => ({ ...f, nudges: { ...f.nudges, [key]: true } })),
    [],
  );

  const value = useMemo(
    () => ({
      onboarded: flags.onboarded,
      welcomed,
      finishOnboarding,
      finishWelcome,
      resetOnboarding,
      resetNudges,
      isDismissed,
      dismiss,
    }),
    [
      flags.onboarded,
      welcomed,
      finishOnboarding,
      finishWelcome,
      resetOnboarding,
      resetNudges,
      isDismissed,
      dismiss,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useOnboarding() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useOnboarding outside OnboardingProvider");
  return v;
}
