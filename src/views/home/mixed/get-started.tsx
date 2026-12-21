import { useEffect, useState, useSyncExternalStore } from "react";
import { ChevronRight, X } from "lucide-react";
import { isNuvioProviderActive } from "@/lib/active-profile-id";
import { ADDON_LIST_SAVED, loadInstalled } from "@/lib/addon-store";
import { useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { useOnboarding } from "@/lib/onboarding";
import { useProfiles } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";
import { setItemWithRecovery } from "@/lib/storage-recovery";
import { useView } from "@/lib/view";
import { subscribeWatchlist, watchlistAllIds } from "@/lib/watchlist";

const DISMISSED_KEY = "harbor.home.getstarted.dismissed.v1";

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function useHasAddons(): boolean {
  const [has, setHas] = useState(() => loadInstalled().length > 0);
  useEffect(() => {
    const check = () => setHas(loadInstalled().length > 0);
    window.addEventListener("harbor:addons-changed", check);
    window.addEventListener(ADDON_LIST_SAVED, check);
    window.addEventListener("harbor:active-profile-changed", check);
    return () => {
      window.removeEventListener("harbor:addons-changed", check);
      window.removeEventListener(ADDON_LIST_SAVED, check);
      window.removeEventListener("harbor:active-profile-changed", check);
    };
  }, []);
  return has;
}

function useHasSaved(): boolean {
  return useSyncExternalStore(subscribeWatchlist, () => watchlistAllIds().length > 0);
}

/**
 * A short list for someone with nothing connected yet: no add-on, no TMDB key and nothing in the
 * library. It goes away once any of those is there, or for good when dismissed. Never on kids
 * profiles.
 */
export function GetStartedCard({ hasLibrary }: { hasLibrary: boolean }) {
  const t = useT();
  const { authKey } = useAuth();
  const { settings } = useSettings();
  const { activeProfile } = useProfiles();
  const { openSettings } = useView();
  const { resetOnboarding } = useOnboarding();
  const hasAddons = useHasAddons();
  const hasSaved = useHasSaved();
  const [dismissed, setDismissed] = useState(readDismissed);

  const connected = !!authKey || isNuvioProviderActive() || hasAddons;
  if (dismissed || activeProfile?.kid || connected || settings.tmdbKey) return null;
  if (hasLibrary || hasSaved) return null;

  const dismiss = () => {
    setItemWithRecovery(DISMISSED_KEY, "1");
    setDismissed(true);
  };
  const steps = [
    {
      label: t("Connect Stremio or add-ons"),
      line: t("Bring in your add-ons and your library."),
      onClick: () => openSettings("account"),
    },
    {
      label: t("Add a TMDB key"),
      line: t("Fills Home with more rows, artwork and collections."),
      onClick: () => openSettings("library", "providers", "Metadata providers"),
    },
    {
      label: t("Pick what you like"),
      line: t("Choose a few titles so Home knows your taste."),
      onClick: resetOnboarding,
    },
  ];

  return (
    <section
      data-home-get-started=""
      aria-labelledby="home-get-started-title"
      className="relative max-w-[640px] py-2"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2
            id="home-get-started-title"
            className="text-[20px] font-semibold leading-7 tracking-tight text-ink"
          >
            {t("Get started")}
          </h2>
          <p className="mt-1 text-[13.5px] leading-5 text-ink-muted">
            {t("Nothing is connected yet. Any one of these fills your Home.")}
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t("Dismiss")}
          title={t("Dismiss")}
          className="-me-2 grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
        >
          <X size={16} strokeWidth={2} aria-hidden />
        </button>
      </div>
      <ul className="mt-3 divide-y divide-edge-soft border-y border-edge-soft">
        {steps.map((step) => (
          <li key={step.label}>
            <button
              type="button"
              onClick={step.onClick}
              className="group flex w-full items-center gap-4 py-3 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-medium leading-5 text-ink">
                  {step.label}
                </span>
                <span className="block text-[13px] leading-5 text-ink-muted">{step.line}</span>
              </span>
              <ChevronRight
                size={16}
                strokeWidth={2}
                aria-hidden
                className="shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-ink rtl:rotate-180"
              />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
