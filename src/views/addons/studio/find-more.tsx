import { useEffect, useMemo, useState } from "react";
import { AddonLogo } from "@/components/addon-logo";
import { Button, Chip, EmptyState, SectionHeader, Select } from "@/components/studio";
import { coversOfPlugin, familyOfFormat, type AddonCover } from "@/lib/addons-store/link-kind";
import { COMMUNITY_KINDS, COMMUNITY_LISTS } from "@/lib/addons-store/community-lists";
import { useT, useUiLanguage } from "@/lib/i18n";
import type { EntryView } from "@/lib/plugins";
import { useCategories } from "@/lib/providers/stremio-addons";
import { useSessionState } from "@/lib/session-state";
import { normalizeRepoUrl, repoUrlCandidates } from "@/lib/streams/plugins/manifest";
import { RecommendedSources } from "@/views/manga/manga-sources-panel/recommended-sources";
import { Spinner, canRunPlugins, useRunner, type RepoItem } from "@/views/plugins/studio/shared";
import { BrowsePane } from "../browse-pane";
import { CommunityBrowser } from "../community/community-browser";
import { DiscoverPane } from "../discover-pane";
import { WorksWith } from "../works-with";
import { Compass, Layers } from "lucide-react";
import { AddonSpotlight } from "../addon-spotlight";
import { BrowseCard, CARD_GRID, SectionTitle } from "./browse-card";
import { categoryName, coverLabel, familyLabel } from "./words";

type Sort = "picks" | "top" | "rising" | "new";

/** Where Browse looks: everywhere, or one place. */
export type BrowseSource = "all" | "lists" | "community" | "stremio";

/** The public directory's own categories that belong to each filter. */
const CATEGORIES: Partial<Record<AddonCover, string[]>> = {
  video: ["movies", "tv+shows", "asian+drama", "bollywood"],
  anime: ["anime"],
  subtitles: ["subtitles"],
  live: ["live+tv"],
};

/** The filters there is something to browse under. */
export const BROWSABLE: AddonCover[] = [
  "video",
  "anime",
  "manga",
  "comics",
  "books",
  "subtitles",
  "live",
  "sites",
];

/** A list that is also shown whole under the community add-ons isn't shown a second time. */
const isCommunityList = (url: string): boolean =>
  COMMUNITY_LISTS.some(
    (list) => repoUrlCandidates(normalizeRepoUrl(list.url)).includes(url) || list.url === url,
  );

type Community = {
  installedIds: Set<string>;
  allowAdult: boolean;
  authKey: string | null;
  onOpen: (id: string) => void;
  onRefetch: () => void;
};

export function FindMore({
  filter,
  search,
  repos,
  onlyRepo,
  onLeaveRepo,
  onAdd,
  community,
  source = "all",
}: {
  filter: AddonCover | null;
  search: string;
  source?: BrowseSource;
  repos: RepoItem[];
  /** The list that was just added: show everything in it, and nothing else. */
  onlyRepo: string | null;
  onLeaveRepo: () => void;
  onAdd: () => void;
  community: Community;
}) {
  const t = useT();
  const query = search.trim();
  const list = onlyRepo ? repos.find((r) => r.repo.url === onlyRepo) : undefined;
  if (list)
    return (
      <div className="flex flex-col gap-3">
        <SectionHeader
          title={list.repo.name}
          action={
            <Button variant="ghost" onClick={onLeaveRepo}>
              {t("Show everything")}
            </Button>
          }
        />
        <ListEntries repos={[list]} filter={null} search={query} withInstalled />
      </div>
    );

  const browses = !filter || !!CATEGORIES[filter];
  const kind = COMMUNITY_KINDS.find((known) => known === filter) ?? null;
  const hasCommunity =
    canRunPlugins() && (!filter || kind !== null) && (source === "all" || source === "community");
  const showsLists = source === "all" || source === "lists";
  const showsDirectory = browses && (source === "all" || source === "stremio");
  return (
    <div className="flex flex-col gap-14">
      {!query && (source === "all" || source === "stremio") && (!filter || filter === "video") && (
        <AddonSpotlight
          installedIds={community.installedIds}
          onOpen={community.onOpen}
          onChange={community.onRefetch}
        />
      )}
      {filter === "manga" && source === "all" && <RecommendedSources />}
      {showsLists && (
        <ListEntries
          repos={repos.filter(({ repo }) => !isCommunityList(repo.url))}
          filter={filter}
          search={query}
          title={t("From the lists you added")}
          empty={
            showsDirectory || hasCommunity ? null : (
              <EmptyState
                className="py-14"
                title={query ? t("No add-ons match") : t("Nothing else to add here")}
                description={query ? undefined : t("If you have a link to one, add it here.")}
                action={query ? undefined : <Button onClick={onAdd}>{t("Add a link")}</Button>}
              />
            )
          }
        />
      )}
      {hasCommunity && (
        <CommunityBrowser place="addons" kinds={kind ? [kind] : null} search={query} grid />
      )}
      {showsDirectory && (
        <Directory key={filter ?? "all"} filter={filter} search={query} {...community} />
      )}
      {!filter && !query && source === "all" && <WorksWith />}
    </div>
  );
}

