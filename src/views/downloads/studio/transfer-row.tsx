import type { CSSProperties } from "react";
import { Check, CircleAlert, Ellipsis, LoaderCircle, Pause, Play, RotateCcw } from "lucide-react";
import { Poster, usePosterChain } from "@/components/poster";
import { IconButton } from "@/components/studio";
import { useContextMenu } from "@/lib/context-menu";
import { downloadCapabilities, type DownloadItem } from "@/lib/download/downloads-store";
import { debridServiceName } from "@/lib/debrid/stopped";
import { useT } from "@/lib/i18n";
import { isSavedUrl } from "@/lib/server/saved";
import { useSettings } from "@/lib/settings";
import { useDownloadItemActions } from "../download-actions";
import { fmtBytes, fmtEta, fmtSpeed } from "../downloads-format";
import { DownloadSelectionCheck } from "../selection-check";
import { folderName } from "./format";

const DEBRID_SLUGS = new Set(["rd", "tb", "ad", "pm", "dl"]);
const isDebridSlug = (via: string): boolean => DEBRID_SLUGS.has(via);

/** The name a transfer is shown by: its file name, else its title. */
export function transferName(d: DownloadItem): string {
  if (isSavedUrl(d.path)) return [d.title, d.subtitle].filter(Boolean).join(" · ");
  return (d.path && folderName(d.path)) || d.title;
}

export function useTransferClient(d: DownloadItem): string {
  const t = useT();
  if (d.kind === "ebook") return t("Book");
  if (d.via && isDebridSlug(d.via)) return debridServiceName(d.via);
  if (d.torrentInfoHash || d.via === "p2p") return t("Built-in torrent client");
  return t("Direct download");
}

export function TransferStatus({ d }: { d: DownloadItem }) {
  const t = useT();
  const base = "flex items-center gap-1.5 text-[12.5px]";
  switch (d.status) {
    case "downloading":
      return (
        <span className={`${base} text-ink`}>
          <LoaderCircle size={14} className="animate-spin motion-reduce:animate-none" aria-hidden />
          {d.phaseLabel ? t(d.phaseLabel) : t("Downloading")}
        </span>
      );
    case "paused":
      return (
        <span className={`${base} text-ink-muted`}>
          <Pause size={13} aria-hidden />
          {t("Paused")}
        </span>
      );
    case "done":
      return (
        <span className={`${base} text-ink-muted`}>
          <Check size={14} className="text-success" aria-hidden />
          {t("Completed")}
        </span>
      );
    case "error":
      return (
        <span className={`${base} text-danger`}>
          <CircleAlert size={14} aria-hidden />
          {t("Failed")}
        </span>
      );
    case "interrupted":
      return (
        <span className={`${base} text-amber-300/90`}>
          <CircleAlert size={14} aria-hidden />
          {t("Interrupted")}
        </span>
      );
    default:
      return <span className={`${base} text-ink-subtle`}>{t("Canceled")}</span>;
  }
}

