import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import type { Meta } from "@/lib/cinemeta";
import { folderFetcher } from "@/lib/custom-source-fetch";
import type { SourceFolder } from "@/lib/custom-sources";
import { CATALOG_REQUEST_TIMEOUT_MS, withTimeout } from "@/lib/progressive-rows";
import { useSettings } from "@/lib/settings";
import type { HomeRow } from "@/views/home/home-types";
import { BpCollectionCard } from "./bp-collection-card";
import type { BpRowMix } from "./bp-home-mix";
import { useBpT } from "./bp-i18n";
import { BpRow } from "./bp-row";
import type { BpRowGridTarget } from "./bp-row-grid";
import { BpRowHeader } from "./bp-row-header";
import type { BpTileShape } from "./bp-tile";
import type { BpCollectionEntry } from "./use-bp-collection-feed";

const KEEP_MS = 30 * 60_000;
const NO_METAS: Meta[] = [];
const firstPages = new Map<string, { at: number; metas: Meta[] }>();

const kept = (key: string): Meta[] | undefined => {
  const page = firstPages.get(key);
  return page && Date.now() - page.at < KEEP_MS ? page.metas : undefined;
};

/** The titles of one folder: its first page, and the way to the next ones. Null while it loads. */
export function useBpFolderTitles(folder: SourceFolder | undefined): {
  metas: Meta[] | null;
  fetcher: ((page: number) => Promise<Meta[]>) | undefined;
} {
  const { authKey } = useAuth();
  const { settings } = useSettings();
  const { tmdbKey } = settings;
  // What the folder asks for, so a settings change that leaves it alone keeps its titles.
  const key = folder
    ? JSON.stringify([folder.catalogSources, folder.sources, !!tmdbKey, !!authKey])
    : "";
  const fetcher = useMemo(
    () => (folder ? folderFetcher(folder, { authKey, tmdbKey }) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, authKey, tmdbKey],
  );
  const [loaded, setLoaded] = useState<{ key: string; metas: Meta[] }>();

  useEffect(() => {
    if (!fetcher || kept(key)) return;
    let alive = true;
    withTimeout(fetcher(1), CATALOG_REQUEST_TIMEOUT_MS)
      .catch(() => NO_METAS)
      .then((metas) => {
        if (metas.length > 0) firstPages.set(key, { at: Date.now(), metas });
        if (alive) setLoaded({ key, metas });
      });
    return () => {
      alive = false;
    };
  }, [fetcher, key]);

  const metas = folder ? (kept(key) ?? (loaded?.key === key ? loaded.metas : null)) : NO_METAS;
  return { metas, fetcher };
}

type RowProps = {
  row: HomeRow;
  title: string;
  rowKey?: string;
  ranked: boolean;
  mix?: BpRowMix;
  onSelect: (meta: Meta) => void;
  onGrid: (target: BpRowGridTarget) => void;
};

/**
 * A row somebody added from a catalog, a list or a link. One folder is a row of its titles;
 * several are cards that open one each. Nothing is asked for before the rail mounts it.
 */
export const BpSourceRow = memo(function BpSourceRow(props: RowProps) {
  const folders = props.row.sourceRow?.folders ?? [];
  if (folders.length === 0) return null;
  if (folders.length > 1) return <FolderCards {...props} folders={folders} />;
  return <FolderTitles {...props} folder={folders[0]} />;
});

function FolderTitles({
  row,
  title,
  rowKey = row.key,
  ranked,
  mix,
  onSelect,
  onGrid,
  folder,
}: RowProps & { folder: SourceFolder }) {
  const t = useBpT();
  const { metas, fetcher } = useBpFolderTitles(folder);
  const full = useMemo<HomeRow>(
    () => ({ ...row, metas: metas ?? NO_METAS, page: 1, hasMore: true, fetcher }),
    [row, metas, fetcher],
  );
  const open = useCallback(
    () => onGrid({ row: full, title, rowKey }),
    [onGrid, full, title, rowKey],
  );
  if (!metas || metas.length === 0) return null;
  const shape: BpTileShape = ranked && metas.length >= 10 ? "rank" : "poster";
  return (
    <BpRow
      title={title}
      metas={metas}
      row={full}
      shape={shape}
      mix={mix}
      onSelect={onSelect}
      lead={{ rowKey, title, action: t("See all"), open }}
    />
  );
}

function FolderCards({
  row,
  title,
  rowKey = row.key,
  onGrid,
  folders,
}: RowProps & { folders: SourceFolder[] }) {
  const { authKey } = useAuth();
  const { settings } = useSettings();
  const { tmdbKey } = settings;
  const open = (folder: SourceFolder) =>
    onGrid({
      row: {
        ...row,
        key: `${row.key}:${folder.id}`,
        metas: NO_METAS,
        page: 0,
        hasMore: true,
        fetcher: folderFetcher(folder, { authKey, tmdbKey }),
      },
      title: folder.title,
      rowKey,
      cell: `${row.key}:${folder.id}`,
    });
  return (
    <section data-bp-row data-bp-row-key={rowKey} aria-label={title} className="relative">
      <BpRowHeader title={title} />
      <div
        data-bp-scroll-x
        className="flex gap-[var(--bp-track-gap)] overflow-x-auto px-[var(--bp-gutter)] pt-[clamp(12px,1.5vh,24px)] pb-[60px] -mb-[38px] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {folders.map((folder) => (
          <BpCollectionCard
            key={folder.id}
            entry={folderEntry(row.key, folder)}
            onOpen={() => open(folder)}
            width="clamp(230px, 19vw, 340px)"
            bare
          />
        ))}
      </div>
    </section>
  );
}

const folderEntry = (rowKey: string, folder: SourceFolder): BpCollectionEntry => ({
  key: `${rowKey}:${folder.id}`,
  name: folder.title,
  image: folder.coverImageUrl,
  source: "mine",
  byline: null,
  count: null,
  open: {
    kind: "items",
    name: folder.title,
    byline: null,
    image: folder.coverImageUrl,
    items: [],
    hidden: 0,
  },
});
