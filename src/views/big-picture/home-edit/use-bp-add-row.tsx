import { useState, type ReactNode } from "react";
import type { Addon, CatalogDef } from "@/lib/addons";
import { useAuth } from "@/lib/auth";
import {
  addonsWithCatalogs,
  catalogSourceRow,
  myTraktLists,
  popularTraktLists,
  tmdbSourceRow,
  traktSourceRow,
  type TmdbPick,
  type TraktListInfo,
} from "@/lib/custom-source-fetch";
import { useCustomLists } from "@/lib/custom-lists";
import { parseSourceRows, type SourceRow } from "@/lib/custom-sources";
import { MOVIE_GENRES, TV_GENRES } from "@/lib/feed/tags";
import { safeFetch } from "@/lib/safe-fetch";
import { useSettings } from "@/lib/settings";
import { isAuthenticated } from "@/lib/trakt/session";
import { useBpT } from "../bp-i18n";
import { BpsButton, BpsDialog, BpsMenuItem } from "../studio";
import { BpOver } from "./bp-home-pane";
import { useBpTyping } from "./use-bp-typing";

type WithCatalogs = { addon: Addon; catalogs: CatalogDef[] };

type Step =
  | { at: "kinds" }
  | { at: "addons"; found: WithCatalogs[] | null }
  | { at: "catalogs"; from: WithCatalogs; found: WithCatalogs[] }
  | { at: "lists" }
  | { at: "tmdb"; media: TmdbPick["mediaType"] }
  | { at: "trakt"; mine: boolean; found: TraktListInfo[] | null }
  | { at: "note"; text: string; busy?: boolean };

/**
 * The way to a new row: a catalog of an add-on, a list, TMDB, Trakt, or a link. `back` is the
 * restore key of the button that opens it.
 */
