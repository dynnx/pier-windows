import { Loader2, Search, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { AddonLogo } from "@/components/addon-logo";
import { Dropdown } from "@/components/dropdown";
import type { CommunityAddon, CommunityKind } from "@/lib/addons-store/community-lists";
import {
  ALL_LANGUAGES,
  MY_LANGUAGES,
  useCommunityBrowser,
} from "@/lib/addons-store/use-community-browser";
import { useT } from "@/lib/i18n";
import { harborServer } from "@/lib/server/info";
import { OfferModal } from "@/views/video-sites/settings-tab";
import { BrowseCard, CARD_GRID, SectionTitle } from "../studio/browse-card";
import {
  communityAbout,
  communityErrorText,
  communityKindLabel,
  communityNote,
  siteName,
} from "./words";

const FIRST = 8;
const STEP = 60;
const BUTTON =
  "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full bg-raised px-4 text-[13.5px] font-medium text-ink transition-[background-color,opacity] duration-150 hover:bg-[color-mix(in_srgb,var(--color-raised)_80%,var(--color-ink))] disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60";
const DROPDOWN =
  "[&>button]:rounded-full [&>button]:bg-raised [&>button:hover]:bg-[color-mix(in_srgb,var(--color-raised)_85%,var(--color-ink))]";

/** Reading an add-on needs a way to reach other sites: the app's own, or Pier Server's. */
const canAdd = () =>
  typeof window !== "undefined" && ("__TAURI_INTERNALS__" in window || harborServer() !== null);

type Props = {
  /** Keeps what was picked here apart from the other pages. */
  place: string;
  /** What this page is about. Null is everything. */
  kinds: CommunityKind[] | null;
  /** Where a page is about two kinds, the one it opens on. */
  start?: CommunityKind;
  /** The page's own search. Without one the list has its own field. */
  search?: string;
  className?: string;
  /** Cards in a grid, as Studio's Browse shows them. */
  grid?: boolean;
};

/** Add-ons for other apps, from the lists their communities keep. Nothing is added until a click. */
export function CommunityBrowser(props: Props) {
  return canAdd() ? <Browser {...props} /> : null;
}

function Browser({ place, kinds, start, search, className = "", grid = false }: Props) {
  const t = useT();
  const [own, setOwn] = useState("");
  const [kind, setKind] = useState<CommunityKind | "">(start ?? "");
  useEffect(() => setKind(start ?? ""), [start]);
  const text = search ?? own;
  const picksKind = !!kinds && kinds.length > 1;
  const list = useCommunityBrowser({
    t,
    place,
    kinds: picksKind && kind ? [kind] : kinds,
    text,
    errorText: communityErrorText,
  });
  const first = grid ? FIRST * 2 : FIRST;
  const [limit, setLimit] = useState(first);
  const asked = `${text.trim()}|${kind}|${list.language}|${kinds?.join(",") ?? ""}`;
  useEffect(() => setLimit(first), [asked, first]);

  return (
    <section className={`flex flex-col gap-1 ${className}`}>
      <div className="flex flex-wrap items-center gap-2">
        {grid ? (
          <span className="me-auto">
            <SectionTitle
              icon={<Users />}
              title={t("Community add-ons")}
              count={list.rows.length || undefined}
              subtitle={t("Made by other people, not by Pier.")}
            />
          </span>
        ) : (
          <h2 className="me-auto text-[20px] font-semibold leading-7 text-ink">
            {t("Community add-ons")}
          </h2>
        )}
        {picksKind && (
          <Dropdown
            size="sm"
            className={`${DROPDOWN} w-[160px]`}
            ariaLabel={t("Type")}
            value={kind}
            options={[
              { value: "", label: t("All") },
              ...kinds.map((value) => ({ value, label: communityKindLabel(t, value) })),
            ]}
            onChange={(value) => setKind(value as CommunityKind | "")}
          />
        )}
        {list.languages.length > 1 && (
          <Dropdown
            size="sm"
            className={`${DROPDOWN} w-[190px]`}
            ariaLabel={t("Language")}
            value={list.language}
            options={[
              { value: MY_LANGUAGES, label: t("My languages") },
              { value: ALL_LANGUAGES, label: t("All languages") },
              ...list.languages,
            ]}
            onChange={list.setLanguage}
          />
        )}
      </div>
      {!grid && (
        <p className="text-[14px] leading-5 text-ink-subtle">
          {t("Made by other people, not by Pier.")}
        </p>
      )}
      {search === undefined && (
        <label
          data-search-box=""
          className="mt-3 flex h-11 items-center gap-2.5 rounded-full bg-raised px-4 text-ink-subtle focus-within:ring-2 focus-within:ring-ink/40"
        >
          <Search size={16} aria-hidden />
          <input
            type="search"
            value={own}
            onChange={(event) => setOwn(event.target.value)}
            placeholder={t("Search community add-ons")}
            aria-label={t("Search community add-ons")}
            autoCapitalize="off"
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-subtle"
          />
        </label>
      )}

      {list.rows.length > 0 && grid && (
        <ul className={`mt-5 ${CARD_GRID}`}>
          {list.rows.slice(0, limit).map((addon) => (
            <CommunityCard
              key={addon.id}
              addon={addon}
              languageName={list.languageName}
              added={list.isAdded(addon)}
              working={list.busy === addon.id}
              blocked={list.busy !== null}
              error={list.errors[addon.id]}
              onAdd={() => void list.add(addon)}
            />
          ))}
        </ul>
      )}
      {list.rows.length > 0 && !grid && (
        <ul className="mt-1 divide-y divide-edge-soft">
          {list.rows.slice(0, limit).map((addon) => (
            <Row
              key={addon.id}
              addon={addon}
              languageName={list.languageName}
              added={list.isAdded(addon)}
              working={list.busy === addon.id}
              blocked={list.busy !== null}
              error={list.errors[addon.id]}
              onAdd={() => void list.add(addon)}
            />
          ))}
        </ul>
      )}
      {!list.rows.length && !list.loading && !list.failed.length && (
        <p className="py-5 text-[15px] text-ink-muted">{t("No add-ons match")}</p>
      )}
      {list.loading && (
        <p className="flex items-center gap-2.5 py-4 text-[15px] text-ink-muted" role="status">
          <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden />
          {t("Reading the list…")}
        </p>
      )}
      {list.failed.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-[14px] text-ink-subtle">
          {t("No answer from {names}.", { names: list.failed.join(", ") })}
          <button
            type="button"
            onClick={list.retry}
            className="font-medium text-ink underline-offset-4 hover:underline"
          >
            {t("Try again")}
          </button>
        </p>
      )}
      <div className="flex flex-wrap gap-2 pt-3 empty:hidden">
        {list.rows.length > limit && (
          <button type="button" className={BUTTON} onClick={() => setLimit((n) => n + STEP)}>
            {t("Show {count} more", { count: Math.min(STEP, list.rows.length - limit) })}
          </button>
        )}
        {list.elsewhere > 0 && list.rows.length <= limit && (
          <button type="button" className={BUTTON} onClick={() => list.setLanguage(ALL_LANGUAGES)}>
            {t("{count} more in other languages", { count: list.elsewhere })}
          </button>
        )}
      </div>
      {list.offer && (
        <OfferModal
          offer={list.offer}
          onClose={list.closeOffer}
          onAccept={() => void list.acceptOffer()}
        />
      )}
    </section>
  );
}

