import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { ChevronRight, Play } from "lucide-react";
import { Badge, RatingBadge, SectionHeader } from "@/components/studio";
import { usePosterChain } from "@/components/poster";
import { useTitleContext } from "@/components/context-menu/use-title-context";
import { narrowMediaType, type Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { useViewActions } from "@/lib/view";

export type StudioCardShape = "portrait" | "square" | "round";

const SHAPE_WIDTH: Record<StudioCardShape, string> = {
  portrait: "w-[180px]",
  square: "w-[180px]",
  round: "w-[150px]",
};

/**
 * A Discover row in the Studio look: an 18px title with a grey source line, "See all" and ‹ ›
 * on the right, then one scrolling line of cards. Calls `onEndReached` near the end so a paged
 * row can fetch more, and shows skeletons while `loading`.
 */
export function StudioShelf({
  title,
  caption,
  onViewAll,
  onEndReached,
  loading = false,
  shape = "portrait",
  anchor,
  menu,
  children,
}: {
  title: ReactNode;
  caption?: ReactNode;
  /** Extra controls beside "See all", for example a row menu. */
  menu?: ReactNode;
  onViewAll?: () => void;
  onEndReached?: () => void;
  loading?: boolean;
  shape?: StudioCardShape;
  anchor?: string;
  children: ReactElement[];
}) {
  const t = useT();
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  const endReached = useRef(onEndReached);
  endReached.current = onEndReached;
  const update = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const pos = Math.abs(el.scrollLeft);
    setEdges({ start: pos > 2, end: pos < max - 2 });
    if (max - pos < el.clientWidth * 0.6) endReached.current?.();
  }, []);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [update, children.length, loading]);
  const page = (dir: -1 | 1) => {
    const el = scroller.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === "rtl";
    el.scrollBy({ left: (rtl ? -dir : dir) * el.clientWidth * 0.85, behavior: "smooth" });
  };
  if (!loading && children.length === 0) return null;
  const width = SHAPE_WIDTH[shape];
  return (
    <section data-scroll-anchor={anchor} className="mb-[var(--studio-row-gap)]">
      <div className="px-[var(--studio-page-x)]">
        <SectionHeader
          title={title}
          subtitle={caption}
          action={
            menu || (onViewAll && !loading) ? (
              <span className="flex items-center gap-1">
                {menu}
                {onViewAll && !loading && (
                  <button
                    type="button"
                    data-row-view-all
                    onClick={onViewAll}
                    className="group/va inline-flex shrink-0 items-center gap-1 px-2 text-[12.5px] font-medium text-ink-subtle transition-colors hover:text-ink"
                  >
                    {t("See all")}
                    <ChevronRight
                      size={14}
                      strokeWidth={2.2}
                      className="dir-icon transition-transform duration-200 group-hover/va:translate-x-0.5"
                    />
                  </button>
                )}
              </span>
            ) : undefined
          }
          onPrev={() => page(-1)}
          onNext={() => page(1)}
          canPrev={edges.start}
          canNext={edges.end}
        />
      </div>
      <div
        ref={scroller}
        data-tv-nav-zone=""
        className="flex gap-[var(--studio-card-gap)] overflow-x-auto scroll-smooth px-[var(--studio-page-x)] pb-2 pt-1 [scrollbar-width:none] motion-reduce:scroll-auto [&::-webkit-scrollbar]:hidden"
        style={{ scrollPaddingInline: "var(--studio-page-x)" }}
      >
        {loading
          ? Array.from({ length: 7 }, (_, i) => (
              <div key={i} aria-hidden className={`shrink-0 ${width}`}>
                <div
                  className={`studio-skeleton w-full ${
                    shape === "portrait"
                      ? "aspect-[2/3] rounded-[var(--studio-radius-md)]"
                      : shape === "square"
                        ? "aspect-square rounded-[var(--studio-radius-md)]"
                        : "aspect-square rounded-full"
                  }`}
                />
                <div className="studio-skeleton mt-2 h-3.5 w-3/4 rounded-[var(--studio-radius-xs)]" />
                <div className="studio-skeleton mt-1.5 h-3 w-1/2 rounded-[var(--studio-radius-xs)]" />
              </div>
            ))
          : children.map((child, i) => (
              <div key={child.key ?? i} className={`studio-anim-fade-in shrink-0 ${width}`}>
                {child}
              </div>
            ))}
      </div>
    </section>
  );
}

