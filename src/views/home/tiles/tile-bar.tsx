import { House, LayoutGrid, Plus, RotateCcw, Trash2 } from "lucide-react";
import { MAX_TILES } from "@/lib/home-tiles";
import { useT } from "@/lib/i18n";
import { pillClass } from "../customize-bar";
import type { TileEdits } from "./use-tile-edits";

/** The bar at the foot of the page while the tiles are edited. */
export function TileBar({
  count,
  fresh,
  edits,
  onAddSource,
  onDone,
}: {
  count: number;
  /** How many rows came since the last edit. */
  fresh: number;
  edits: TileEdits;
  onAddSource: () => void;
  onDone: () => void;
}) {
  const t = useT();
  const pill = `${pillClass} disabled:pointer-events-none disabled:opacity-45`;
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <button type="button" onClick={edits.leave} className={pill}>
        <House size={12} strokeWidth={2.2} />
        {t("Use the normal Home")}
      </button>
      <button type="button" onClick={edits.clear} disabled={count === 0} className={pill}>
        <Trash2 size={12} strokeWidth={2.2} />
        {t("Clear all")}
      </button>
      <button type="button" onClick={edits.undo} disabled={!edits.canUndo} className={pill}>
        <RotateCcw size={12} strokeWidth={2.2} />
        {t("Undo")}
      </button>
      <button type="button" onClick={onAddSource} className={pill}>
        <Plus size={12} strokeWidth={2.2} />
        {t("Add Source")}
      </button>
      <button
        type="button"
        onClick={() => edits.openPicker(null)}
        disabled={count >= MAX_TILES}
        className={pill}
      >
        <LayoutGrid size={12} strokeWidth={2.2} />
        {t("Add tile")}
        {fresh > 0 && <span className="text-ink">{t("{count} new", { count: fresh })}</span>}
      </button>
      <button
        type="button"
        onClick={onDone}
        className="flex h-8 items-center rounded-md border border-ink bg-ink px-2.5 text-[12px] font-medium text-canvas transition-opacity hover:opacity-90"
      >
        {t("Done editing")}
      </button>
    </div>
  );
}
