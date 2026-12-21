import { LayoutGrid, ListPlus, RotateCcw, Plus, SlidersHorizontal } from "lucide-react";
import { PencilOutlineIcon } from "@/components/icons/pencil-outline";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import type { HomeRowCustomization } from "@/lib/home-customization";

export const pillClass =
  "flex h-8 items-center gap-1.5 rounded-md border border-white/15 bg-black/60 px-2.5 text-[12px] font-medium text-white/90 shadow-[0_2px_12px_rgba(0,0,0,0.35)] backdrop-blur-md transition-colors hover:bg-black/75 hover:text-white";

export function CustomizeBar({
  plain = false,
  editMode,
  customization,
  onToggleEdit,
  onReset,
  onAddSource,
  onAddTile,
  onToggleBanner,
  availableListRows,
  onAddListRow,
  onTogglePlaySquare,
  onToggleMoreInfo,
  onToggleCwTop,
  onToggleAddonNames,
}: {
  /** Only the words, without the pencil. */
  plain?: boolean;
  editMode: boolean;
  customization: HomeRowCustomization;
  onToggleEdit: () => void;
  onReset: () => void;
  onAddSource?: () => void;
  /** Opens the Home of the user's own tiles. */
  onAddTile?: () => void;
  /** Switches the banner at the top of Home on or off. */
  onToggleBanner?: () => void;
  availableListRows?: { id: string; name: string }[];
  onAddListRow?: (id: string) => void;
  onTogglePlaySquare?: () => void;
  onToggleMoreInfo?: () => void;
  onToggleCwTop?: () => void;
  onToggleAddonNames?: () => void;
}) {
  const t = useT();
  const [listMenuOpen, setListMenuOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const [optMenuOpen, setOptMenuOpen] = useState(false);
  const optRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!listMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (listRef.current && !listRef.current.contains(e.target as Node)) setListMenuOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [listMenuOpen]);
  useEffect(() => {
    if (!optMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (optRef.current && !optRef.current.contains(e.target as Node)) setOptMenuOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [optMenuOpen]);

  const hasChanges =
    customization.order.length > 0 ||
    customization.hidden.length > 0 ||
    Object.keys(customization.renamed).length > 0;
  const bannerOn = !customization.hidden.includes("hero");
  const canAddList = editMode && !!onAddListRow && (availableListRows?.length ?? 0) > 0;
  const canOptions = editMode && !!onTogglePlaySquare;

  return (
    <div
      className={`flex items-center gap-2 ${editMode ? "flex-wrap justify-center" : "justify-end"}`}
    >
      {editMode && hasChanges && (
        <button onClick={onReset} className={pillClass}>
          <RotateCcw size={12} strokeWidth={2.2} />
          {t("Reset")}
        </button>
      )}
      {editMode && onToggleBanner && (
        <button
          type="button"
          role="switch"
          aria-checked={bannerOn}
          onClick={onToggleBanner}
          className={pillClass}
        >
          {t("Top banner")}
          <Knob on={bannerOn} />
        </button>
      )}
      {canAddList && (
        <div ref={listRef} className="relative">
          <button onClick={() => setListMenuOpen((v) => !v)} className={pillClass}>
            <ListPlus size={12} strokeWidth={2.2} />
            {t("Add from lists")}
          </button>
          {listMenuOpen && (
            <div className="absolute bottom-full end-0 mb-1.5 max-h-60 w-52 overflow-y-auto rounded-lg border border-edge-soft bg-canvas/95 p-1 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.75)] backdrop-blur-md">
              {availableListRows!.map((l) => (
                <button
                  key={l.id}
                  onClick={() => {
                    onAddListRow!(l.id);
                    setListMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-start text-[12.5px] text-ink-muted transition-colors hover:bg-elevated hover:text-ink"
                >
                  <ListPlus size={13} className="shrink-0 text-ink-subtle" />
                  <span className="truncate">{l.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {canOptions && (
        <div ref={optRef} className="relative">
          <button onClick={() => setOptMenuOpen((v) => !v)} className={pillClass}>
            <SlidersHorizontal size={12} strokeWidth={2.2} />
            {t("Options")}
          </button>
          {optMenuOpen && (
            <div className="absolute bottom-full end-0 mb-1.5 w-64 overflow-hidden rounded-lg border border-edge-soft bg-canvas/95 p-1 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.75)] backdrop-blur-md">
              <OptionToggle
                label={t("Square play button")}
                on={!!customization.playButtonSquare}
                onClick={onTogglePlaySquare!}
              />
              <OptionToggle
                label={t("Show More info button")}
                on={!!customization.secondaryMoreInfo}
                onClick={onToggleMoreInfo!}
              />
              {onToggleCwTop && (
                <OptionToggle
                  label={t("Continue Watching at top")}
                  on={!!customization.cwTop}
                  onClick={onToggleCwTop}
                />
              )}
              {onToggleAddonNames && (
                <OptionToggle
                  label={t("Show addon names")}
                  on={!!customization.addonNames}
                  onClick={onToggleAddonNames}
                />
              )}
            </div>
          )}
        </div>
      )}
      {editMode && onAddSource && (
        <button onClick={onAddSource} className={pillClass}>
          <Plus size={12} strokeWidth={2.2} />
          {t("Add Source")}
        </button>
      )}
      {editMode && onAddTile && (
        <button onClick={onAddTile} className={pillClass}>
          <LayoutGrid size={12} strokeWidth={2.2} />
          {t("Add tile")}
        </button>
      )}
      <button
        onClick={onToggleEdit}
        className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium backdrop-blur-md transition-colors ${
          editMode
            ? "border-ink bg-ink text-canvas hover:opacity-90"
            : "border-white/15 bg-black/60 text-white/90 shadow-[0_2px_12px_rgba(0,0,0,0.35)] hover:bg-black/75 hover:text-white"
        }`}
      >
        {!plain && <PencilOutlineIcon size={12} />}
        {editMode ? t("Done editing") : t("Customize home")}
      </button>
    </div>
  );
}

function OptionToggle({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-md px-2.5 text-start text-[12.5px] font-medium text-ink-muted transition-colors hover:bg-elevated hover:text-ink"
    >
      <span>{label}</span>
      <Knob on={on} />
    </button>
  );
}

function Knob({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition-colors ${on ? "justify-end bg-accent" : "justify-start bg-edge"}`}
    >
      <span className="h-4 w-4 rounded-full bg-canvas shadow-sm" />
    </span>
  );
}
