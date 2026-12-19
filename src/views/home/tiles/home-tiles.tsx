import { useMemo, type ComponentProps, type ReactNode } from "react";
import type { Meta } from "@/lib/cinemeta";
import type { HomeTile, HomeTileSize } from "@/lib/home-tiles";
import { useT } from "@/lib/i18n";
import { useView } from "@/lib/view";
import { CustomizableRows } from "../customizable-rows";
import type { HomeRow } from "../home-types";
import { MIX_FOCUS, MIX_RADIUS } from "../mixed/wide-card";
import { RowSkeleton } from "../row-skeleton";
import { TileBanner } from "./tile-banner";
import { useTilePages } from "./tile-names";
import "./tiles.css";

/** Side by side tiles need room. A small window puts every tile on a line of its own. */
export const TILE_SPAN: Record<HomeTileSize, string> = {
  full: "col-span-12",
  half: "col-span-12 min-[900px]:col-span-6",
  third: "col-span-12 min-[900px]:col-span-4",
};

type RowsProps = Omit<ComponentProps<typeof CustomizableRows>, "rows">;

/** The user's own Home, below the banner that opens the page. */
export function HomeTiles({
  tiles,
  rows,
  rowsProps,
  bannerMetas,
  continueWatching,
  streaming,
  collections,
  loading,
}: {
  tiles: HomeTile[];
  rows: ReadonlyMap<string, HomeRow>;
  rowsProps: RowsProps;
  bannerMetas: (source: string) => Meta[];
  continueWatching: ReactNode;
  streaming: ReactNode;
  collections: ReactNode;
  loading: boolean;
}) {
  const draw = (tile: HomeTile) => {
    switch (tile.kind) {
      case "continue":
        return continueWatching;
      case "streaming":
        return streaming;
      case "collections":
        return collections;
      case "page":
        return <PageTile tile={tile} />;
      case "banner":
        return (
          <TileBanner
            metas={bannerMetas(tile.source ?? "")}
            slim={tile.look === "slim"}
            loading={loading}
          />
        );
      case "row": {
        const row = rows.get(tile.source ?? "");
        if (row) return <RowTile tile={tile} row={row} rowsProps={rowsProps} />;
        return loading ? <RowSkeleton /> : null;
      }
    }
  };
  return (
    <div className="grid grid-cols-12 items-start gap-x-6 gap-y-[34px]">
      {tiles.map((tile) => (
        <div key={tile.id} data-home-tile className={`min-w-0 ${TILE_SPAN[tile.size]}`}>
          {draw(tile)}
        </div>
      ))}
    </div>
  );
}

function RowTile({ tile, row, rowsProps }: { tile: HomeTile; row: HomeRow; rowsProps: RowsProps }) {
  const { look = "auto", name } = tile;
  const { customization } = rowsProps;
  const rows = useMemo<HomeRow[]>(
    () => [
      {
        ...row,
        name: name ?? customization.renamed[row.key] ?? row.name,
        rank: look === "top10" || (look === "auto" && row.rank),
        shape: look === "posters" || look === "wide" ? look : undefined,
      },
    ],
    [row, look, name, customization.renamed],
  );
  const custom = useMemo(
    () =>
      name
        ? { ...customization, renamed: { ...customization.renamed, [row.key]: name } }
        : customization,
    [customization, name, row.key],
  );
  return <CustomizableRows {...rowsProps} rows={rows} customization={custom} />;
}

function PageTile({ tile }: { tile: HomeTile }) {
  const t = useT();
  const { setView } = useView();
  const page = useTilePages().find((item) => item.id === tile.source);
  if (!page) return null;
  return (
    <button
      type="button"
      onClick={() => setView(page.view)}
      className={`flex h-[76px] w-full items-center gap-3.5 bg-elevated px-5 text-start text-[16px] font-medium text-ink transition-colors hover:bg-raised ${MIX_RADIUS} ${MIX_FOCUS}`}
    >
      <span aria-hidden className="shrink-0 text-ink-muted">
        {page.render(false)}
      </span>
      <span className="truncate">{tile.name ?? t(page.label)}</span>
    </button>
  );
}
