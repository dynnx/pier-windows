import { useMemo, useState } from "react";
import { CheckSquare2, CloudDownload, Ellipsis, WifiOff, X } from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  SegmentedPills,
  staggerStyle,
  type TabItem,
} from "@/components/studio";
import { useContextMenu } from "@/lib/context-menu";
import {
  subscribeDownloads,
  useDownloads,
  type DownloadItem,
} from "@/lib/download/downloads-store";
import { useT } from "@/lib/i18n";
import { useOfflineByChoice } from "@/lib/offline-mode";
import { useSessionState } from "@/lib/session-state";
import { useDownloadActions } from "../download-actions";
import { fmtBytes, fmtSpeed } from "../downloads-format";
import { matchesDownloadFilter, type DownloadsFilter } from "../downloads-visibility";
import { Recordings } from "../recordings";
import { selectedVisibleIds, toggleDownloadSelection } from "../selection";
import {
  DOWNLOADS_DEMO,
  DemoControlsContext,
  demoControls,
  demoPeers,
  useDemoTransfers,
} from "./demo-transfers";
import { TransferHub } from "./transfer-hub";
import { TransferRow } from "./transfer-row";
import { useTorrentPeers } from "./use-torrent-peers";

function statusRank(s: DownloadItem["status"]): number {
  return s === "downloading" || s === "paused" ? 0 : s === "error" || s === "interrupted" ? 1 : 2;
}

/** The Transfers tab: Downloading, Up next, Needs attention and Finished as sections, or one
 * filtered list while several are being selected. */