function Row({
  addon,
  languageName,
  added,
  working,
  blocked,
  error,
  onAdd,
}: {
  addon: CommunityAddon;
  languageName: (code: string) => string;
  added: boolean;
  working: boolean;
  blocked: boolean;
  error?: string;
  onAdd: () => void;
}) {
  const t = useT();
  return (
    <li className="flex items-center gap-4 py-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center">
        <AddonLogo addonId="community" addonName={addon.name} manifestLogo={addon.icon} size="xl" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-baseline gap-2.5">
          <span className="truncate text-[16px] font-medium leading-6 text-ink">{addon.name}</span>
          <span className="shrink-0 text-[13px] text-ink-subtle">
            {communityNote(t, addon, languageName)}
          </span>
        </span>
        <span className="truncate text-[15px] leading-[22px] text-ink-muted">
          {communityAbout(t, addon)}
        </span>
        {error && (
          <span role="alert" className="text-[14px] leading-5 text-danger">
            {error}
          </span>
        )}
      </div>
      {added ? (
        <span className="px-3.5 text-[14px] text-ink-subtle">{t("Added")}</span>
      ) : (
        <button
          type="button"
          className={BUTTON}
          disabled={blocked}
          aria-label={t("Add {name}", { name: addon.name })}
          onClick={onAdd}
        >
          {working && (
            <Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden />
          )}
          {t("Add")}
        </button>
      )}
    </li>
  );
}

function CommunityCard({
  addon,
  languageName,
  added,
  working,
  blocked,
  error,
  onAdd,
}: {
  addon: CommunityAddon;
  languageName: (code: string) => string;
  added: boolean;
  working: boolean;
  blocked: boolean;
  error?: string;
  onAdd: () => void;
}) {
  const t = useT();
  const spoken = addon.languages.filter((code) => code !== "multi");
  const language =
    spoken.length > 3
      ? t("Many languages")
      : spoken.length
        ? spoken.map(languageName).join(", ")
        : addon.languages.length
          ? t("All languages")
          : undefined;
  return (
    <BrowseCard
      icon={
        <AddonLogo addonId="community" addonName={addon.name} manifestLogo={addon.icon} size="xl" />
      }
      glow={addon.icon}
      name={addon.name}
      by={addon.site ? siteName(addon.site) : addon.author}
      badge={addon.adult ? "18+" : undefined}
      about={addon.summary}
      language={language}
      chips={addon.plugin === "site" ? [] : addon.kinds.map((kind) => communityKindLabel(t, kind))}
      family={addon.family}
      added={added}
      working={working}
      blocked={blocked}
      error={error}
      addLabel={t("Add {name}", { name: addon.name })}
      onAdd={onAdd}
    />
  );
}
