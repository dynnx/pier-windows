import { useEffect, useMemo, useState } from "react";
import { AddonLogo } from "@/components/addon-logo";
import { Button, EmptyState, SectionHeader, Select } from "@/components/studio";
import { coversOfPlugin, familyOfFormat, type AddonCover } from "@/lib/addons-store/link-kind";
import { COMMUNITY_KINDS, COMMUNITY_LISTS } from "@/lib/addons-store/community-lists";
import { useT } from "@/lib/i18n";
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
import { coversText, familyLabel } from "./words";

type Sort = "picks" | "top" | "rising" | "new";

/** The public directory's own categories that belong to each filter. */
const CATEGORIES: Partial<Record<AddonCover, string[]>> = {
  video: ["movies", "tv+shows", "asian+drama", "bollywood"],
  anime: ["anime"],
  subtitles: ["subtitles"],
  live: ["live+tv"],
};

/** The directory writes its categories in lower case. */
const categoryName = (t: ReturnType<typeof useT>, name: string) => {
  const title = name.replace(/\b(tv|http|nsfw)\b/gi, (word) => word.toUpperCase());
  return t(title[0].toUpperCase() + title.slice(1));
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
}: {
  filter: AddonCover | null;
  search: string;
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
  const hasCommunity = canRunPlugins() && (!filter || kind !== null);
  return (
    <div className="flex flex-col gap-10">
      {!filter && !query && <WorksWith />}
      {filter === "manga" && <RecommendedSources />}
      {hasCommunity && (
        <CommunityBrowser place="addons" kinds={kind ? [kind] : null} search={query} />
      )}
      <ListEntries
        repos={repos.filter(({ repo }) => !isCommunityList(repo.url))}
        filter={filter}
        search={query}
        title={t("From the lists you added")}
        empty={
          browses || hasCommunity ? null : (
            <EmptyState
              className="py-14"
              title={query ? t("No add-ons match") : t("Nothing else to add here")}
              description={query ? undefined : t("If you have a link to one, add it here.")}
              action={query ? undefined : <Button onClick={onAdd}>{t("Add a link")}</Button>}
            />
          )
        }
      />
      {browses && <Directory key={filter ?? "all"} filter={filter} search={query} {...community} />}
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
  const [sort, setSort] = useSessionState<Sort>(
    `addons.studio.sort.${filter ?? "all"}`,
    filter ? "top" : "picks",
  );
  useEffect(() => {
    if (category === "nsfw" && !allowAdult) setCategory(null);
  }, [category, allowAdult, setCategory]);

  const picks = sort === "picks" && !search && !category;
  const order = sort === "picks" ? "top" : sort;
  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="me-auto text-[20px] font-semibold leading-7 text-ink">
          {t("Stremio add-ons")}
        </h2>
        {categories.length > 1 && (
          <Select
            label={t("Categories")}
            width={200}
            value={category ?? ""}
            options={[
              ...(mine ? [] : [{ value: "", label: t("All categories") }]),
              ...categories.map((c) => ({ value: c.slug, label: categoryName(t, c.name) })),
            ]}
            onChange={(next) => setCategory(next || null)}
          />
        )}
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
      </div>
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
        />
      )}
    </section>
  );
}

/** A list can hold hundreds, so it opens short and grows when asked. */
const FIRST = 8;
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
  const { busy, errors, run } = useRunner();
  const [limit, setLimit] = useState(withInstalled ? STEP : FIRST);
  // What was added from here stays in sight, so the list doesn't jump under the pointer.
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  const query = search.toLowerCase();
  const rows = useMemo(
    () =>
      repos.flatMap(({ repo, adapter }) =>
        repo.entries
          .map((entry) => ({
            entry,
            repo,
            adapter,
            key: `${adapter.kind}|${repo.url}|${entry.id}`,
            covers: coversOfPlugin(adapter.kind, entry.format),
          }))
          .filter(
            (row) =>
              (withInstalled || !row.entry.installed || added.has(row.key)) &&
              (!filter || row.covers.includes(filter)) &&
              (!query || `${row.entry.name} ${repo.name}`.toLowerCase().includes(query)),
          ),
      ),
    [repos, filter, query, withInstalled, added],
  );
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
    <section className="flex flex-col gap-1">
      {title && <SectionHeader title={title} />}
      <ul className="divide-y divide-edge-soft">
        {rows.slice(0, limit).map((row) => (
          <EntryRow
            key={row.key}
            entry={row.entry}
            covers={row.covers}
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

function EntryRow({
  entry,
  covers,
  working,
  blocked,
  error,
  onAdd,
}: {
  entry: EntryView;
  covers: AddonCover[];
  working: boolean;
  blocked: boolean;
  error?: string;
  onAdd: () => void;
}) {
  const t = useT();
  const note = error ?? (entry.repoDisabled ? t("Turned off by its repository.") : null);
  return (
    <li className="flex items-center gap-4 py-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center">
        <AddonLogo addonId={entry.id} addonName={entry.name} manifestLogo={entry.icon} size="xl" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-baseline gap-2.5">
          <span className="truncate text-[16px] font-medium leading-6 text-ink">{entry.name}</span>
          <span className="shrink-0 text-[13px] text-ink-subtle">
            {familyLabel(t, familyOfFormat(entry.format))}
            {entry.nsfw && " · 18+"}
          </span>
        </span>
        <span className="truncate text-[15px] leading-[22px] text-ink-muted">
          {coversText(t, covers)}
        </span>
        {note && (
          <span
            role={error ? "alert" : undefined}
            className={`text-[14px] leading-5 ${error ? "text-danger" : "text-ink-subtle"}`}
          >
            {note}
          </span>
        )}
      </div>
      {entry.installed ? (
        <span className="px-3.5 text-[14px] text-ink-subtle">{t("Added")}</span>
      ) : (
        <Button
          disabled={blocked || entry.repoDisabled}
          icon={working ? <Spinner /> : undefined}
          onClick={onAdd}
        >
          {t("Add")}
        </Button>
      )}
    </li>
  );
}
