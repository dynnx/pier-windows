import { useEffect, useRef, useState } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { ChevronDown, Plus, Zap } from "lucide-react";
import { Poster, usePosterChain } from "@/components/poster";
import {
  Badge,
  Button,
  Dialog,
  SegmentedPills,
  Select,
  SettingsSection,
  SettingsRow,
  Skeleton,
  Toggle,
  staggerStyle,
} from "@/components/studio";
import {
  DEFAULT_RULE_OPTIONS,
  addAutoDownload,
  autoDlList,
  updateAutoDownload,
  type AutoDlRuleOptions,
  type AutoDlSeries,
  type AutoDlStop,
} from "@/lib/auto-download";
import { useDownloadProfiles } from "@/lib/auto-download/profiles";
import { previewRule, type RulePreview } from "@/lib/auto-download/runner";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { savesOnServer } from "@/lib/server/saved";
import { useSettings } from "@/lib/settings";
import { P2P_OPTIONS, QUALITY_OPTIONS, STOP_OPTIONS, stopEquals } from "../auto-download-controls";
import { saveAutoDownloadChange } from "../auto-download-feedback";
import { episodeCode, inputClass } from "./format";
import { ProfileDialog } from "./profile-dialog";
import { TitleSearch } from "./title-search";
import { BackLink } from "./transfer-detail";

type Draft = AutoDlRuleOptions & {
  meta: Pick<Meta, "id" | "name" | "poster" | "type"> | null;
  allowP2p: boolean;
  maxHeight: number | null;
  stop: AutoDlStop;
};

function draftFrom(rule: AutoDlSeries | null): Draft {
  if (!rule)
    return {
      ...DEFAULT_RULE_OPTIONS,
      meta: null,
      allowP2p: false,
      maxHeight: null,
      stop: { kind: "off" },
    };
  return {
    meta: { id: rule.id, name: rule.title, poster: rule.poster, type: rule.type as Meta["type"] },
    profileId: rule.profileId,
    releaseName: rule.releaseName,
    episodes: rule.episodes,
    saveTo: rule.saveTo,
    askFirst: rule.askFirst,
    skipFiller: rule.skipFiller,
    replaceBetter: rule.replaceBetter,
    allowP2p: rule.allowP2p,
    maxHeight: rule.maxHeight,
    stop: rule.stop,
  };
}

function optionsOf(d: Draft) {
  return {
    profileId: d.profileId,
    releaseName: d.releaseName?.trim() || null,
    episodes: d.episodes,
    saveTo: d.saveTo?.trim() || null,
    askFirst: d.askFirst,
    skipFiller: d.skipFiller,
    replaceBetter: d.replaceBetter,
    allowP2p: d.allowP2p,
    maxHeight: d.maxHeight,
    stop: d.stop,
  };
}

/** The series a preview runs on: the saved rule with the draft applied, or a fresh one. */
function previewSeries(d: Draft, saved: AutoDlSeries | null): AutoDlSeries | null {
  if (!d.meta) return null;
  const base: AutoDlSeries = saved ?? {
    id: d.meta.id,
    title: d.meta.name,
    poster: d.meta.poster,
    type: d.meta.type,
    addedAt: Date.now(),
    allowP2p: false,
    maxHeight: null,
    stop: { kind: "off" },
    lastCheckedAt: null,
    lastGrabbed: null,
    grabbedCount: 0,
    grabbedKeys: [],
    nextAirDate: null,
    imdbId: d.meta.id.startsWith("tt") ? d.meta.id : null,
    lastError: null,
    ...DEFAULT_RULE_OPTIONS,
  };
  return { ...base, ...optionsOf(d) };
}