export function TransfersTab({
  onOpen,
  active,
}: {
  onOpen: (id: string) => void;
  active: boolean;
}) {
  const t = useT();
  const stored = useDownloads();
  const demoItems = useDemoTransfers();
  const items = DOWNLOADS_DEMO ? demoItems : stored;
  const enginePeers = useTorrentPeers(items, active && !DOWNLOADS_DEMO);
  const peers = DOWNLOADS_DEMO ? demoPeers(items) : enginePeers;
  const offline = useOfflineByChoice();
  const contextMenu = useContextMenu();
  const { batchActions } = useDownloadActions();
  const [filter, setFilter] = useSessionState<DownloadsFilter>("downloads.studio.filter", "active");
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const counts = useMemo(() => {
    const count = (f: DownloadsFilter) => items.filter((d) => matchesDownloadFilter(d, f)).length;
    return {
      active: count("active"),
      issues: count("issues"),
      saved: count("saved"),
      all: count("all"),
      canceled: count("canceled"),
    };
  }, [items]);

  // An empty Active tab falls through to All, so the page never opens on nothing.
  const effective: DownloadsFilter =
    filter === "active" && counts.active === 0 && counts.all > 0
      ? "all"
      : filter === "canceled" && counts.canceled === 0
        ? "all"
        : filter;

  const visible = useMemo(
    () =>
      items
        .filter((d) => matchesDownloadFilter(d, effective))
        .sort((a, b) => statusRank(a.status) - statusRank(b.status) || b.startedAt - a.startedAt),
    [items, effective],
  );
  const visibleIds = visible.map((d) => d.id);
  const selected = selectedVisibleIds(visibleIds, selectedIds);

  const options: TabItem<DownloadsFilter>[] = [
    { id: "active", label: t("Active"), count: counts.active },
    { id: "issues", label: t("Needs attention"), count: counts.issues },
    { id: "saved", label: t("Completed"), count: counts.saved },
    { id: "all", label: t("All"), count: counts.all },
    ...(counts.canceled > 0
      ? [{ id: "canceled" as const, label: t("Canceled"), count: counts.canceled }]
      : []),
  ];

  const totalBps = items.reduce(
    (sum, d) => (d.status === "downloading" ? sum + d.bytesPerSec : sum),
    0,
  );
  const savedBytes = items.reduce(
    (sum, d) => (d.status === "done" ? sum + (d.totalBytes ?? d.receivedBytes) : sum),
    0,
  );

  const changeFilter = (next: DownloadsFilter) => {
    setFilter(next);
    setSelectedIds(new Set());
  };

  const openSelectedActions = (anchor: HTMLButtonElement) => {
    if (selected.length === 0) return;
    const snapshot = [...selected];
    const rect = anchor.getBoundingClientRect();
    contextMenu.openAt(
      { x: rect.left, y: rect.bottom },
      {
        kind: "actions",
        id: "downloads:selection",
        label: t("Selected downloads"),
        subscribe: subscribeDownloads,
        actions: () => batchActions(snapshot, t("Selected downloads"), "selection"),
      },
    );
  };

  const selectButton = items.length > 0 && (
    <Button
      variant="ghost"
      size="sm"
      aria-pressed={selectionMode}
      icon={selectionMode ? <X size={14} aria-hidden /> : <CheckSquare2 size={14} aria-hidden />}
      onClick={() => {
        setSelectionMode((v) => !v);
        setSelectedIds(new Set());
      }}
    >
      {selectionMode ? t("Done selecting") : t("Select multiple")}
    </Button>
  );

  if (!selectionMode)
    return (
      <DemoControlsContext.Provider value={DOWNLOADS_DEMO ? demoControls : null}>
        <div className="flex flex-col gap-5">
          {(offline || items.length > 0) && (
            <div className="flex items-center justify-end gap-3">
              {offline && (
                <Badge tone="outline">
                  <WifiOff size={11} aria-hidden />
                  {t("Offline mode")}
                </Badge>
              )}
              {selectButton}
            </div>
          )}
          <TransferHub items={items} peers={peers} onOpen={onOpen} />
          <Recordings />
        </div>
      </DemoControlsContext.Provider>
    );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedPills
          options={options}
          value={effective}
          onChange={changeFilter}
          label={t("Show downloads")}
        />
        <div className="ms-auto flex items-center gap-3 text-[12.5px] tabular-nums text-ink-subtle">
          {offline && (
            <Badge tone="outline">
              <WifiOff size={11} aria-hidden />
              {t("Offline mode")}
            </Badge>
          )}
          {totalBps > 0 && <span>↓ {fmtSpeed(totalBps)}</span>}
          {savedBytes > 0 && <span>{t("{size} saved", { size: fmtBytes(savedBytes) })}</span>}
          {selectButton}
        </div>
      </div>

      <div
        className={`harbor-download-selection-panel ${selectionMode ? "is-open" : ""}`}
        inert={!selectionMode}
        aria-hidden={!selectionMode}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 rounded-[var(--studio-radius-lg)] bg-surface px-3 py-2">
            <span className="me-auto text-[12.5px] font-medium tabular-nums text-ink-muted">
              {t("{count} selected", { count: selected.length })}
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={visibleIds.length === 0}
              onClick={() => setSelectedIds(new Set(visibleIds))}
            >
              {t("Select all")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={selected.length === 0}
              onClick={() => setSelectedIds(new Set())}
            >
              {t("Clear")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={selected.length === 0}
              aria-haspopup="menu"
              iconEnd={<Ellipsis size={15} aria-hidden />}
              onClick={(event) => openSelectedActions(event.currentTarget)}
            >
              {t("Actions")}
            </Button>
          </div>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<CloudDownload size={22} aria-hidden />}
          title={effective === "issues" ? t("Nothing needs attention") : t("Nothing downloading")}
          description={
            effective === "issues"
              ? t("Failed and interrupted downloads appear here.")
              : t("Search releases to download what your library is missing.")
          }
        />
      ) : (
        <ul key={effective} className="studio-stagger -mx-3 flex flex-col" data-tv-nav-zone="">
          {visible.map((d, i) => (
            <TransferRow
              key={d.id}
              d={d}
              style={staggerStyle(i)}
              selected={selectedIds.has(d.id)}
              onToggleSelection={
                selectionMode
                  ? () => setSelectedIds((cur) => toggleDownloadSelection(cur, d.id))
                  : undefined
              }
              onOpen={() => onOpen(d.id)}
            />
          ))}
        </ul>
      )}

      <Recordings />
    </div>
  );
}
