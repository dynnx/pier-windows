import { useEffect, useMemo, useRef, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import type { LibraryItem } from "@/lib/stremio";
import type { HomeRow } from "@/views/home/home-types";
import { goBigPictureTab, pushBigPicture } from "@/lib/big-picture";
import { readHomeCarry } from "@/lib/cloud/home-layout";
import { isRowHidden } from "@/lib/home-customization";
import { isAndroidTv } from "@/lib/platform";
import { useProfiles } from "@/lib/profiles";
import { useSettings, type StreamingService } from "@/lib/settings";
import { useMobileCw, useMobileCwReady } from "@/views/mobile/mobile-cw-row";
import { useBpCwAdvance } from "./use-bp-cw";
import { BpPageSkeleton } from "./bp-page-skeleton";
import { BpSpotlight } from "./bp-spotlight";
import { useBpHeroCycle } from "./use-bp-hero-cycle";
import { BpCwRow, cwMeta } from "./bp-cw-row";
import { seedBpMeta, unpinBpMeta } from "./bp-focus-meta";
import { BP_PAGE_TOP, BpRail, bpHeroMode, type BpRailEntry } from "./bp-rail";
import { useBpPagePhase } from "./bp-catalog-page";
import { BpFestive } from "./bp-festive";
import { BpTileHome } from "./bp-tile-home";
import { useBpRail } from "./use-bp-rail";
import type { BpCollectionTarget } from "./use-bp-collections";
import { useBpNumerals } from "./bp-row";
import { BpRowGrid, useBpRowGrid } from "./bp-row-grid";
import { BpBannerRow, useBpBannerTitles } from "./bp-home-banner";
import { BpHomeCatalogRow } from "./bp-home-row";
import { BpOwnHomeRow } from "./bp-home-own-rows";
import { BpBandIdentity } from "./bp-section";
import { BpCollectionsRow } from "./bp-collections-row";
import { BpLiveRow } from "./bp-live-row";
import { BpServiceRow } from "./bp-service-row";
import { BpStreamingRow } from "./bp-streaming-row";
import { BpFeastRow, useBpChristmas } from "./bp-feast-row";
import { CHRISTMAS_ROW } from "./bp-home-mix";
import { bpHomeSlots, safeHomeRows } from "./bp-home-rows";
import { useBpCatalog } from "./use-bp-catalog";
import { bpOwnRowShown, useBpOwnRows } from "./use-bp-own-rows";
import {
  bpHomeSignature,
  bpRailSignature,
  useBpLayoutReflow,
  useBpPinnedRows,
} from "./use-bp-row-layout";
import { useBpT } from "./bp-i18n";
import { forgetBpPosition, forgetBpRowPosition } from "./bp-restore";
import { BAND_SETTLE_MS, publishBpBand, useBpBandState } from "./use-bp-sections";
import { BpsButton, BpsEmptyState, useBpStudio } from "./studio";

const VISIBLE_ROWS = 60;
const SERVICES_SLOT = 2;
const NO_CW: LibraryItem[] = [];

// Out here so the rows they go to keep the same props from one render to the next.
const openService = (service: StreamingService) => pushBigPicture({ kind: "service", service });
const openCollection = (c: BpCollectionTarget) =>
  pushBigPicture({
    kind: "tmdb-collection",
    collectionId: c.collectionId,
    name: c.name,
    image: c.image,
  });

export function BpHome({ onSelect }: { onSelect: (m: Meta) => void }) {
  const studio = useBpStudio();
  const { settings } = useSettings();
  const tiles = studio && settings.homeMode !== "classic" && settings.homeRows?.tilesOn === true;
  return tiles ? <BpTileHome onSelect={onSelect} /> : <BpRowsHome onSelect={onSelect} />;
}

function BpRowsHome({ onSelect }: { onSelect: (m: Meta) => void }) {
  const { rows, all, hero, loading, failed } = useBpCatalog();
  const cwAll = useBpCwAdvance(useMobileCw(40, true));
  const cwReady = useMobileCwReady();
  const { cwHidden, heroHidden, collectionsHidden } = useBpPinnedRows();
  const cw = useMemo(
    () => (cwReady && !cwHidden ? cwAll.slice(0, 16) : NO_CW),
    [cwAll, cwReady, cwHidden],
  );
  const t = useBpT();
  const studio = useBpStudio();
  const { settings } = useSettings();
  const numerals = useBpNumerals();
  const { band, art: bandArt } = useBpBandState(BAND_SETTLE_MS);
  const [identityUp, setIdentityUp] = useState(false);

  const services = useMemo(
    () =>
      settings.tmdbKey
        ? (Object.keys(settings.streaming) as StreamingService[]).filter(
            (s) => settings.streaming[s],
          )
        : [],
    [settings.tmdbKey, settings.streaming],
  );
  const showServices = services.length > 0;
  const showCollections = Boolean(settings.tmdbKey) && !collectionsHidden;
  const cwShown = !cwHidden && (!cwReady || cw.length > 0);
  // Harbor's own rows, Studio only. They never join `rows`: the hero, the Top 10 and the
  // first ring all read its first entry.
  const ownRows = useBpOwnRows(studio, cwAll, rows);
  const layout = useMemo(() => safeHomeRows(settings.homeRows), [settings.homeRows]);
  const christmas = useBpChristmas() && studio && !isRowHidden(layout, CHRISTMAS_ROW);
  const slots = useMemo(
    () =>
      bpHomeSlots(
        layout,
        rows.map((row) => row.key),
        christmas,
      ),
    [layout, rows, christmas],
  );
  // The banner follows the ring until somebody picks what stands in it. Kids' Home and the
  // classic look have no way to pick.
  const chosen = studio && !heroHidden ? layout.heroSource : null;
  const banner = useBpBannerTitles(chosen, { all, hero, ready: !loading }, cwReady ? cwAll : null);
  const bannerShown = chosen !== null && banner?.length !== 0;
  const grid = useBpRowGrid();
  const { activeId } = useProfiles();
  const plain = useMemo(
    () => new Set(studio ? readHomeCarry(activeId ?? "default").plain : []),
    // A change to it always saves the layout too.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [studio, activeId, layout],
  );
  const homeSignature = bpHomeSignature(cwShown, showServices, showCollections, rows);
  const signature = bpRailSignature([
    homeSignature,
    bannerShown ? "banner" : "",
    grid.target ? "grid" : "",
    ...slots
      .filter(({ key }) => ownRows.find((row) => row.key === key && !bpOwnRowShown(row)) == null)
      .map(({ key, after }) => `${key}<${after ?? ""}`),
  ]);
  const pageRef = useRef<HTMLDivElement | null>(null);
  const phase = useBpPagePhase(pageRef);
  const { railRef, activeRow, railShift } = useBpRail(
    bpRailSignature([signature, String(cw.length)]),
  );
  useBpLayoutReflow({ railRef, signature, routeKey: "home" });
  const head = rows.slice(0, SERVICES_SLOT);
  const tail = rows.slice(SERVICES_SLOT, VISIBLE_ROWS);

  const seedItem = cw[0];
  // A row somebody added brings its titles later, so the first one may have none yet.
  const firstFull = rows.find((row) => row.metas.length > 0);
  const seedMeta = firstFull?.metas[0];
  const seed = useMemo(() => (seedItem ? cwMeta(seedItem) : seedMeta), [seedItem, seedMeta]);

  const heroPool = useMemo(() => (firstFull?.metas ?? []).slice(0, 8), [firstFull]);
  useBpHeroCycle(heroPool, heroPool.length > 1 && !isAndroidTv());

  // Continue watching and the catalogs resolve at different moments. Emitting a
  // seed before both have settled hands data-bp-autofocus from one row to
  // another mid-flight, and the settle pass then drags the ring across with it.
  // Live only ever holds the seed provisionally: BpLiveRow renders nothing
  // without playlists, so latching it would leave the view with no autofocus at
  // all and park the ring in the top bar.
  const seedRowRef = useRef<"banner" | "cw" | "catalog" | null>(null);
  if (seedRowRef.current === null && cwReady && !loading && banner !== null) {
    if (bannerShown) seedRowRef.current = "banner";
    else if (cw.length > 0) seedRowRef.current = "cw";
    else if (firstFull) seedRowRef.current = "catalog";
  }
  const seedRow: "banner" | "cw" | "catalog" | "live" = seedRowRef.current ?? "live";

  // Continue watching reorders by recency, so a remembered card points at a
  // different title on the way back. Home always opens on the first one, and
  // only that row forgets: every other row keeps its per-row memory.
  useEffect(() => {
    forgetBpPosition("home");
    forgetBpRowPosition("home", "cw");
    unpinBpMeta();
  }, []);

  useEffect(() => {
    unpinBpMeta();
    seedBpMeta(seed ?? null);
  }, [seed?.id]);

  useEffect(() => () => publishBpBand(null), []);

  // Only a band that owns its own backdrop has nothing better to put in the
  // hero. A card-owning band already has the focused title, so flashing its
  // label first just delays the hero and reads as the page loading twice.
  useEffect(() => {
    setIdentityUp(band?.owns === "band");
  }, [band]);

  if (grid.target) return <BpRowGrid target={grid.target} onSelect={onSelect} />;

  if (loading && rows.length === 0 && cw.length === 0)
    return <BpPageSkeleton topClass="pt-[var(--bp-page-top)]" />;

  if (failed && rows.length === 0 && cw.length === 0) {
    if (studio)
      return (
        <BpsEmptyState
          className="h-full"
          title={t("Couldn't load your catalogs")}
          description={t(
            "Pier couldn't reach the catalog servers. Check the connection and reopen Big Picture.",
          )}
          action={
            <BpsButton tone="primary" autofocus onSelect={() => goBigPictureTab("settings")}>
              {t("Open settings")}
            </BpsButton>
          }
        />
      );
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
        <h2 className="font-display text-[clamp(20px,3vh,38px)] font-semibold text-ink">
          {t("Couldn't load your catalogs")}
        </h2>
        <p className="max-w-md text-[clamp(13px,1.85vh,21px)] text-ink-muted">
          {t(
            "Pier couldn't reach the catalog servers. Check the connection and reopen Big Picture.",
          )}
        </p>
      </div>
    );
  }

  // Indices come from position in this list, never from arithmetic: a gap in
  // data-bp-rail-row is what breaks vertical navigation outright.
  const entries: BpRailEntry[] = [];
  // Pushed even when empty, as every other row here, so none of them renumbers the rest.
  const pushSlots = (those: typeof slots, band: BpRailEntry["band"]) => {
    for (const { key } of those) {
      if (key === CHRISTMAS_ROW) {
        entries.push({
          key,
          band,
          node: (
            <BpFeastRow title={layout.renamed[key] ?? t("Christmas Picks")} onSelect={onSelect} />
          ),
        });
        continue;
      }
      const row = ownRows.find((own) => own.key === key);
      if (!row) continue;
      entries.push({
        key,
        band: key === "home-manga" ? "reading" : band,
        node: <BpOwnHomeRow row={row} />,
      });
    }
  };
  const pushAfter = (row: HomeRow, band: BpRailEntry["band"]) =>
    pushSlots(
      slots.filter((slot) => slot.after === row.key),
      band,
    );
  // Above the first catalog row: Christmas Picks, and whatever was put under it, stands below
  // Streaming, and Harbor's own rows above it.
  const opening = slots.filter((slot) => slot.after === null);
  const feast = opening.findIndex((slot) => slot.key === CHRISTMAS_ROW);
  const split = feast < 0 ? opening.length : feast;

  if (chosen !== null)
    entries.push({
      key: "hero",
      band: "resume",
      node: (
        <BpBannerRow
          rowKey="hero"
          metas={banner}
          onSelect={onSelect}
          autofocusFirst={seedRow === "banner"}
        />
      ),
    });

  // Pushed UNCONDITIONALLY, so a hidden row keeps its index (BpCwRow returns null and
  // empty:hidden collapses the wrapper) instead of renumbering every row below it.
  // settings.update is a live context: a synced layout hiding "cw" arrives mid-session,
  // which is exactly the renumber under a live ring that useBpLayoutReflow must survive.
  {
    entries.push({
      key: "cw",
      band: "resume",
      node: (
        <BpCwRow
          items={cw}
          loading={!cwReady && !cwHidden}
          onSelect={onSelect}
          autofocusFirst={seedRow === "cw"}
          lead={{
            rowKey: "cw",
            title: studio ? t("Continue Watching") : t("Jump back in"),
            action: t("Your library"),
            tab: "library",
          }}
        />
      ),
    });
  }

  pushSlots(opening.slice(0, split), "resume");

  entries.push({
    key: "services",
    // Studio's row holds titles, so the hero speaks for the card under the ring.
    band: studio ? "catalog" : "services",
    node: !showServices ? null : studio ? (
      <BpStreamingRow
        services={services}
        onSelect={onSelect}
        onOpen={openService}
        lead={{
          rowKey: "services",
          title: t("Streaming"),
          action: t("See all"),
          tab: "settings",
        }}
      />
    ) : (
      <BpServiceRow
        services={services}
        onOpen={openService}
        lead={{
          rowKey: "services",
          title: t("Your streaming"),
          action: t("Manage"),
          tab: "settings",
        }}
      />
    ),
  });
  pushSlots(opening.slice(split), "catalog");

  // Pushed unconditionally: BpLiveRow renders nothing without playlists, and the
  // empty wrapper collapses via empty:hidden, so rail indices stay contiguous
  // without bp-home having to duplicate the playlist fetch to predict it.
  entries.push({
    key: "live",
    band: "live",
    node: (
      <BpLiveRow
        autofocusFirst={seedRow === "live"}
        lead={{
          rowKey: "live",
          title: t("Guide"),
          action: t("Live TV"),
          tab: "live",
        }}
      />
    ),
  });

  // Desktop home.tsx draws the first catalog row as a numbered Top 10 unless
  // Home is in classic mode, titled "Top 10 …" when its name has no "top".
  // "Show as a normal row" on that one is kept beside the layout (lib/cloud/home-layout).
  const topFirst =
    settings.homeMode !== "classic" && (rows[0]?.metas.length ?? 0) >= 10 && !plain.has(rows[0].key);
  head.forEach((row, i) => {
    const top = topFirst && i === 0;
    const title = !top
      ? row.name
      : row.name.toLowerCase().includes("top")
        ? t(row.name)
        : t("Top 10 {name}", { name: t(row.name) });
    entries.push({
      key: row.key,
      band: "catalog",
      node: (
        <BpHomeCatalogRow
          title={title}
          row={row}
          ranked={top || undefined}
          numerals={numerals}
          onSelect={onSelect}
          onGrid={grid.open}
          autofocusFirst={seedRow === "catalog" && row === firstFull}
        />
      ),
    });
    pushAfter(row, "catalog");
  });

  entries.push({
    key: "collections",
    band: "collections",
    node: showCollections ? (
      <BpCollectionsRow
        onOpen={openCollection}
        lead={{
          rowKey: "collections",
          title: t("Collections"),
          action: t("View all"),
          tab: "collections",
        }}
      />
    ) : null,
  });

  for (const row of tail) {
    entries.push({
      key: row.key,
      band: "more",
      node: (
        <BpHomeCatalogRow
          title={row.name}
          row={row}
          numerals={numerals}
          onSelect={onSelect}
          onGrid={grid.open}
          autofocusFirst={seedRow === "catalog" && row === firstFull}
        />
      ),
    });
    pushAfter(row, "more");
  }
  for (const row of rows.slice(VISIBLE_ROWS)) pushAfter(row, "more");

  return (
    <div ref={pageRef} className="relative flex h-full flex-col">
      {!(heroHidden || bannerShown) && <BpFestive over away={railShift > 0} />}
      {/* The attributes stay on this wrapper rather than on the spotlight, so
          bp-tokens sizes the hero from outside and nothing in the rail's own
          parent chain is touched. */}
      {heroHidden || bannerShown ? (
        <>
          <div className={`shrink-0 ${BP_PAGE_TOP}`} />
          <BpFestive />
        </>
      ) : (
        <div
          data-bp-home-hero
          data-bp-hero-mode={bpHeroMode(railShift)}
          className="relative z-20 shrink-0 pt-[var(--bp-page-top)]"
        >
          <div className="relative">
            <div
              className={`motion-reduce:transition-none ${
                identityUp
                  ? "opacity-0 transition-opacity duration-[180ms] ease-[var(--bp-ease-in)]"
                  : "opacity-100 transition-opacity duration-[300ms] delay-[140ms] ease-[var(--bp-ease)]"
              }`}
            >
              <BpSpotlight phase={phase} />
            </div>
            <BpBandIdentity band={band} art={bandArt} up={identityUp} />
          </div>
        </div>
      )}
      <BpRail railRef={railRef} entries={entries} activeRow={activeRow} railShift={railShift} />
    </div>
  );
}
