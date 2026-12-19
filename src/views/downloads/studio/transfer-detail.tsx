import type { ReactNode } from "react";
import { ChevronLeft, Ellipsis, FolderOpen, Pause, Play, RotateCcw } from "lucide-react";
import { Poster, usePosterChain } from "@/components/poster";
import { Button, EmptyState, IconButton, staggerStyle } from "@/components/studio";
import { useContextMenu } from "@/lib/context-menu";
import { downloadCapabilities, SHOW_FILE_LABEL, useDownloads } from "@/lib/download/downloads-store";
import { useT, useUiLanguage } from "@/lib/i18n";
import { isSavedUrl } from "@/lib/server/saved";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { useDownloadItemActions } from "../download-actions";
import { fmtBytes, fmtEta, fmtSpeed } from "../downloads-format";
import { relativeFromNow } from "./format";
import { TransferStatus, transferName, useTransferClient } from "./transfer-row";
import { useNow } from "../auto-download-controls";

export function BackLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-ms-1.5 inline-flex items-center gap-0.5 rounded-full py-1 pe-2 ps-1 text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
    >
      <ChevronLeft size={16} aria-hidden className="rtl:rotate-180" />
      {label}
    </button>
  );
}

function Stat({ label, value, index }: { label: string; value: ReactNode; index: number }) {
  return (
    <div
      style={staggerStyle(index)}
      className="flex min-w-[120px] flex-1 flex-col gap-1 rounded-[var(--studio-radius-lg)] bg-surface px-4 py-3"
    >
      <span className="text-[12px] text-ink-subtle">{label}</span>
      <span className="truncate text-[15px] font-medium tabular-nums text-ink">{value || "—"}</span>
    </div>
  );
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-6 border-b border-edge-soft py-3 last:border-b-0">
      <dt className="w-32 shrink-0 text-[13px] text-ink-subtle">{label}</dt>
      <dd className="min-w-0 flex-1 break-words text-[13px] text-ink">{children}</dd>
    </div>
  );
}

/** One transfer on its own page: live stats, the title it is for and its file details. */
export function TransferDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const t = useT();
  const items = useDownloads();
  const d = items.find((item) => item.id === id) ?? null;
  return d ? (
    <Detail key={d.id} d={d} onBack={onBack} />
  ) : (
    <div className="studio-anim-fade-in px-[var(--studio-page-x)] pt-[var(--studio-page-top)]">
      <BackLink label={t("Downloads")} onClick={onBack} />
      <EmptyState title={t("This download no longer exists.")} />
    </div>
  );
}

