import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import { fetchHeroFeed } from "@/lib/feed/hero-pool";
import { bannerSlidesOf, MIX_BANNER, PICKS_BANNER } from "@/lib/home-tiles";
import { useProxiedImageSrc } from "@/lib/remote-image-proxy";
import { useSettings } from "@/lib/settings";
import type { LibraryItem } from "@/lib/stremio";
import type { HomeRow } from "@/views/home/home-types";
import { BpArt } from "./bp-art-img";
import { cwMeta } from "./bp-cw-row";
import { publishBpMeta, registerBpTarget } from "./bp-focus-meta";
import { useBpT } from "./bp-i18n";
import { BpCardFace } from "./bp-mix-cards";
import { useBpFolderTitles } from "./bp-source-row";
import { useBpArt } from "./use-bp-art";
import { useBpCardLogo } from "./use-bp-card-logo";

const MOST = 6;
const MOST_WATCHING = 3;
const NO_METAS: Meta[] = [];

/** What is being watched first, then the picks, without a title twice. */
export function withWatching(items: readonly LibraryItem[], picks: readonly Meta[]): Meta[] {
  const watching = items
    .filter((item) => !item.caughtUp && !item.waitingForAir && (item.background || item.poster))
    .slice(0, MOST_WATCHING)
    .map((item) => cwMeta(item));
  const seen = new Set(watching.map((meta) => meta.id));
  return [...watching, ...picks.filter((meta) => !seen.has(meta.id))].slice(0, MOST);
}

/** The featured picks of the chosen feed, or the ones Home was built with. Null while they load. */
function usePicks(wanted: boolean, built: readonly Meta[], ready: boolean): readonly Meta[] | null {
  const feed = useSettings().settings.heroFeed ?? "trending";
  const [fetched, setFetched] = useState<{ feed: string; metas: Meta[] }>();
  useEffect(() => {
    if (!wanted || feed === "classic") return;
    let alive = true;
    fetchHeroFeed(feed)
      .catch(() => NO_METAS)
      .then((metas) => {
        if (alive) setFetched({ feed, metas });
      });
    return () => {
      alive = false;
    };
  }, [wanted, feed]);
  if (!wanted) return NO_METAS;
  if (feed !== "classic") {
    if (fetched?.feed !== feed) return null;
    if (fetched.metas.length >= 4) return fetched.metas;
  }
  return built.length > 0 || ready ? built : null;
}

/**
 * The titles of a banner: the featured picks, what is being watched and then the picks, or the
 * titles of a row. Null while they are on their way, and none for a row this TV does not have.
 */
export function useBpBannerTitles(
  source: string | null,
  home: { all: readonly HomeRow[]; hero: readonly Meta[]; ready: boolean },
  watching: readonly LibraryItem[] | null,
): Meta[] | null {
  const mixed = source === MIX_BANNER;
  const picks = usePicks(mixed || source === PICKS_BANNER, home.hero, home.ready);
  const row =
    source && !mixed && source !== PICKS_BANNER
      ? home.all.find((each) => each.key === source)
      : undefined;
  const folder = useBpFolderTitles(row?.sourceRow?.folders[0]);

  return useMemo(() => {
    if (!source) return NO_METAS;
    if (mixed) return picks && watching ? withWatching(watching, picks) : null;
    const metas =
      source === PICKS_BANNER ? picks : row?.sourceRow ? folder.metas : (row?.metas ?? NO_METAS);
    if (!metas || (!row && metas.length === 0 && !home.ready)) return null;
    return bannerSlidesOf([...metas], MOST).map((slide) => slide.meta);
  }, [source, mixed, picks, watching, row, folder.metas, home.ready]);
}

/**
 * The banner somebody chose: a few titles as pictures nearly as wide as the page. It stays
 * still, because a television stick that draws a new picture by itself drops key presses.
 */
export const BpBannerRow = memo(function BpBannerRow({
  rowKey,
  metas,
  slim,
  onSelect,
  autofocusFirst,
}: {
  rowKey: string;
  metas: readonly Meta[] | null;
  slim?: boolean;
  onSelect: (meta: Meta) => void;
  autofocusFirst?: boolean;
}) {
  const t = useBpT();
  if (metas?.length === 0) return null;
  const height = slim ? "clamp(120px, 22vh, 260px)" : "clamp(210px, 42vh, 500px)";
  return (
    <section data-bp-row data-bp-row-key={rowKey} aria-label={t("Banner")} className="relative">
      <div
        data-bp-scroll-x
        className="flex gap-[var(--bp-track-gap)] overflow-x-auto px-[var(--bp-gutter)] pt-[clamp(12px,1.5vh,24px)] pb-[40px] -mb-[28px] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {metas ? (
          metas.map((meta, i) => (
            <BannerCard
              key={meta.id}
              meta={meta}
              index={i}
              width={metas.length > 1 ? "94%" : "100%"}
              height={height}
              onSelect={onSelect}
              autofocus={autofocusFirst && i === 0}
            />
          ))
        ) : (
          <span
            className="block w-full shrink-0 rounded-[var(--bp-r-md)] bg-[var(--bp-panel)]"
            style={{ height }}
          />
        )}
      </div>
    </section>
  );
});

function BannerCard({
  meta,
  index,
  width,
  height,
  onSelect,
  autofocus,
}: {
  meta: Meta;
  index: number;
  width: string;
  height: string;
  onSelect: (meta: Meta) => void;
  autofocus?: boolean;
}) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const [loaded, setLoaded] = useState<string>();
  const art = useBpArt({
    ref,
    id: meta.id,
    type: meta.type,
    shape: "wide",
    background: meta.background,
    poster: meta.poster,
    targetWidth: 1280,
  });
  const src = useProxiedImageSrc(art.url);
  const { logo, onError } = useBpCardLogo(meta, ref, index);
  return (
    <button
      type="button"
      data-bp-focusable
      data-bp-tile="wide"
      data-bp-banner-card
      data-bp-autofocus={autofocus ? "true" : undefined}
      data-bp-restore-key={meta.id}
      ref={(el) => {
        ref.current = el;
        registerBpTarget(el, { meta });
      }}
      onFocus={() => publishBpMeta(meta)}
      onClick={() => onSelect(meta)}
      aria-label={meta.name}
      className="relative shrink-0 overflow-hidden rounded-[var(--bp-r-md)] bg-[var(--bp-panel)]"
      style={{ width, height }}
    >
      <BpArt
        src={src}
        onLoad={() => setLoaded(src)}
        onError={art.onError}
        className={`object-cover object-[50%_25%] transition-opacity duration-[var(--bp-dur-slow)] ${
          src && loaded === src ? "opacity-100" : "opacity-0"
        }`}
      />
      <BpCardFace name={meta.name} logo={logo} onLogoError={onError} />
    </button>
  );
}