/** New or edited automatic download rule, as its own page with a Try it panel. */
export function RuleEditor({ ruleId, onDone }: { ruleId: string | null; onDone: () => void }) {
  const t = useT();
  const saved = ruleId ? (autoDlList().find((r) => r.id === ruleId) ?? null) : null;
  const [draft, setDraft] = useState<Draft>(() => draftFrom(saved));
  const [choosing, setChoosing] = useState(false);
  const [newProfile, setNewProfile] = useState(false);
  const profiles = useDownloadProfiles();
  const { settings } = useSettings();
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const editing = saved != null;
  const duplicate =
    !editing && draft.meta != null && autoDlList().some((r) => r.id === draft.meta?.id);

  const save = () => {
    const meta = draft.meta;
    if (!meta || duplicate) return;
    const ok = saveAutoDownloadChange(() => {
      if (editing) updateAutoDownload(saved.id, optionsOf(draft));
      else addAutoDownload(meta as Meta, optionsOf(draft));
    });
    if (ok) onDone();
  };

  const browse = async () => {
    try {
      const picked = await openDialog({
        directory: true,
        defaultPath: draft.saveTo || settings.downloadDir || undefined,
      });
      if (typeof picked === "string") set({ saveTo: picked });
    } catch {
      /* the folder field can still be typed into */
    }
  };

  const profileOptions = [
    { value: "", label: t("No profile") },
    ...profiles.map((p) => ({ value: p.id, label: p.name || t("Untitled profile") })),
  ];

  return (
    <div className="studio-anim-fade-in -mb-24 flex min-h-[calc(100%+6rem)] flex-col">
      <div className="flex-1 px-[var(--studio-page-x)] pb-[var(--harbor-music-dock,0px)] pt-[var(--studio-page-top)]">
        <BackLink label={t("Automatic downloads")} onClick={onDone} />
        <h1 className="mb-8 mt-3 text-[length:var(--studio-text-title)] font-semibold leading-8 tracking-[-0.01em] text-ink">
          {editing ? t("Edit rule") : t("New rule")}
        </h1>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            <SettingsSection title={t("What to follow")}>
              <SettingsRow
                title={t("Title")}
                control={
                  editing ? (
                    <TitleChip meta={draft.meta} />
                  ) : (
                    <Button
                      variant="secondary"
                      iconEnd={<ChevronDown size={14} aria-hidden />}
                      onClick={() => setChoosing(true)}
                    >
                      {draft.meta ? <TitleChip meta={draft.meta} bare /> : t("Choose a title")}
                    </Button>
                  )
                }
              />
              <SettingsRow
                title={t("Name in release lists")}
                description={t(
                  "Releases are found by this name. Change it when releases use another name.",
                )}
                control={
                  <input
                    data-tv-text-field=""
                    className={`${inputClass} w-56`}
                    value={draft.releaseName ?? ""}
                    placeholder={draft.meta?.name ?? ""}
                    aria-label={t("Name in release lists")}
                    onChange={(e) => set({ releaseName: e.target.value })}
                  />
                }
              />
              <SettingsRow
                title={t("Episodes")}
                control={
                  <Select
                    label={t("Episodes")}
                    value={draft.episodes}
                    options={[
                      { value: "new", label: t("New episodes") },
                      { value: "all", label: t("Every episode") },
                    ]}
                    onChange={(v) => set({ episodes: v === "all" ? "all" : "new" })}
                    width={180}
                  />
                }
              />
              <SettingsRow
                title={t("Stop")}
                control={
                  <Select
                    label={t("Stop")}
                    value={String(STOP_OPTIONS.findIndex((o) => stopEquals(o.value, draft.stop)))}
                    options={STOP_OPTIONS.map((o, i) => ({ value: String(i), label: t(o.label) }))}
                    onChange={(v) =>
                      set({ stop: STOP_OPTIONS[Number(v)]?.value ?? { kind: "off" } })
                    }
                    width={220}
                  />
                }
              />
            </SettingsSection>

            <SettingsSection title={t("How")}>
              <SettingsRow
                title={t("Profile")}
                description={t(
                  "Decides which releases to pick, such as quality, language and groups.",
                )}
                control={
                  <>
                    <Select
                      label={t("Profile")}
                      value={draft.profileId ?? ""}
                      options={profileOptions}
                      onChange={(v) => set({ profileId: v || null })}
                      width={170}
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Plus size={14} aria-hidden />}
                      onClick={() => setNewProfile(true)}
                    >
                      {t("New profile")}
                    </Button>
                  </>
                }
              />
              <SettingsRow
                title={t("Quality")}
                control={
                  <Select
                    label={t("Quality")}
                    value={String(draft.maxHeight ?? "")}
                    options={QUALITY_OPTIONS.map((o) => ({
                      value: String(o.value ?? ""),
                      label: t(o.label),
                    }))}
                    onChange={(v) => set({ maxHeight: v ? Number(v) : null })}
                    width={180}
                  />
                }
              />
              <SettingsRow
                title={t("Sources")}
                description={t(
                  "Cached sources download from your debrid service. Peer-to-peer downloads use the built-in torrent client.",
                )}
                control={
                  <Select
                    label={t("Sources")}
                    value={draft.allowP2p ? "p2p" : "cached"}
                    options={P2P_OPTIONS.map((o) => ({
                      value: o.value ? "p2p" : "cached",
                      label: t(o.label),
                    }))}
                    onChange={(v) => set({ allowP2p: v === "p2p" })}
                    width={200}
                  />
                }
              />
              {!savesOnServer() && (
              <SettingsRow
                title={t("Save to")}
                description={t(
                  "The folder new files go to. Leave it empty to use the download location.",
                )}
                control={
                  <>
                    <input
                      data-tv-text-field=""
                      className={`${inputClass} w-56`}
                      value={draft.saveTo ?? ""}
                      placeholder={t("Download location")}
                      aria-label={t("Save to")}
                      onChange={(e) => set({ saveTo: e.target.value })}
                    />
                    <Button variant="secondary" size="sm" onClick={() => void browse()}>
                      {t("Browse")}
                    </Button>
                  </>
                }
              />
              )}
              <SettingsRow
                title={t("Before downloading")}
                control={
                  <SegmentedPills
                    size="sm"
                    label={t("Before downloading")}
                    value={draft.askFirst ? "ask" : "now"}
                    options={[
                      { id: "now", label: t("Download right away") },
                      { id: "ask", label: t("Ask me") },
                    ]}
                    onChange={(v) => set({ askFirst: v === "ask" })}
                  />
                }
              />
              <SettingsRow
                title={t("Skip filler episodes")}
                description={t(
                  "Episodes that aren't in the original story aren't downloaded. Works for anime.",
                )}
                control={
                  <Toggle
                    label={t("Skip filler episodes")}
                    checked={draft.skipFiller}
                    onChange={(on) => set({ skipFiller: on })}
                  />
                }
              />
              <SettingsRow
                title={t("Replace files with better releases")}
                description={t("When a better release appears, download it and replace the files.")}
                control={
                  <Toggle
                    label={t("Replace files with better releases")}
                    checked={draft.replaceBetter}
                    onChange={(on) => set({ replaceBetter: on })}
                  />
                }
              />
            </SettingsSection>
          </div>
          <TryItPanel series={previewSeries(draft, saved)} />
        </div>
      </div>

      <div className="sticky bottom-[calc(var(--harbor-music-dock,0px)-6rem)] z-10 mt-6 flex items-center gap-3 border-t border-edge-soft bg-canvas/95 px-[var(--studio-page-x)] py-3 backdrop-blur-md">
        <p className="min-w-0 flex-1 truncate text-[12.5px] text-ink-muted">
          {!draft.meta
            ? t("Choose a title to save the rule.")
            : duplicate
              ? t("This title already has a rule.")
              : ""}
        </p>
        <Button variant="ghost" onClick={onDone}>
          {t("Cancel")}
        </Button>
        <Button variant="primary" disabled={!draft.meta || duplicate} onClick={save}>
          {t("Save rule")}
        </Button>
      </div>

      {choosing && (
        <Dialog onClose={() => setChoosing(false)} title={t("Choose a title")} width={520}>
          <TitleSearch
            seriesOnly
            autoFocus
            onPick={(m) => {
              set({ meta: { id: m.id, name: m.name, poster: m.poster, type: m.type } });
              setChoosing(false);
            }}
          />
        </Dialog>
      )}
      {newProfile && (
        <ProfileDialog
          profileId={null}
          onClose={() => setNewProfile(false)}
          onSaved={(id) => set({ profileId: id })}
        />
      )}
    </div>
  );
}