/** The community directory of Stremio add-ons. */
function Directory({
  filter,
  search,
  installedIds,
  allowAdult,
  authKey,
  onOpen,
  onRefetch,
}: Community & { filter: AddonCover | null; search: string }) {
  const t = useT();
  const all = useCategories();
  const mine = filter ? (CATEGORIES[filter] ?? []) : null;
  const categories = all.filter(
    (c) => (mine ? mine.includes(c.slug) : true) && (allowAdult || c.slug !== "nsfw"),
  );
  const [category, setCategory] = useSessionState<string | null>(
    `addons.studio.category.${filter ?? "all"}`,
    mine?.[0] ?? null,
  );
  const [sort, setSort] = useSessionState<Sort>(`addons.studio.sort.${filter ?? "all"}`, "top");
  useEffect(() => {
    if (category === "nsfw" && !allowAdult) setCategory(null);
  }, [category, allowAdult, setCategory]);

  const picks = sort === "picks" && !search && !category;
  const order = sort === "picks" ? "top" : sort;
  return (
    <section className="flex flex-col gap-5">
      <SectionTitle
        icon={<Compass />}
        title={t("Community add-ons")}
        subtitle={t("From the public Stremio add-on directory.")}
        action={
          <Select
            label={t("Sort by")}
            width={170}
            value={!filter && !search && !category ? sort : order}
            options={[
              ...(!filter && !search && !category ? [{ value: "picks", label: t("Picks") }] : []),
              { value: "top", label: t("Top rated") },
              { value: "rising", label: t("Top rising") },
              { value: "new", label: t("Just added") },
            ]}
            onChange={(next) => setSort(next as Sort)}
          />
        }
      />
      {categories.length > 1 && (
        <div role="group" aria-label={t("Categories")} className="flex flex-wrap gap-2">
          {!mine && (
            <Chip
              label={t("All")}
              selected={category === null}
              onClick={() => setCategory(null)}
              className="text-[13.5px]!"
            />
          )}
          {categories.map((c) => (
            <Chip
              key={c.slug}
              label={categoryName(t, c.name)}
              selected={category === c.slug}
              onClick={() => setCategory(c.slug)}
              className="text-[13.5px]!"
            />
          ))}
        </div>
      )}
      {picks ? (
        <DiscoverPane
          worksWith={false}
          installedIds={installedIds}
          onOpen={onOpen}
          onCategorySelect={setCategory}
          authKey={authKey}
          onRefetch={onRefetch}
        />
      ) : (
        <BrowsePane
          mode={order}
          category={search && !filter ? null : category}
          search={search || null}
          allowAdult={allowAdult}
          installedIds={installedIds}
          onOpen={onOpen}
          onRefetch={onRefetch}
          grid
        />
      )}
    </section>
  );
}

/** A list can hold hundreds, so it opens short and grows when asked. */
const FIRST = 12;
const STEP = 60;