export function TransferRow({
  d,
  style,
  selected,
  onToggleSelection,
  onOpen,
}: {
  d: DownloadItem;
  style?: CSSProperties;
  selected: boolean;
  onToggleSelection?: () => void;
  onOpen: () => void;
}) {
  const t = useT();
  const { settings } = useSettings();
  const contextMenu = useContextMenu();
  const { source, run, pending } = useDownloadItemActions(d.id, d.title);
  const caps = downloadCapabilities(d.id);
  const client = useTransferClient(d);
  const poster = usePosterChain(
    settings.rpdbKey,
    d.metaId,
    d.poster ?? undefined,
    d.season != null ? "series" : "movie",
  );
  const isEBook = d.kind === "ebook";
  const active = d.status === "downloading" || d.status === "paused";
  const pct = Math.round(d.ratio * 100);
  const sizeLine =
    d.totalBytes != null
      ? t("{done} of {total}", {
          done: fmtBytes(d.receivedBytes) || "0 KB",
          total: fmtBytes(d.totalBytes),
        })
      : fmtBytes(d.receivedBytes);
  const eta = fmtEta(d);

  const activate = onToggleSelection ?? onOpen;

  return (
    <li
      style={style}
      tabIndex={0}
      data-tv-nav-cell=""
      role={onToggleSelection ? "checkbox" : "button"}
      aria-checked={onToggleSelection ? selected : undefined}
      aria-label={`${d.title}${d.subtitle ? ` ${d.subtitle}` : ""}`}
      onClick={activate}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          activate();
        }
      }}
      onContextMenu={(e) => {
        if (onToggleSelection) e.preventDefault();
        else contextMenu.open(e, source);
      }}
      className={`group flex cursor-pointer items-center gap-4 rounded-[var(--studio-radius-lg)] px-3 py-2.5 transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink ${
        selected ? "bg-raised" : "hover:bg-[var(--studio-hover)]"
      }`}
    >
      {onToggleSelection && <DownloadSelectionCheck checked={selected} />}
      <div className="h-14 w-10 shrink-0 overflow-hidden rounded-[var(--studio-radius-sm)] bg-elevated">
        <Poster
          src={isEBook ? (d.poster ?? undefined) : poster.src}
          onError={isEBook ? undefined : poster.onError}
          seed={d.metaId}
          ratio="portrait"
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[13.5px] font-medium text-ink">{transferName(d)}</span>
        <span className="truncate text-[12.5px] text-ink-muted">
          {[d.title, d.subtitle].filter(Boolean).join(" · ")}
        </span>
        <span className="truncate text-[12px] text-ink-subtle">
          {[client, d.streamLabel].filter(Boolean).join(" · ")}
        </span>
      </div>
      <div className="hidden w-[260px] shrink-0 flex-col gap-1.5 text-[12px] tabular-nums text-ink-muted md:flex">
        {active ? (
          <>
            <div className="h-[3px] w-full overflow-hidden rounded-full bg-raised">
              <div
                className="h-full rounded-full bg-ink transition-[width] duration-500 ease-out"
                style={{ width: `${Math.max(1, pct)}%` }}
              />
            </div>
            <span className="truncate">
              {[
                d.status === "downloading" && fmtSpeed(d.bytesPerSec)
                  ? t("{speed} down", { speed: fmtSpeed(d.bytesPerSec) })
                  : null,
                `${pct}%`,
              ]
                .filter(Boolean)
                .join("  ·  ")}
            </span>
            <span className="truncate text-ink-subtle">
              {[sizeLine, eta].filter(Boolean).join(", ")}
            </span>
          </>
        ) : d.status === "error" ? (
          <span className="line-clamp-2 text-danger">{d.error ?? t("download error")}</span>
        ) : d.status === "interrupted" ? (
          <span className="text-ink-subtle">{t("Interrupted: re-download to finish")}</span>
        ) : (
          <span className="truncate text-ink-subtle">
            {fmtBytes(d.totalBytes ?? d.receivedBytes)}
          </span>
        )}
      </div>
      <div className="hidden w-[118px] shrink-0 sm:block">
        <TransferStatus d={d} />
      </div>
      <div
        className={`flex shrink-0 items-center gap-0.5 transition-opacity ${onToggleSelection ? "pointer-events-none opacity-0" : ""}`}
        onClick={(e) => e.stopPropagation()}
        inert={!!onToggleSelection}
      >
        {active && (caps?.pause || caps?.resume) && (
          <IconButton
            label={d.status === "paused" ? t("Resume download") : t("Pause download")}
            icon={
              d.status === "paused" ? (
                <Play size={15} aria-hidden />
              ) : (
                <Pause size={15} aria-hidden />
              )
            }
            disabled={pending}
            onClick={() => run(d.status === "paused" ? "resume" : "pause")}
          />
        )}
        {d.status === "done" && !isEBook && caps?.play && (
          <IconButton
            label={t("Play")}
            icon={<Play size={15} aria-hidden />}
            disabled={pending}
            onClick={() => run("play")}
          />
        )}
        {caps?.retry && (
          <IconButton
            label={t("Retry download")}
            icon={<RotateCcw size={15} aria-hidden />}
            disabled={pending}
            onClick={() => run("retry")}
          />
        )}
        <IconButton
          label={t("More actions")}
          icon={<Ellipsis size={16} aria-hidden />}
          aria-haspopup="menu"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            contextMenu.openAt({ x: rect.left, y: rect.bottom }, source);
          }}
        />
      </div>
    </li>
  );
}