function CardArt({
  src,
  fallbackSrc,
  title,
  onError,
}: {
  src?: string | null;
  fallbackSrc?: string;
  title: string;
  onError?: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);
  const url = failed ? fallbackSrc : src;
  if (!url) {
    return (
      <div className="absolute inset-0 grid place-items-center bg-raised p-3 text-center text-[12.5px] font-medium leading-4 text-ink-muted">
        <span className="line-clamp-3">{title}</span>
      </div>
    );
  }
  return (
    <>
      {!loaded && <div aria-hidden className="studio-skeleton absolute inset-0" />}
      <img
        src={url}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        onLoad={() => setLoaded(true)}
        onError={() => {
          onError?.();
          if (!failed) setFailed(true);
        }}
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[var(--studio-dur-base)] ${
          loaded ? "opacity-100" : "opacity-0"
        }`}
      />
    </>
  );
}

/**
 * A Studio card with a source badge in the bottom corner of the art ("AniList", "TMDB"),
 * optional corner badges, and the title plus a grey line under it. `round` draws an artist
 * avatar with the name centred under it.
 */
export function StudioSourceCard({
  title,
  subtitle,
  image,
  fallbackImage,
  onImageError,
  source,
  topLeft,
  topRight,
  shape = "portrait",
  onOpen,
  onContextMenu,
}: {
  title: string;
  subtitle?: ReactNode;
  image?: string | null;
  fallbackImage?: string;
  onImageError?: () => void;
  source?: string;
  topLeft?: ReactNode;
  topRight?: ReactNode;
  shape?: StudioCardShape;
  onOpen: () => void;
  onContextMenu?: (e: MouseEvent<HTMLElement>) => void;
}) {
  const round = shape === "round";
  return (
    <div className="studio-card group min-w-0" data-tv-nav-cell="">
      <div
        role="button"
        tabIndex={0}
        aria-label={title}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpen();
          }
        }}
        onContextMenu={onContextMenu}
        className={`studio-card-media relative w-full cursor-pointer overflow-hidden bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink ${
          shape === "portrait" ? "aspect-[2/3]" : "aspect-square"
        } ${round ? "rounded-full" : "rounded-[var(--studio-radius-md)]"}`}
      >
        <CardArt src={image} fallbackSrc={fallbackImage} title={title} onError={onImageError} />
        {!round && (
          <>
            <div
              aria-hidden
              className="studio-card-play pointer-events-none absolute inset-0 grid place-items-center"
            >
              <span className="grid h-11 w-11 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                <Play size={18} strokeWidth={0} fill="currentColor" />
              </span>
            </div>
            {topLeft && <div className="absolute start-2 top-2 flex gap-1">{topLeft}</div>}
            {topRight && <div className="absolute end-2 top-2 flex gap-1">{topRight}</div>}
            {source && (
              <div className="absolute bottom-2 start-2">
                <Badge tone="overlay">{source}</Badge>
              </div>
            )}
          </>
        )}
      </div>
      <div className={`mt-2 min-w-0 px-0.5 ${round ? "text-center" : ""}`}>
        <div className="truncate text-[13px] font-medium leading-5 text-ink">{title}</div>
        {subtitle && (
          <div className="truncate text-[12px] leading-4 text-ink-muted">{subtitle}</div>
        )}
      </div>
    </div>
  );
}

/** "2024 · Movie" for a title. */
export function useMetaSubtitle() {
  const t = useT();
  return (meta: Meta) => {
    const year = (meta.releaseInfo ?? "").match(/\d{4}/)?.[0];
    const kind =
      meta.type === "series"
        ? t("Series")
        : meta.type === "movie"
          ? t("Movie")
          : meta.type === "anime"
            ? t("Anime")
            : meta.type === "channel" || meta.type === "tv"
              ? t("Channel")
              : undefined;
    return [year, kind].filter(Boolean).join(" · ");
  };
}

/** A title card for Studio rows: Harbor's poster chain, its context menu and its detail page. */
export const StudioMetaCard = memo(function StudioMetaCard({
  meta,
  source,
  onBeforeOpen,
  exact = false,
}: {
  meta: Meta;
  /** A badge on the art, for rows whose source matters (ebook libraries). Titles carry none. */
  source?: string | null;
  /** Runs before the detail page opens, for example to close search. */
  onBeforeOpen?: () => void;
  /** Open this exact id instead of letting the detail page resolve a better one. */
  exact?: boolean;
}) {
  const { settings } = useSettings();
  const { openMeta } = useViewActions();
  const subtitle = useMetaSubtitle();
  const chain = usePosterChain(settings.rpdbKey, meta.id, meta.poster, narrowMediaType(meta.type));
  const onContextMenu = useTitleContext(meta, chain.src ?? meta.poster);
  const rating = Number(meta.imdbRating);
  return (
    <StudioSourceCard
      title={meta.name}
      subtitle={subtitle(meta)}
      image={chain.src ?? null}
      fallbackImage={meta.poster}
      onImageError={chain.onError}
      source={source ?? undefined}
      topRight={
        Number.isFinite(rating) && rating > 0 ? (
          <span data-card-badges>
            <RatingBadge value={rating} />
          </span>
        ) : undefined
      }
      onOpen={() => {
        onBeforeOpen?.();
        if (exact) openMeta(meta, { exact: true });
        else openMeta(meta);
      }}
      onContextMenu={onContextMenu}
    />
  );
});
