import { useMemo, useState } from "react";
import { Check, Languages, Trash2 } from "lucide-react";
import { AddonLogo } from "@/components/addon-logo";
import {
  Button,
  EmptyState,
  FilterChips,
  IconButton,
  SearchField,
  Select,
  staggerStyle,
} from "@/components/studio";
import type { CommunityKind } from "@/lib/addons-store/community-lists";
import { useT, useUiLanguage } from "@/lib/i18n";
import type { EntryView, KindAdapter, PluginKind, RepoView } from "@/lib/plugins";
import { filterPluginList, listLanguages } from "@/lib/plugins/list-filter";
import { CommunityBrowser } from "@/views/addons/community/community-browser";
import { languageNames } from "@/views/settings/plugins-panel/bits";
import { entryKindLabel, kindLabel } from "@/views/settings/plugins-panel/copy";
import { KIND_ORDER, PANEL, Spinner, useRunner, type RepoItem } from "./shared";

const PLUGIN_KINDS: CommunityKind[] = ["video", "anime", "manga", "comics", "books"];

type Row = { entry: EntryView; repo: RepoView; adapter: KindAdapter; key: string };
type Show = "all" | "new" | "installed";
/** A long list stays fast: more cards arrive on request, the way the Settings lists page theirs. */
const STEP = 60;

