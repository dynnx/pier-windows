import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { adultContentHidden } from "@/lib/addons-store/adult-filter";
import { useUiLanguage } from "@/lib/i18n";
import { confirmStranger } from "@/lib/plugins/trust";
import { useSessionState } from "@/lib/session-state";
import { useSettings } from "@/lib/settings";
import { InstallError, readLink, siteFromOffer, type SiteOffer } from "@/lib/video-sites/install";
import { nativeSiteFetch } from "@/lib/video-sites/native-fetch";
import { loadSites, saveSite } from "@/lib/video-sites/store";
import { installCommunityAddon, useIsAdded } from "./community-install";
import {
  communityLanguages,
  searchCommunity,
  type CommunityAddon,
  type CommunityKind,
} from "./community-lists";
import { useCommunityLists } from "./community-store";

type T = (key: string, vars?: Record<string, string | number>) => string;

const namesIn = (ui: string): ((code: string) => string) => {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([ui], { type: "language" });
  } catch {
    /* the code itself is shown */
  }
  return (code) => {
    try {
      return names?.of(code) ?? code;
    } catch {
      return code;
    }
  };
};

/** The choice that shows the app's own language, English and what is made for every language. */
export const MY_LANGUAGES = "mine";
export const ALL_LANGUAGES = "all";

/** What every community add-on browser does, whatever it looks like. */
export function useCommunityBrowser({
  t,
  place,
  kinds,
  text,
  errorText,
  ask,
  onAdded,
}: {
  t: T;
  /** Keeps the language that was picked apart from page to page. */
  place: string;
  kinds: CommunityKind[] | null;
  text: string;
  errorText: (t: T, error: unknown, addon: CommunityAddon) => string;
  /** Asks whether to add from this address. Without it the app's own window does. */
  ask?: (address: string) => Promise<boolean>;
  onAdded?: (addon: CommunityAddon) => void;
}) {
  const ui = useUiLanguage();
  const { settings } = useSettings();
  const adult = !!settings.showAdultAddons;
  const lists = useCommunityLists(kinds);
  const isAdded = useIsAdded();
  const typed = useDeferredValue(text.trim());
  const [language, setLanguage] = useSessionState<string>(
    `addons.community.language.${place}`,
    MY_LANGUAGES,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [offer, setOffer] = useState<{ offer: SiteOffer; id: string } | null>(null);

  const nameOf = useMemo(() => namesIn(ui), [ui]);
  // A stream extension for adults never runs while adult titles are hidden.
  const all = useMemo(() => {
    const noAdultStreams = adult && adultContentHidden();
    return noAdultStreams
      ? lists.rows.filter((row) => !row.adult || row.plugin !== "stream")
      : lists.rows;
  }, [lists.rows, adult]);
  const kindKey = kinds?.join(",") ?? "";
  const mine = useMemo(() => [...new Set([ui.split("-")[0], "en"])], [ui]);
  const found = useMemo(() => {
    const english = namesIn("en");
    return searchCommunity(all, {
      text: typed,
      kinds: kindKey ? (kindKey.split(",") as CommunityKind[]) : null,
      adult,
      first: mine,
      languageNames: (code) => `${nameOf(code)} ${english(code)}`,
    });
  }, [all, typed, kindKey, adult, mine, nameOf]);
  const languages = useMemo(
    () =>
      communityLanguages(all, {
        kinds: kindKey ? (kindKey.split(",") as CommunityKind[]) : null,
        adult,
      })
        .map((value) => ({ value, label: nameOf(value) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [all, kindKey, adult, nameOf],
  );
  const chosen =
    language === ALL_LANGUAGES || language === MY_LANGUAGES
      ? language
      : languages.some((l) => l.value === language)
        ? language
        : MY_LANGUAGES;
  const rows = useMemo(() => {
    if (chosen === ALL_LANGUAGES) return found;
    const wanted = chosen === MY_LANGUAGES ? mine : [chosen];
    return found.filter((row) =>
      row.languages.some((code) => code === "multi" || wanted.includes(code)),
    );
  }, [found, chosen, mine]);

  const add = useCallback(
    async (addon: CommunityAddon): Promise<void> => {
      if (busy) return;
      setErrors(({ [addon.id]: _, ...rest }) => rest);
      // A video site shows its own window instead, with everything it asks for.
      if (addon.plugin !== "site") {
        const yes = ask ? await ask(addon.address) : await confirmStranger(t, [addon.address]);
        if (!yes) return;
      }
      setBusy(addon.id);
      try {
        if (addon.plugin === "site") {
          const got = await readLink(addon.address, await loadSites(), nativeSiteFetch);
          if (got.kind !== "offer") throw new InstallError("not-a-config");
          setOffer({ offer: got.offer, id: addon.id });
        } else {
          await installCommunityAddon(addon);
          onAdded?.(addon);
        }
      } catch (problem) {
        setErrors((now) => ({ ...now, [addon.id]: errorText(t, problem, addon) }));
      } finally {
        setBusy(null);
      }
    },
    [ask, busy, errorText, onAdded, t],
  );

  const acceptOffer = async (): Promise<void> => {
    if (!offer) return;
    setOffer(null);
    try {
      await saveSite(siteFromOffer(offer.offer, Date.now()));
    } catch (problem) {
      const addon = all.find((row) => row.id === offer.id);
      if (addon) setErrors((now) => ({ ...now, [addon.id]: errorText(t, problem, addon) }));
    }
  };

  return {
    rows,
    /** How many more there are in the other languages. */
    elsewhere: found.length - rows.length,
    languages,
    language: chosen,
    setLanguage,
    languageName: nameOf,
    loading: lists.loading,
    failed: lists.failed,
    retry: lists.retry,
    isAdded,
    busy,
    errors,
    add,
    offer: offer?.offer ?? null,
    acceptOffer,
    closeOffer: () => setOffer(null),
  };
}
