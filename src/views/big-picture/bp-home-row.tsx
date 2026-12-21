import type { Meta } from "@/lib/cinemeta";
import type { HomeRow } from "@/views/home/home-types";
import { bpRowMix, type BpRowMix } from "./bp-home-mix";
import { useBpT } from "./bp-i18n";
import { BpRow } from "./bp-row";
import type { BpRowGridTarget } from "./bp-row-grid";
import { BpSourceRow } from "./bp-source-row";
import { useBpStudio } from "./studio";

/** A catalog row of Home, or a row somebody added, under whatever name and look it goes by here. */
export function BpHomeCatalogRow({
  row,
  title,
  rowKey = row.key,
  ranked,
  mix,
  numerals,
  onSelect,
  onGrid,
  autofocusFirst,
}: {
  row: HomeRow;
  title: string;
  rowKey?: string;
  /** Left out, the row's own setting decides. */
  ranked?: boolean;
  mix?: BpRowMix;
  numerals: ReadonlySet<string>;
  onSelect: (meta: Meta) => void;
  onGrid: (target: BpRowGridTarget) => void;
  autofocusFirst?: boolean;
}) {
  const t = useBpT();
  const studio = useBpStudio();
  const top = ranked ?? numerals.has(row.key) !== !!row.rank;
  if (row.sourceRow) {
    return (
      <BpSourceRow
        row={row}
        title={title}
        rowKey={rowKey}
        ranked={top}
        mix={mix}
        onSelect={onSelect}
        onGrid={onGrid}
      />
    );
  }
  return (
    <BpRow
      title={title}
      metas={row.metas}
      row={row}
      shape={top && row.metas.length >= 10 ? "rank" : "poster"}
      onSelect={onSelect}
      autofocusFirst={autofocusFirst}
      lead={{
        rowKey,
        title: row.name,
        action: row.type === "series" ? t("All shows") : t("All movies"),
        tab: row.type === "series" ? "shows" : "movies",
      }}
      mix={studio ? (mix ?? bpRowMix(row.key)) : undefined}
    />
  );
}