function ListEntries({
  repos,
  filter,
  search,
  title,
  withInstalled = false,
  empty = null,
}: {
  repos: RepoItem[];
  filter: AddonCover | null;
  search: string;
  title?: string;
  withInstalled?: boolean;
  empty?: React.ReactNode;
}) {
  const t = useT();
  const ui = useUiLanguage();
  const { busy, errors, run } = useRunner();
  const [limit, setLimit] = useState(withInstalled ? STEP : FIRST);
  // What was added from here stays in sight, so the list doesn't jump under the pointer.
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  const words = useMemo(() => searchWords(search), [search]);
  const rows = useMemo(() => {
    const spoken = languageNamer(ui);
    return repos.flatMap(({ repo, adapter }) =>
      repo.entries
        .map((entry) => {
          const covers = coversOfPlugin(adapter.kind, entry.format);
          const family = familyLabel(t, familyOfFormat(entry.format));
          const langs = entry.lang.filter((code) => code !== "all" && code !== "multi");
          return {
            entry,
            repo,
            adapter,
            covers,
            family,
            language:
              langs.length > 3
                ? t("Many languages")
                : langs.length
                  ? langs.map(spoken).join(", ")
                  : entry.lang.length
                    ? t("All languages")
                    : undefined,
            key: `${adapter.kind}|${repo.url}|${entry.id}`,
            // Everything a search can find it by: name, list, family, what it covers and languages.
            text: [
              entry.name,
              entry.description ?? "",
              repo.name,
              repo.host,
              family,
              ...covers.map((cover) => coverLabel(t, cover)),
              ...entry.lang,
              ...langs.map(spoken),
            ]
              .join(" ")
              .toLowerCase(),
          };
        })
        .filter(
          (row) =>
            (withInstalled || !row.entry.installed || added.has(row.key)) &&
            (!filter || row.covers.includes(filter)) &&
            words.every((word) => row.text.includes(word)),
        ),
    );
  }, [repos, filter, words, withInstalled, added, t, ui]);
  const loading = repos.some((r) => r.repo.loading && !r.repo.entries.length);
  const failed = withInstalled ? repos[0]?.repo.error : null;

  if (!rows.length) {
    if (loading)
      return (
        <p className="flex items-center gap-2.5 py-6 text-[15px] text-ink-muted" role="status">
          <Spinner size={16} />
          {t("Reading the list…")}
        </p>
      );
    if (withInstalled)
      return (
        <EmptyState
          className="py-14"
          title={search ? t("No add-ons match") : t("There is nothing in this list to add")}
          description={failed ?? undefined}
        />
      );
    return empty;
  }

  return (
    <section className="flex flex-col gap-5">
      {title && <SectionTitle icon={<Layers />} title={title} count={rows.length} />}
      <ul className={CARD_GRID}>
        {rows.slice(0, limit).map((row) => (
          <EntryCard
            key={row.key}
            entry={row.entry}
            covers={row.covers}
            family={row.family}
            list={row.repo.name}
            language={row.language}
            working={busy === row.key}
            blocked={busy !== null}
            error={errors[row.key]}
            onAdd={() =>
              void run(row.key, async () => {
                await row.adapter.install(row.repo.url, row.entry.id);
                setAdded((now) => new Set(now).add(row.key));
              })
            }
          />
        ))}
      </ul>
      {rows.length > limit && (
        <div className="pt-3">
          <Button onClick={() => setLimit((n) => n + STEP)}>
            {t("Show {count} more", {
              count: Math.min(STEP, rows.length - limit),
            })}
          </Button>
        </div>
      )}
    </section>
  );
}

function EntryCard({
  entry,
  covers,
  family,
  list,
  language,
  working,
  blocked,
  error,
  onAdd,
}: {
  entry: EntryView;
  covers: AddonCover[];
  family: string;
  list: string;
  language?: string;
  working: boolean;
  blocked: boolean;
  error?: string;
  onAdd: () => void;
}) {
  const t = useT();
  return (
    <BrowseCard
      icon={
        <AddonLogo addonId={entry.id} addonName={entry.name} manifestLogo={entry.icon} size="xl" />
      }
      glow={entry.icon}
      name={entry.name}
      by={entry.version ? `${list} · ${entry.version}` : list}
      badge={entry.nsfw ? "18+" : undefined}
      about={entry.description}
      language={language}
      chips={covers.map((cover) => coverLabel(t, cover))}
      family={family}
      added={entry.installed}
      working={working}
      blocked={blocked || entry.repoDisabled}
      error={error}
      note={entry.repoDisabled ? t("Turned off by its repository.") : undefined}
      addLabel={t("Add {name}", { name: entry.name })}
      onAdd={onAdd}
    />
  );
}

/** A search is words; every one has to be found, in any order. */
const searchWords = (search: string): string[] => search.toLowerCase().split(/\s+/).filter(Boolean);

const languageNamer = (ui: string): ((code: string) => string) => {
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