export function useBpAddRow({
  back,
  onSources,
  onList,
}: {
  back: string;
  onSources: (sources: SourceRow[]) => void;
  onList: (id: string) => void;
}): { open: () => void; node: ReactNode } {
  const t = useBpT();
  const { authKey } = useAuth();
  const { settings } = useSettings();
  const lists = useCustomLists();
  const typing = useBpTyping();
  const [step, setStep] = useState<Step | null>(null);
  const close = () => setStep(null);
  const add = (...sources: SourceRow[]) => {
    close();
    // After the dialog has handed the ring back, so it can go on to the new row.
    window.setTimeout(() => onSources(sources), 0);
  };

  // An answer only counts while the step that asked for it is still open.
  const load = (waiting: Step, ask: Promise<Step>) => {
    setStep(waiting);
    ask
      .catch((): Step => ({ at: "note", text: t("Couldn't load this. Try again later.") }))
      .then((next) => setStep((now) => (now === waiting ? next : now)));
  };
  const openAddons = () =>
    load(
      { at: "addons", found: null },
      addonsWithCatalogs(authKey).then((found): Step => ({ at: "addons", found })),
    );
  const openTrakt = (mine: boolean) =>
    load(
      { at: "trakt", mine, found: null },
      (mine ? myTraktLists() : popularTraktLists()).then(
        (found): Step => ({ at: "trakt", mine, found }),
      ),
    );

  const askLink = () => {
    close();
    typing.ask({
      label: t("JSON URL"),
      start: "https://",
      back,
      done: (text) => {
        const url = text.trim();
        if (!url || url === "https://") return;
        load(
          { at: "note", text: t("Loading..."), busy: true },
          (async (): Promise<Step> => {
            if (!/^https?:\/\//i.test(url)) return { at: "note", text: t("Failed to fetch JSON") };
            const answer = await safeFetch(url).catch(() => null);
            if (!answer?.ok) return { at: "note", text: t("Failed to fetch JSON") };
            const sources = parseSourceRows(await answer.text());
            if (sources.length === 0)
              return { at: "note", text: t("Invalid SourceRow JSON format") };
            onSources(sources);
            return { at: "note", text: t("Added to your Home.") };
          })(),
        );
      },
    });
  };

  const stepBack = () => {
    if (step?.at === "catalogs") setStep({ at: "addons", found: step.found });
    else if (step && step.at !== "kinds" && step.at !== "note") setStep({ at: "kinds" });
    else close();
  };

  const tmdb = (media: TmdbPick["mediaType"]) => {
    const kind = media === "MOVIE" ? t("Movies") : t("TV Shows");
    const pick = (name: string, sortBy: TmdbPick["sortBy"], genre: number | null) => (
      <BpsMenuItem
        key={`${sortBy}:${genre}`}
        label={name}
        onSelect={() => add(tmdbSourceRow(`${name} · ${kind}`, { mediaType: media, sortBy, genre }))}
      />
    );
    return [
      pick(t("Popular"), "popularity.desc", null),
      pick(t("Top rated"), "vote_average.desc", null),
      ...Object.entries(media === "MOVIE" ? MOVIE_GENRES : TV_GENRES).map(([name, id]) =>
        pick(t(name), "popularity.desc", id),
      ),
    ];
  };

  const body = (): { title: string; note?: string; items?: ReactNode[] } => {
    switch (step?.at) {
      case "addons":
        return {
          title: t("Add-ons"),
          note: !step.found
            ? t("Loading...")
            : step.found.length === 0
              ? t("Nothing found")
              : undefined,
          items: step.found?.map((from) => (
            <BpsMenuItem
              key={from.addon.transportUrl}
              label={from.addon.manifest.name}
              onSelect={() => setStep({ at: "catalogs", from, found: step.found ?? [] })}
            />
          )),
        };
      case "catalogs":
        return {
          title: step.from.addon.manifest.name,
          items: step.from.catalogs.map((catalog) => (
            <BpsMenuItem
              key={`${catalog.type}:${catalog.id}`}
              label={catalog.name}
              hint={catalog.type === "series" ? t("TV Shows") : t("Movies")}
              onSelect={() => add(catalogSourceRow(step.from.addon, catalog))}
            />
          )),
        };
      case "lists":
        return {
          title: t("My lists"),
          items: lists
            .filter((list) => list.items.length > 0)
            .map((list) => (
              <BpsMenuItem
                key={list.id}
                label={list.name}
                onSelect={() => {
                  close();
                  window.setTimeout(() => onList(list.id), 0);
                }}
              />
            )),
        };
      case "tmdb":
        return {
          title: step.media === "MOVIE" ? t("Movies on TMDB") : t("TV shows on TMDB"),
          items: tmdb(step.media),
        };
      case "trakt":
        return {
          title: step.mine ? t("My Trakt lists") : t("Popular Trakt lists"),
          note: !step.found
            ? t("Loading...")
            : step.found.length === 0
              ? t("Nothing found")
              : undefined,
          items: step.found?.map((list) => (
            <BpsMenuItem
              key={list.id}
              label={list.name}
              hint={list.by}
              onSelect={() => add(traktSourceRow(list))}
            />
          )),
        };
      case "note":
        return { title: t("Add a row"), note: step.text };
      default:
        return {
          title: t("Add a row"),
          items: [
            <BpsMenuItem key="addon" label={t("From an add-on")} onSelect={openAddons} />,
            lists.some((list) => list.items.length > 0) && (
              <BpsMenuItem
                key="list"
                label={t("My lists")}
                onSelect={() => setStep({ at: "lists" })}
              />
            ),
            settings.tmdbKey && (
              <BpsMenuItem
                key="movies"
                label={t("Movies on TMDB")}
                onSelect={() => setStep({ at: "tmdb", media: "MOVIE" })}
              />
            ),
            settings.tmdbKey && (
              <BpsMenuItem
                key="shows"
                label={t("TV shows on TMDB")}
                onSelect={() => setStep({ at: "tmdb", media: "TV" })}
              />
            ),
            settings.tmdbKey && isAuthenticated() && (
              <BpsMenuItem
                key="mine"
                label={t("My Trakt lists")}
                onSelect={() => openTrakt(true)}
              />
            ),
            settings.tmdbKey && (
              <BpsMenuItem
                key="trakt"
                label={t("Popular Trakt lists")}
                onSelect={() => openTrakt(false)}
              />
            ),
            <BpsMenuItem key="link" label={t("From a link")} onSelect={askLink} />,
          ],
        };
    }
  };

  const shown = step && body();
  return {
    open: () => setStep({ at: "kinds" }),
    node: (
      <>
        {step && shown && (
          <BpOver>
            {/* A new key per step: the dialog puts the ring on its first line as it opens. */}
            <BpsDialog
              key={`${step.at}:${"found" in step && !step.found ? "wait" : ""}${step.at === "note" ? step.text : ""}`}
              title={shown.title}
              description={shown.note}
              onClose={stepBack}
              actions={
                <BpsButton onSelect={stepBack}>
                  {step.at === "note" && !step.busy
                    ? t("OK")
                    : step.at === "kinds" || step.at === "note"
                      ? t("Cancel")
                      : t("Back")}
                </BpsButton>
              }
            >
              {shown.items}
            </BpsDialog>
          </BpOver>
        )}
        {typing.field}
      </>
    ),
  };
}
