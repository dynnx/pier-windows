import { useState } from "react";
import { askEverywhere } from "@/lib/cloud/ask-everywhere";
import { useCloudState } from "@/lib/cloud/use-github-account";
import { useProfiles } from "@/lib/profiles";
import { askWhoInterval } from "@/lib/settings/ask-who";
import type { Settings } from "@/lib/settings/types";
import type { BpControl, BpT } from "./bp-settings-catalog";
import { syncWithGitHubNow } from "./phone/sync-host";

/** The rows on who's watching, in Interface. Nothing to ask with one profile, and not for a child. */
export function useBpAskWho(
  settings: Settings,
  t: BpT,
  kid: boolean,
): { controls: BpControl[]; everywhere: () => void } {
  const several = useProfiles().profiles.length > 1;
  const signedIn = useCloudState().user !== null;
  const asks = askWhoInterval(settings) !== "never";
  // What was sent, so that changing the switch afterwards offers the button again.
  const [sent, setSent] = useState<boolean | null>(null);
  if (kid || !several) return { controls: [], everywhere: () => {} };
  return {
    controls: [
      {
        kind: "options",
        id: "askWho",
        label: t("Ask who's watching when Pier opens"),
        value: asks ? "on" : "off",
        options: [
          { value: "on", label: t("On") },
          { value: "off", label: t("Off") },
        ],
      },
      ...(signedIn
        ? [
            {
              kind: "action" as const,
              id: "askWhoEverywhere",
              label:
                sent === asks
                  ? t("Done. Your other devices change the next time they sync.")
                  : t("Use on all my devices"),
            },
          ]
        : []),
    ],
    everywhere: () => {
      askEverywhere(asks);
      setSent(asks);
      void syncWithGitHubNow();
    },
  };
}