function Detail({
  d,
  onBack,
}: {
  d: NonNullable<ReturnType<typeof useDownloads>[number]>;
  onBack: () => void;
}) {
  const t = useT();
  const lang = useUiLanguage();
  const now = useNow(30_000);
  const { settings } = useSettings();
  const { openMeta } = useView();
  const contextMenu = useContextMenu();
  const { source, run, pending } = useDownloadItemActions(d.id, d.title);
  const caps = downloadCapabilities(d.id);
  const client = useTransferClient(d);
  const kind = d.season != null ? "series" : "movie";
  const poster = usePosterChain(settings.rpdbKey, d.metaId, d.poster ?? undefined, kind);
  const active = d.status === "downloading" || d.status === "paused";
  const pct = Math.round(d.ratio * 100);
  const startedAt = new Intl.DateTimeFormat(lang, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d.startedAt);

  const primary =
    active && (caps?.pause || caps?.resume) ? (
      <Button
        variant="secondary"
        disabled={pending}
        icon={
          d.status === "paused" ? <Play size={15} aria-hidden /> : <Pause size={15} aria-hidden />
        }
        onClick={() => run(d.status === "paused" ? "resume" : "pause")}
      >
        {d.status === "paused" ? t("Resume") : t("Pause")}
      </Button>
    ) : d.status === "done" && d.kind !== "ebook" && caps?.play ? (
      <Button
        variant="primary"
        disabled={pending}
        icon={<Play size={15} aria-hidden />}
        onClick={() => run("play")}
      >
        {t("Play")}
      </Button>
    ) : caps?.retry ? (
      <Button
        variant="secondary"
        disabled={pending}
        icon={<RotateCcw size={15} aria-hidden />}
        onClick={() => run("retry")}
      >
        {t("Retry")}
      </Button>
    ) : null;

  return (
    <div className="studio-anim-fade-in px-[var(--studio-page-x)] pt-[var(--studio-page-top)]">
      <BackLink label={t("Downloads")} onClick={onBack} />
      <div className="mt-3 flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-[length:var(--studio-text-title)] font-semibold leading-8 tracking-[-0.01em] text-ink">
            {transferName(d)}
          </h1>
          <div className="mt-1.5">
            <TransferStatus d={d} />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {primary}
          <IconButton
            label={t("More actions")}
            variant="secondary"
            icon={<Ellipsis size={16} aria-hidden />}
            aria-haspopup="menu"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              contextMenu.openAt({ x: rect.left, y: rect.bottom }, source);
            }}
          />
        </div>
      </div>

      {active && (
        <div className="mt-6 h-[3px] w-full overflow-hidden rounded-full bg-raised">
          <div
            className="h-full rounded-full bg-ink transition-[width] duration-500 ease-out"
            style={{ width: `${Math.max(1, pct)}%` }}
          />
        </div>
      )}

      <div className="studio-stagger mt-6 flex flex-wrap gap-3">
        <Stat index={0} label={t("Progress")} value={`${pct}%`} />
        <Stat
          index={1}
          label={t("Down")}
          value={d.status === "downloading" ? fmtSpeed(d.bytesPerSec) : ""}
        />
        <Stat index={2} label={t("Downloaded")} value={fmtBytes(d.receivedBytes)} />
        <Stat index={3} label={t("Size")} value={fmtBytes(d.totalBytes)} />
        <Stat index={4} label={t("Time left")} value={active ? fmtEta(d) : ""} />
      </div>
      <p className="mt-2 text-[12px] text-ink-subtle">
        {t("Started {when}", { when: relativeFromNow(d.startedAt, now) })}
      </p>

      <section className="mt-8">
        <h2 className="mb-3 text-[15px] font-semibold text-ink">{t("For")}</h2>
        <button
          type="button"
          onClick={() =>
            openMeta({ id: d.metaId, type: kind, name: d.title, poster: d.poster ?? undefined })
          }
          className="inline-flex max-w-full items-center gap-3 rounded-full bg-elevated py-1.5 pe-4 ps-1.5 text-start transition-colors hover:bg-raised"
        >
          <span className="h-8 w-8 shrink-0 overflow-hidden rounded-full">
            <Poster src={poster.src} onError={poster.onError} seed={d.metaId} ratio="square" />
          </span>
          <span className="truncate text-[13px] font-medium text-ink">
            {[d.title, d.subtitle].filter(Boolean).join(" · ")}
          </span>
        </button>
      </section>

      <section className="mt-8 max-w-3xl">
        <h2 className="mb-1 text-[15px] font-semibold text-ink">{t("Details")}</h2>
        <dl>
          <DetailRow label={t("Client")}>{client}</DetailRow>
          {d.streamLabel && <DetailRow label={t("Source")}>{d.streamLabel}</DetailRow>}
          <DetailRow label={t("Save to")}>
            <span className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 break-all text-ink-muted">
                {isSavedUrl(d.path) ? t("On the server") : d.path}
              </span>
              {caps?.reveal && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<FolderOpen size={14} aria-hidden />}
                  onClick={() => run("reveal")}
                >
                  {t(SHOW_FILE_LABEL)}
                </Button>
              )}
            </span>
          </DetailRow>
          <DetailRow label={t("Started at")}>{startedAt}</DetailRow>
          {d.error && (
            <DetailRow label={t("Error")}>
              <span className="text-danger">{d.error}</span>
            </DetailRow>
          )}
        </dl>
      </section>
    </div>
  );
}