function languageLabel(code: string, ui: string): string {
  try {
    return new Intl.DisplayNames([ui], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Every provider the user's repositories list, installed or not, as cards to install from. */
export function BrowsePane({
  repos,
  repoFilter,
  onRepoFilter,
  onAddRepository,
}: {
  repos: RepoItem[];
  repoFilter: string | null;
  onRepoFilter: (url: string | null) => void;
  onAddRepository: () => void;
}) {
  const t = useT();
  const ui = useUiLanguage();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<PluginKind | null>(null);
  const [language, setLanguage] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [limit, setLimit] = useState(STEP);
  const { busy, errors, run } = useRunner();

  const rows = useMemo<Row[]>(
    () =>
      repos.flatMap(({ repo, adapter }) =>
        repo.entries.map((entry) => ({
          entry,
          repo,
          adapter,
          key: `${adapter.kind}|${repo.url}|${entry.id}`,
        })),
      ),
    [repos],
  );
  const kinds = KIND_ORDER.filter((k) => repos.some((r) => r.adapter.kind === k));
  const languages = useMemo(
    () =>
      listLanguages(rows.map((r) => r.entry))
        .map((value) => ({ value, label: languageLabel(value, ui) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [rows, ui],
  );

  const shown = useMemo(() => {
    const scoped = rows.filter(
      (r) =>
        (!repoFilter || r.repo.url === repoFilter) &&
        (!kind || r.adapter.kind === kind) &&
        (show === "all" || (show === "installed" ? r.entry.installed : !r.entry.installed)),
    );
    const found = new Set(
      filterPluginList(
        scoped.map((r) => r.entry),
        query,
        language,
      ),
    );
    return scoped.filter((r) => found.has(r.entry));
  }, [rows, repoFilter, kind, show, query, language]);

  if (repos.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <CommunityBrowser place="plugins" kinds={PLUGIN_KINDS} />
        <div className="flex flex-wrap items-center gap-3 text-[15px] text-ink-muted">
          {t("If you have a link to one, add it here.")}
          <Button onClick={onAddRepository}>{t("Add a repository")}</Button>
        </div>
      </div>
    );
  }

  const repoOptions = [
    { value: "", label: t("All repositories") },
    ...repos.map(({ repo, adapter }) => ({
      value: repo.url,
      label: `${repo.name} · ${kindLabel(t, adapter.kind)}`,
    })),
  ];
  const loading = repos.some((r) => r.repo.loading);

  return (
    <div className="flex flex-col gap-4">
      {!repoFilter && (
        <CommunityBrowser place="plugins" kinds={PLUGIN_KINDS} className="mb-4" />
      )}
      <div className="flex flex-wrap items-center gap-2">
        {!repoFilter && (
          <h2 className="me-auto text-[20px] font-semibold leading-7 text-ink">
            {t("Your repositories")}
          </h2>
        )}
        <SearchField
          value={query}
          onChange={(v) => {
            setQuery(v);
            setLimit(STEP);
          }}
          placeholder={t("Search plugins")}
          size="sm"
          className="w-[260px]"
        />
        <FilterChips<Show>
          label={t("Show")}
          chips={[
            { id: "new", label: t("Not installed") },
            { id: "installed", label: t("Installed") },
          ]}
          value={show === "all" ? null : show}
          onChange={(next) => setShow((next as Show | null) ?? "all")}
        />
        {kinds.length > 1 && (
          <FilterChips<PluginKind>
            label={t("Plugins")}
            chips={kinds.map((k) => ({ id: k, label: kindLabel(t, k) }))}
            value={kind}
            onChange={(next) => setKind((next as PluginKind | null) ?? null)}
          />
        )}
        <div className="ms-auto flex items-center gap-2">
          {languages.length > 1 && (
            <Select
              label={t("Languages")}
              value={language}
              width={170}
              options={[{ value: "", label: t("Any language") }, ...languages]}
              onChange={setLanguage}
            />
          )}
          {repos.length > 1 && (
            <Select
              label={t("Repositories")}
              value={repoFilter ?? ""}
              width={220}
              options={repoOptions}
              onChange={(v) => onRepoFilter(v || null)}
            />
          )}
        </div>
      </div>

      {shown.length === 0 ? (
        loading ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3.5">
            {Array.from({ length: 10 }, (_, i) => (
              <div
                key={i}
                className="studio-skeleton h-[150px] rounded-[var(--studio-radius-lg)]"
              />
            ))}
          </div>
        ) : (
          <EmptyState
            className="studio-anim-fade-in py-16"
            title={t("No plugins match")}
            description={t("Try another search or filter.")}
          />
        )
      ) : (
        <>
          <div
            key={`${repoFilter}|${kind}|${show}|${language}`}
            className="studio-stagger grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3.5"
          >
            {shown.slice(0, limit).map((row, i) => {
              const { entry, repo, adapter } = row;
              const working = busy === row.key;
              const langs = languageNames(entry.lang, ui, t("All languages"));
              const sort = entryKindLabel(t, entry.format) ?? kindLabel(t, adapter.kind);
              const error = errors[row.key];
              return (
                <article
                  key={row.key}
                  style={staggerStyle(i)}
                  className={`${PANEL} flex min-h-[170px] flex-col gap-3 p-4 transition-colors duration-150 hover:bg-elevated ${
                    entry.repoDisabled ? "opacity-60" : ""
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-[var(--studio-radius-md)] bg-elevated">
                      <AddonLogo
                        addonId={entry.id}
                        addonName={entry.name}
                        manifestLogo={entry.icon}
                        size="xl"
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[14px] font-semibold leading-5 text-ink">
                        {entry.name}
                      </h3>
                      <p className="truncate text-[12.5px] leading-5 text-ink-subtle">
                        {[entry.version ? `v${entry.version}` : null, repo.name]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  </div>
                  <p
                    className={`line-clamp-2 text-[12.5px] leading-[18px] ${error ? "text-danger" : "text-ink-muted"}`}
                  >
                    {error ??
                      (entry.repoDisabled
                        ? t("Turned off by its repository.")
                        : [entry.description, entry.note].filter(Boolean).join(" · "))}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {langs && (
                      <span className="inline-flex h-6 items-center gap-1 rounded-full bg-elevated px-2 text-[11.5px] text-ink-muted">
                        <Languages size={12} aria-hidden />
                        <span className="max-w-[140px] truncate">{langs}</span>
                      </span>
                    )}
                    {entry.nsfw && (
                      <span className="inline-flex h-6 items-center rounded-full bg-elevated px-2 text-[11.5px] text-ink-muted">
                        18+
                      </span>
                    )}
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2">
                    <span className="truncate text-[12px] text-ink-subtle">{sort}</span>
                    {entry.installed ? (
                      <span className="flex items-center gap-1.5">
                        {entry.updateAvailable && entry.installedId && adapter.update ? (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={!!busy}
                            icon={working ? <Spinner /> : undefined}
                            onClick={() =>
                              void run(row.key, () => adapter.update!(entry.installedId!))
                            }
                          >
                            {t("Update")}
                          </Button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[12.5px] text-ink-muted">
                            <Check size={14} aria-hidden />
                            {t("Installed")}
                          </span>
                        )}
                        {entry.installedId && (
                          <IconButton
                            label={t("Remove")}
                            icon={working ? <Spinner /> : <Trash2 size={15} />}
                            disabled={!!busy}
                            onClick={() =>
                              void run(row.key, () => adapter.uninstall(entry.installedId!))
                            }
                          />
                        )}
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={!!busy || entry.repoDisabled}
                        icon={working ? <Spinner /> : undefined}
                        onClick={() => void run(row.key, () => adapter.install(repo.url, entry.id))}
                      >
                        {t("Install")}
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          {shown.length > limit && (
            <div className="flex justify-center">
              <Button onClick={() => setLimit((n) => n + STEP)}>
                {t("Show {count} more", { count: Math.min(STEP, shown.length - limit) })}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
