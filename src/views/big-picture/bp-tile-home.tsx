import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { goBigPictureTab, pushBigPicture } from "@/lib/big-picture";
import type { Meta } from "@/lib/cinemeta";
import { readTiles, tileCustomization, type HomeTile } from "@/lib/home-tiles";
import { useSettings, type StreamingService } from "@/lib/settings";
import type { LibraryItem } from "@/lib/stremio";
import type { HomeRow } from "@/views/home/home-types";
import { useMobileCw, useMobileCwReady } from "@/views/mobile/mobile-cw-row";
import { BpCollectionsRow } from "./bp-collections-row";
import { BpCwRow } from "./bp-cw-row";
import { BpFestive } from "./bp-festive";
import { unpinBpMeta } from "./bp-focus-meta";
import { BpBannerRow, useBpBannerTitles } from "./bp-home-banner";
import { BpOwnHomeRow } from "./bp-home-own-rows";
import { BP_PANEL } from "./bp-home-panels";
import { BpHomeCatalogRow } from "./bp-home-row";
import { safeHomeRows } from "./bp-home-rows";
import { useBpT } from "./bp-i18n";
import { BpPageSkeleton } from "./bp-page-skeleton";
import { BP_PAGE_TOP, BpRail, type BpRailEntry } from "./bp-rail";
import { forgetBpPosition } from "./bp-restore";
import { useBpNumerals } from "./bp-row";
import { BpRowGrid, useBpRowGrid, type BpRowGridTarget } from "./bp-row-grid";
import { BpStreamingRow } from "./bp-streaming-row";
import { openBpNav, type BpNavEntry } from "./bp-studio-nav";
import { bpTileSpan, packBpTiles } from "./bp-tile-pack";
import { useBpTilePages } from "./home-edit/bp-pages";
import { BpsButton, BpsEmptyState } from "./studio";
import { useBpCatalog } from "./use-bp-catalog";
import type { BpCollectionTarget } from "./use-bp-collections";
import { useBpCwAdvance } from "./use-bp-cw";
import { bpFocusables, setBpFocus } from "./use-bp-focus";
import { bpOwnRowShown, useBpOwnRows, type BpOwnRow } from "./use-bp-own-rows";
import { useBpRail } from "./use-bp-rail";
import { bpRailSignature, useBpLayoutReflow } from "./use-bp-row-layout";

/** Between two tiles, and the room inside one for the ring around its first card. */
const GAP = "clamp(14px, 1.6vw, 30px)";
const PANEL_STYLE = { "--bp-gutter": "10px" } as CSSProperties;
const LINE_STYLE: CSSProperties = {
  display: "flex",
  gap: GAP,
  padding: "0 calc(var(--bp-gutter) - 10px)",
};

const openService = (service: StreamingService) => pushBigPicture({ kind: "service", service });
const openCollection = (c: BpCollectionTarget) =>
  pushBigPicture({
    kind: "tmdb-collection",
    collectionId: c.collectionId,
    name: c.name,
    image: c.image,
  });

type HomeParts = {
  all: readonly HomeRow[];
  hero: readonly Meta[];
  ready: boolean;
  rows: ReadonlyMap<string, HomeRow>;
  own: ReadonlyMap<string, BpOwnRow>;
  cw: LibraryItem[];
  cwReady: boolean;
  services: StreamingService[];
  pages: ReadonlyMap<string, BpNavEntry>;
  renamed: Record<string, string>;
  numerals: ReadonlySet<string>;
  onSelect: (meta: Meta) => void;
  onGrid: (target: BpRowGridTarget) => void;
};