function TitleChip({
  meta,
  bare = false,
}: {
  meta: Pick<Meta, "id" | "name" | "poster"> | null;
  bare?: boolean;
}) {
  const { settings } = useSettings();
  const poster = usePosterChain(settings.rpdbKey, meta?.id ?? "", meta?.poster, "series");
  if (!meta) return null;
  return (
    <span
      className={`inline-flex max-w-[260px] items-center gap-2 ${bare ? "" : "text-[13px] text-ink"}`}
    >
      <span className="h-6 w-4 shrink-0 overflow-hidden rounded-[3px]">
        <Poster src={poster.src} onError={poster.onError} seed={meta.id} ratio="portrait" />
      </span>
      <span className="truncate">{meta.name}</span>
    </span>
  );
}

function TryItPanel({ series }: { series: AutoDlSeries | null }) {
  const t = useT();
  const [state, setState] = useState<
    { kind: "idle" } | { kind: "loading" } | { kind: "done"; preview: RulePreview | null }
  >({ kind: "idle" });
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const run = () => {
    if (!series) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setState({ kind: "loading" });
    void previewRule(series, controller.signal)
      .catch(() => null)
      .then((preview) => {
        if (!controller.signal.aborted) setState({ kind: "done", preview });
      });
  };

  return (
    <aside className="h-fit rounded-[var(--studio-radius-lg)] bg-surface p-5 lg:sticky lg:top-6">
      <h3 className="text-[15px] font-semibold text-ink">{t("Try it")}</h3>
      <p className="mt-1 text-[12.5px] leading-5 text-ink-muted">
        {t("See what these settings would download now.")}
      </p>
      <Button
        variant="secondary"
        className="mt-4 w-full"
        icon={<Zap size={14} aria-hidden />}
        disabled={!series}
        loading={state.kind === "loading"}
        onClick={run}
      >
        {t("Check releases now")}
      </Button>
      {state.kind === "loading" && (
        <div className="mt-4 flex flex-col gap-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-12" rounded="md" />
          ))}
        </div>
      )}
      {state.kind === "done" && (
        <div className="studio-anim-fade-in mt-4 flex flex-col gap-3">
          {!state.preview ? (
            <p className="text-[12.5px] text-danger">{t("Couldn't load episodes")}</p>
          ) : state.preview.nothingDue ? (
            <p className="text-[12.5px] text-ink-muted">
              {t("No episode is due right now. New episodes download when they air.")}
            </p>
          ) : (
            <ul className="studio-stagger flex flex-col gap-3">
              {state.preview.episodes.map((ep, i) => (
                <li key={`${ep.season}:${ep.episode}`} style={staggerStyle(i)}>
                  <p className="truncate text-[12.5px] font-medium text-ink">
                    {[episodeCode(ep.season, ep.episode), ep.name].filter(Boolean).join(" · ")}
                  </p>
                  {ep.picks.length === 0 ? (
                    <p className="text-[12px] text-ink-subtle">{t("No sources found")}</p>
                  ) : (
                    ep.picks.map((pick, j) => (
                      <div key={j} className="mt-1 flex items-start gap-2">
                        <span className="min-w-0 flex-1 break-all text-[12px] leading-[17px] text-ink-muted">
                          {pick.release || pick.label}
                        </span>
                        <Badge tone={pick.cached ? "success" : "outline"}>
                          {pick.cached ? t("Cached") : t("P2P")}
                        </Badge>
                      </div>
                    ))
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </aside>
  );
}