/** Home out of the tiles somebody put together. What this TV can't show stays saved, undrawn. */
export function BpTileHome({ onSelect }: { onSelect: (m: Meta) => void }) {
  const t = useBpT();
  const { settings } = useSettings();
  const { all, hero, loading } = useBpCatalog();
  const cwAll = useBpCwAdvance(useMobileCw(40, true));
  const cwReady = useMobileCwReady();
  const custom = useMemo(() => safeHomeRows(settings.homeRows), [settings.homeRows]);
  const tiles = useMemo(() => readTiles(custom.tiles), [custom.tiles]);
  const layout = useMemo(() => tileCustomization(custom, tiles), [custom, tiles]);
  const ownRows = useBpOwnRows(true, cwAll, all, layout);
  const pages = useBpTilePages();
  const numerals = useBpNumerals();
  const grid = useBpRowGrid();
  const cw = useMemo(() => cwAll.slice(0, 16), [cwAll]);
  const select = useRef(onSelect);
  select.current = onSelect;
  const steady = useCallback((meta: Meta) => select.current(meta), []);
  const services = useMemo(
    () =>
      settings.tmdbKey
        ? (Object.keys(settings.streaming) as StreamingService[]).filter(
            (s) => settings.streaming[s],
          )
        : [],
    [settings.tmdbKey, settings.streaming],
  );
  const home = useMemo<HomeParts>(
    () => ({
      all,
      hero,
      ready: !loading,
      rows: new Map(all.map((row) => [row.key, row])),
      own: new Map(ownRows.map((row) => [row.key, row])),
      cw,
      cwReady,
      services,
      pages,
      renamed: custom.renamed,
      numerals,
      onSelect: steady,
      onGrid: grid.open,
    }),
    [
      all,
      hero,
      loading,
      ownRows,
      cw,
      cwReady,
      services,
      pages,
      custom.renamed,
      numerals,
      steady,
      grid.open,
    ],
  );

  const tmdb = Boolean(settings.tmdbKey);
  const lines = useMemo(
    () => packBpTiles(tiles.filter((tile) => hasContent(tile, home, tmdb))),
    [tiles, home, tmdb],
  );
  const signature = bpRailSignature(lines.flat().map((tile) => `${tile.id}:${tile.size}`));
  const { railRef, activeRow, railShift } = useBpRail(signature);
  useBpLayoutReflow({ railRef, signature, routeKey: "home" });
  const ready = !loading && cwReady;

  useEffect(() => {
    forgetBpPosition("home");
    unpinBpMeta();
  }, []);

  // The first tile takes the ring, once. Not every kind can say so by itself.
  const opened = useRef(false);
  useEffect(() => {
    const rail = railRef.current;
    if (opened.current || !ready || !rail || grid.target) return;
    const id = window.setTimeout(() => {
      opened.current = true;
      if (rail.querySelector("[data-bp-focus='true']")) return;
      const first = bpFocusables(rail)[0];
      if (first) setBpFocus(first, { silent: true });
    }, 0);
    return () => window.clearTimeout(id);
  }, [ready, railRef, signature, grid.target]);

  if (grid.target) return <BpRowGrid target={grid.target} onSelect={onSelect} />;
  if (!ready && lines.length === 0)
    return <BpPageSkeleton topClass="pt-[var(--bp-page-top)]" />;
  if (lines.length === 0)
    return (
      <BpsEmptyState
        className="h-full"
        title={t("Your Home")}
        description={t(
          tiles.length === 0
            ? "Nothing here yet. Add your first tile."
            : "Not available right now",
        )}
        action={
          <BpsButton tone="primary" autofocus onSelect={() => goBigPictureTab("settings")}>
            {t("Open settings")}
          </BpsButton>
        }
      />
    );

  const entries: BpRailEntry[] = lines.map((line, i) => ({
    key: line[0].id,
    band: "catalog",
    node: <TileLine tiles={line} home={home} first={i === 0} />,
  }));
  return (
    <div className="relative flex h-full flex-col">
      <div className={`shrink-0 ${BP_PAGE_TOP}`} />
      <BpFestive />
      <BpRail railRef={railRef} entries={entries} activeRow={activeRow} railShift={railShift} />
    </div>
  );
}

function hasContent(tile: HomeTile, home: HomeParts, tmdb: boolean): boolean {
  const key = tile.source ?? "";
  switch (tile.kind) {
    case "continue":
      return !home.cwReady || home.cw.length > 0;
    case "streaming":
      return home.services.length > 0;
    case "collections":
      return tmdb;
    case "page":
      return home.pages.has(key);
    case "banner": {
      if (key === "mix" || key === "picks") return true;
      const row = home.rows.get(key);
      return !!row && (!!row.sourceRow || row.metas.length > 0);
    }
    case "row": {
      const own = home.own.get(key);
      if (own) return bpOwnRowShown(own);
      const row = home.rows.get(key);
      return !!row && (!!row.sourceRow || row.metas.length > 0);
    }
  }
}

const TileLine = memo(function TileLine({
  tiles,
  home,
  first,
}: {
  tiles: HomeTile[];
  home: HomeParts;
  first: boolean;
}) {
  if (tiles.length === 1 && tiles[0].size === "full" && tiles[0].kind !== "page")
    return <Tile tile={tiles[0]} home={home} autofocus={first} />;
  return (
    <div style={LINE_STYLE}>
      {tiles.map((tile, i) => (
        <div
          key={tile.id}
          {...{ [BP_PANEL]: "" }}
          className="min-w-0 shrink-0"
          style={{ ...PANEL_STYLE, width: widthOf(tile) }}
        >
          <Tile tile={tile} home={home} autofocus={first && i === 0} />
        </div>
      ))}
    </div>
  );
});

const widthOf = (tile: HomeTile): string => {
  const part = bpTileSpan(tile) / 12;
  return `calc((100% + ${GAP}) * ${part.toFixed(5)} - ${GAP})`;
};

function Tile({
  tile,
  home,
  autofocus,
}: {
  tile: HomeTile;
  home: HomeParts;
  autofocus: boolean;
}): ReactNode {
  const t = useBpT();
  const key = tile.source ?? "";
  switch (tile.kind) {
    case "continue":
      return (
        <BpCwRow
          items={home.cw}
          loading={!home.cwReady}
          onSelect={home.onSelect}
          autofocusFirst={autofocus}
          lead={{
            rowKey: tile.id,
            title: t("Continue Watching"),
            action: t("Your library"),
            tab: "library",
          }}
        />
      );
    case "streaming":
      return (
        <BpStreamingRow
          services={home.services}
          onSelect={home.onSelect}
          onOpen={openService}
          lead={{ rowKey: tile.id, title: t("Streaming"), action: t("See all"), tab: "settings" }}
        />
      );
    case "collections":
      return (
        <BpCollectionsRow
          onOpen={openCollection}
          lead={{
            rowKey: tile.id,
            title: t("Collections"),
            action: t("View all"),
            tab: "collections",
          }}
        />
      );
    case "banner":
      return <BannerTile tile={tile} home={home} autofocus={autofocus} />;
    case "page": {
      const page = home.pages.get(key);
      return page ? (
        <PageTile
          id={tile.id}
          page={page}
          name={tile.name ?? t(page.label)}
          autofocus={autofocus}
        />
      ) : null;
    }
    case "row": {
      const own = home.own.get(key);
      if (own) return <BpOwnHomeRow row={{ ...own, name: tile.name ?? own.name }} />;
      const row = home.rows.get(key);
      if (!row) return null;
      const posters = tile.look === "posters" || tile.look === "wide";
      return (
        <BpHomeCatalogRow
          row={row}
          rowKey={tile.id}
          title={tile.name ?? home.renamed[key] ?? row.name}
          ranked={tile.look === "top10" ? true : posters ? false : undefined}
          mix={tile.look === "posters" || tile.look === "wide" ? tile.look : undefined}
          numerals={home.numerals}
          onSelect={home.onSelect}
          onGrid={home.onGrid}
          autofocusFirst={autofocus}
        />
      );
    }
  }
}

function BannerTile({
  tile,
  home,
  autofocus,
}: {
  tile: HomeTile;
  home: HomeParts;
  autofocus: boolean;
}) {
  const metas = useBpBannerTitles(tile.source ?? null, home, home.cwReady ? home.cw : null);
  return (
    <BpBannerRow
      rowKey={tile.id}
      metas={metas}
      slim={tile.look === "slim" || tile.size === "third"}
      onSelect={home.onSelect}
      autofocusFirst={autofocus}
    />
  );
}

function PageTile({
  id,
  page,
  name,
  autofocus,
}: {
  id: string;
  page: BpNavEntry;
  name: string;
  autofocus: boolean;
}) {
  const Icon = page.icon;
  return (
    <section
      data-bp-row
      data-bp-row-key={id}
      className="px-[var(--bp-gutter)] py-[clamp(10px,1.4vh,20px)]"
    >
      <button
        type="button"
        data-bp-focusable
        data-bp-tile="wide"
        data-bp-autofocus={autofocus ? "true" : undefined}
        data-bp-restore-key={`page:${id}`}
        onClick={() => openBpNav(page.kind)}
        className="flex w-full items-center gap-[clamp(12px,1.2vw,22px)] rounded-[var(--bp-r-md)] bg-[var(--bp-panel)] px-[clamp(16px,1.8vw,34px)] text-start text-ink"
        style={{ height: "clamp(64px, 11vh, 124px)" }}
      >
        <Icon aria-hidden size={26} strokeWidth={1.8} className="shrink-0" />
        <span className="min-w-0 truncate text-[clamp(17px,2.6vh,30px)] font-semibold">{name}</span>
      </button>
    </section>
  );
}
