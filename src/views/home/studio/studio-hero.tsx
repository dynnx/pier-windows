import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Check, Info, ListPlus, ListVideo, Pause, X } from "lucide-react";
import { Play } from "@/components/icons/play-filled";
import type { Slide } from "@/components/hero-carousel";
import { MenuItem, MenuSeparator, SplitButton, buttonClass } from "@/components/studio";
import { useAuth } from "@/lib/auth";
import type { Meta } from "@/lib/cinemeta";
import type { ContinueDismiss } from "@/lib/continue-card-actions";
import { useT, useUiLanguage } from "@/lib/i18n";
import type { ChannelStat } from "@/lib/iptv/channel-stats";
import { useLivingArt } from "@/lib/living-color";
import { peekCachedLogo, resolveLogo } from "@/lib/logo";
import { resolveMeta } from "@/lib/meta-resource";
import { useSettings } from "@/lib/settings";
import {
  isAnimeCwItem,
  libraryMetaType,
  resolvedEpisodeCoords,
  type LibraryItem,
} from "@/lib/stremio";
import { useTitleLogo } from "@/lib/title-logo";
import {
  fetchFirstTrailer,
  resolveTrailerQuality,
  trailerSrc,
  type TrailerInfo,
} from "@/lib/trailer";
import { resolveTrailerCandidates } from "@/lib/trailer-resolver";
import { useTrailerVideo } from "@/lib/use-trailer-video";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { observe, usePageVisible } from "@/lib/visibility";
import { useView, type View } from "@/lib/view";
import { toggleWatchlist, useInWatchlist } from "@/lib/watchlist";
import { cwCommandsFor } from "./cw-commands";
import { channelInitials, playLiveStat } from "./live-channels";
import { relativeAgo } from "./relative-time";
import "./studio-home.css";

export type StudioHeroSlide =
  | { kind: "cw"; key: string; item: LibraryItem }
  | { kind: "live"; key: string; stat: ChannelStat }
  | { kind: "featured"; key: string; slide: Slide };

const ROTATE_MS = 10_000;
const ROTATE_TRAILER_MS = 22_000;
const TRAILER_LINGER_MS = 2_500;
const MAX_CW = 4;
const MAX_LIVE = 2;
const MAX_FEATURED = 4;

function lastWatchedAt(item: LibraryItem): number {
  const at = Date.parse(item.state?.lastWatched ?? item._mtime ?? "");
  return Number.isFinite(at) ? at : 0;
}

/**
 * What the Studio hero rotates through: the titles being watched (and live channels from the
 * last day, in the order they were on), then Harbor's featured picks.
 */
export function buildStudioHeroSlides(
  cw: LibraryItem[],
  live: ChannelStat[],
  featured: Slide[],
): StudioHeroSlide[] {
  const watching: Array<{ at: number; slide: StudioHeroSlide }> = [];
  for (const item of cw) {
    if (watching.length >= MAX_CW) break;
    if (item.caughtUp || item.waitingForAir) continue;
    if (!item.background && !item.poster) continue;
    watching.push({ at: lastWatchedAt(item), slide: { kind: "cw", key: `cw:${item._id}`, item } });
  }
  for (const stat of live.slice(0, MAX_LIVE)) {
    watching.push({ at: stat.lastAt, slide: { kind: "live", key: `live:${stat.id}`, stat } });
  }
  watching.sort((a, b) => b.at - a.at);
  const seen = new Set(cw.map((item) => item._id));
  const picks = featured
    .filter((slide) => !seen.has(slide.meta.id))
    .slice(0, MAX_FEATURED)
    .map<StudioHeroSlide>((slide) => ({ kind: "featured", key: `f:${slide.meta.id}`, slide }));
  return [...watching.map((entry) => entry.slide), ...picks];
}

/* ───────────── Art and text for a slide ───────────── */

type Details = { meta: Meta; backdrop?: string; episodeTitle?: string };

const detailCache = new Map<string, Details>();
const detailInflight = new Map<string, Promise<Details>>();

function upsize(url?: string): string | undefined {
  if (!url) return url;
  return url
    .replace(/\/t\/p\/(w\d+)\//, "/t/p/w1280/")
    .replace(/(images\.metahub\.space\/background\/)(small|medium)\//i, "$1large/");
}

function cwBaseMeta(item: LibraryItem): Meta {
  return {
    id: item._id,
    type: libraryMetaType(item.type),
    name: item.name,
    poster: item.poster,
    background: item.background,
  };
}

function cwEpisode(item: LibraryItem): { season: number; episode: number } | null {
  if (item.type !== "series" || isAnimeCwItem(item)) return null;
  const coords = resolvedEpisodeCoords(item);
  return coords && coords.episode > 0 ? coords : null;
}

function baseDetails(slide: StudioHeroSlide): Details | null {
  if (slide.kind === "live") return null;
  if (slide.kind === "featured") {
    const meta = slide.slide.meta;
    return { meta, backdrop: upsize(meta.background ?? meta.poster) };
  }
  const meta = cwBaseMeta(slide.item);
  return { meta, backdrop: upsize(slide.item.background ?? slide.item.poster) };
}

function loadDetails(slide: StudioHeroSlide, authKey: string | null): Promise<Details> | null {
  if (slide.kind !== "cw") return null;
  const key = `${slide.key}|${slide.item.state?.video_id ?? ""}`;
  const pending = detailInflight.get(key);
  if (pending) return pending;
  const base = baseDetails(slide)!;
  const ep = cwEpisode(slide.item);
  const type = slide.item.type === "series" ? "series" : "movie";
  const promise = resolveMeta(authKey, type, slide.item._id)
    .catch(() => null)
    .then((full) => {
      const video = ep
        ? full?.videos?.find(
            (v) => v.season === ep.season && (v.episode ?? v.number) === ep.episode,
          )
        : undefined;
      const details: Details = {
        meta: full ? { ...full, id: base.meta.id, type: base.meta.type } : base.meta,
        backdrop: upsize(full?.background ?? slide.item.background ?? slide.item.poster),
        episodeTitle: (video?.name ?? video?.title)?.trim() || undefined,
      };
      detailCache.set(key, details);
      return details;
    })
    .finally(() => detailInflight.delete(key));
  detailInflight.set(key, promise);
  return promise;
}

function useSlideDetails(slide: StudioHeroSlide, enabled: boolean): Details | null {
  const { authKey } = useAuth();
  const cacheKey = slide.kind === "cw" ? `${slide.key}|${slide.item.state?.video_id ?? ""}` : "";
  const [loaded, setLoaded] = useState<Details | null>(() => detailCache.get(cacheKey) ?? null);
  useEffect(() => {
    setLoaded(detailCache.get(cacheKey) ?? null);
    if (!enabled || detailCache.has(cacheKey)) return;
    let alive = true;
    void loadDetails(slide, authKey ?? null)?.then((details) => {
      if (alive) setLoaded(details);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey, enabled, authKey]);
  return loaded ?? baseDetails(slide);
}

function useSlideLogo(meta: Meta | undefined, enabled: boolean): string | undefined {
  const { settings } = useSettings();
  const pinned = useTitleLogo(meta?.id);
  const [logo, setLogo] = useState<string | undefined>(() =>
    meta ? peekCachedLogo(settings.tmdbKey, meta) : undefined,
  );
  useEffect(() => {
    if (!meta) return;
    const seed = peekCachedLogo(settings.tmdbKey, meta);
    setLogo(seed);
    if (seed || !enabled) return;
    let alive = true;
    resolveLogo(settings.tmdbKey, meta)
      .then((found) => {
        if (alive) setLogo(found);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta?.id, meta?.logo, settings.tmdbKey, enabled]);
  return pinned ?? logo;
}

/* ───────────── The hero ───────────── */

export function StudioHero({
  slides,
  playTrailers,
  onDismissCw,
  children,
  page = "home",
}: {
  slides: StudioHeroSlide[];
  playTrailers: boolean;
  /** The page it sits on; it only turns and paints the living art while that page is open. */
  page?: View;
  onDismissCw?: ContinueDismiss;
  /** Customize button and invitations placed over the hero. */
  children?: ReactNode;
}) {
  const t = useT();
  const reduce = useReducedMotion();
  const pageVisible = usePageVisible();
  const { view, meta: openDetail, player, picker } = useView();
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [active, setActive] = useState(0);
  // Under reduced motion the slides wait for the user instead of turning on their own.
  const [paused, setPaused] = useState(reduce);
  useEffect(() => {
    if (reduce) setPaused(true);
  }, [reduce]);
  const [hovered, setHovered] = useState(false);
  const [inViewport, setInViewport] = useState(true);
  const count = slides.length;
  const index = count > 0 ? Math.min(active, count - 1) : 0;
  const current = slides[index];
  const onScreen = pageVisible && inViewport && view === page && !openDetail && !player && !picker;

  useLivingArt(
    current ? baseDetails(current)?.backdrop : undefined,
    view === page && !openDetail && !player && !picker,
  );

  useEffect(() => {
    if (!root) return;
    return observe(root, setInViewport);
  }, [root]);

  // A slide that went away (dismissed, finished) must not leave the dots pointing past the end.
  useEffect(() => {
    if (active >= count && count > 0) setActive(count - 1);
  }, [active, count]);

  const trailerSlide = playTrailers && current?.kind === "featured";
  useEffect(() => {
    if (count < 2 || paused || hovered || !onScreen) return;
    const id = window.setTimeout(
      () => setActive((i) => (i + 1) % count),
      trailerSlide ? ROTATE_TRAILER_MS : ROTATE_MS,
    );
    return () => window.clearTimeout(id);
  }, [index, count, paused, hovered, onScreen, trailerSlide]);

  if (!current)
    return (
      <section ref={setRoot} aria-hidden className="relative h-[clamp(460px,64vh,700px)] w-full">
        <div className="absolute inset-x-[var(--studio-home-x)] bottom-7 flex flex-col gap-4">
          <div className="studio-skeleton h-4 w-44 rounded-full" />
          <div className="studio-skeleton h-16 w-72 rounded-[var(--studio-radius-md)]" />
          <div className="studio-skeleton h-11 w-40 rounded-full" />
        </div>
      </section>
    );

  const mosaic = slides
    .map((slide) => {
      const base = baseDetails(slide);
      return base?.backdrop;
    })
    .filter((url): url is string => !!url)
    .slice(0, 8);

  return (
    <section
      ref={setRoot}
      data-studio-hero=""
      aria-roledescription="carousel"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      className="relative h-[clamp(460px,64vh,700px)] w-full overflow-hidden"
    >
      <div className="studio-hero-stage absolute inset-0">
        {slides.map((slide, i) => {
          const near =
            i === index || i === (index + 1) % count || i === (index - 1 + count) % count;
          return (
            <HeroBackdrop
              key={slide.key}
              slide={slide}
              active={i === index}
              load={near}
              mosaic={mosaic}
              trailer={playTrailers && i === index && onScreen && slide.kind === "featured"}
            />
          );
        })}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-canvas/75 via-canvas/20 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-canvas via-canvas/45 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-canvas/50 to-transparent" />
      </div>

      <div className="absolute inset-x-0 bottom-0 px-[var(--studio-home-x)] pb-7">
        {/* The other end of the banner holds Midwinter and Customize home. */}
        <div className="max-w-[60%]">
          <HeroContent key={current.key} slide={current} onDismissCw={onDismissCw} />
        </div>
      </div>
      {count > 1 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-1.5 flex justify-center">
          <div className="pointer-events-auto flex items-center gap-3">
            <div className="shm-hero-dots flex items-center gap-1.5" role="tablist">
              {slides.map((slide, i) => (
                <button
                  key={slide.key}
                  type="button"
                  role="tab"
                  aria-selected={i === index}
                  aria-label={t("Slide {n}", { n: i + 1 })}
                  data-active={i === index ? "" : undefined}
                  onClick={() => setActive(i)}
                  className={`shm-hero-dot rounded-full ${i === index ? "bg-white" : "bg-white/35 hover:bg-white/60"}`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPaused((v) => !v)}
              aria-label={paused ? t("studioHome.playSlideshow") : t("studioHome.pauseSlideshow")}
              title={paused ? t("studioHome.playSlideshow") : t("studioHome.pauseSlideshow")}
              className="grid h-7 w-7 place-items-center rounded-full bg-black/45 text-white backdrop-blur-md transition-colors hover:bg-black/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              {paused ? (
                <Play size={11} className="ms-px" />
              ) : (
                <Pause size={11} fill="currentColor" strokeWidth={0} />
              )}
            </button>
          </div>
        </div>
      )}
      {children}
    </section>
  );
}

/* ───────────── Backdrop layer ───────────── */

function HeroBackdrop({
  slide,
  active,
  load,
  mosaic,
  trailer,
}: {
  slide: StudioHeroSlide;
  active: boolean;
  load: boolean;
  mosaic: string[];
  trailer: boolean;
}) {
  const details = useSlideDetails(slide, load);
  const [failed, setFailed] = useState<string[]>([]);
  // The resolved art first; the pictures the Continue watching card falls back to when it is gone.
  const saved =
    slide.kind === "cw" ? slide.item : slide.kind === "featured" ? slide.slide.meta : null;
  const src = [details?.backdrop, upsize(saved?.background), upsize(saved?.poster)].find(
    (url) => url && !failed.includes(url),
  );
  return (
    <div
      className="shm-hero-layer pointer-events-none absolute inset-0"
      data-active={active ? "" : undefined}
      aria-hidden
    >
      {slide.kind === "live" ? (
        <LiveMosaic urls={mosaic} />
      ) : (
        load &&
        src && (
          <img
            src={src}
            alt=""
            decoding="async"
            draggable={false}
            onError={() => setFailed((urls) => [...urls, src])}
            className="shm-hero-art absolute inset-0 h-full w-full object-cover object-[center_20%]"
          />
        )
      )}
      {trailer && slide.kind === "featured" && <HeroTrailer meta={slide.slide.meta} />}
    </div>
  );
}

function LiveMosaic({ urls }: { urls: string[] }) {
  const tiles = urls.length > 0 ? [...urls, ...urls, ...urls].slice(0, 8) : [];
  return (
    <div className="shm-hero-mosaic absolute inset-y-6 end-0 start-[38%] grid grid-cols-4 grid-rows-2 gap-3 opacity-35">
      {tiles.map((url, i) => (
        <div key={i} className="overflow-hidden rounded-[var(--studio-radius-md)] bg-elevated">
          <img src={url} alt="" draggable={false} className="h-full w-full object-cover" />
        </div>
      ))}
    </div>
  );
}

/** A featured title's trailer, muted, after a moment on the slide; the same setting as before. */
function HeroTrailer({ meta }: { meta: Meta }) {
  const { settings } = useSettings();
  const quality = resolveTrailerQuality(settings.autoplayTrailerQuality);
  const [info, setInfo] = useState<TrailerInfo | null>(null);
  const [lingered, setLingered] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setLingered(true), TRAILER_LINGER_MS);
    return () => window.clearTimeout(id);
  }, []);
  useEffect(() => {
    let alive = true;
    resolveTrailerCandidates(meta, settings.tmdbKey)
      .then((ids) => (ids.length > 0 ? fetchFirstTrailer(ids, quality, () => alive) : null))
      .then((found) => {
        if (alive && found) setInfo(found);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [meta, settings.tmdbKey, quality]);
  const { slot, ready } = useTrailerVideo({
    src: info ? trailerSrc(info) : null,
    active: !!info,
    playing: !!info && lingered,
    muted: true,
    volume: 0,
    className:
      "absolute left-1/2 top-1/2 h-[112%] w-[112%] -translate-x-1/2 -translate-y-1/2 object-cover",
    loop: true,
  });
  return (
    <div
      className="absolute inset-0 overflow-hidden transition-opacity duration-700"
      style={{ opacity: ready && lingered ? 1 : 0 }}
    >
      <div ref={slot} className="absolute inset-0" />
    </div>
  );
}

/* ───────────── Text and actions ───────────── */

const rise = (i: number): CSSProperties => ({ "--i": i }) as CSSProperties;

function HeroContent({
  slide,
  onDismissCw,
}: {
  slide: StudioHeroSlide;
  onDismissCw?: ContinueDismiss;
}) {
  if (slide.kind === "live") return <LiveContent stat={slide.stat} />;
  if (slide.kind === "cw") return <WatchingContent item={slide.item} onDismissCw={onDismissCw} />;
  return <FeaturedContent slide={slide.slide} />;
}

function Breadcrumb({ parts }: { parts: string[] }) {
  return (
    <p
      className="shm-hero-rise flex min-w-0 items-center gap-2 text-[12.5px] leading-5 text-ink-muted"
      style={rise(0)}
    >
      {parts.map((part, i) => (
        <span key={i} className="flex min-w-0 items-center gap-2">
          {i > 0 && <span className="text-ink-subtle">/</span>}
          <span className="truncate">{part}</span>
        </span>
      ))}
    </p>
  );
}

function TitleArt({ title, logo }: { title: string; logo?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const showLogo = logo && logo !== broken;
  return (
    <div className="shm-hero-rise mt-4 flex h-[104px] items-end" style={rise(1)}>
      {showLogo ? (
        <img
          src={logo}
          alt={title}
          draggable={false}
          onError={() => setBroken(logo)}
          className="max-h-[104px] w-auto max-w-[min(420px,60vw)] object-contain object-left drop-shadow-[0_4px_18px_rgba(0,0,0,0.45)]"
        />
      ) : (
        <h2 className="line-clamp-2 max-w-[640px] text-[44px] font-semibold leading-[1.1] tracking-tight text-ink">
          {title}
        </h2>
      )}
    </div>
  );
}

function InfoButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 text-white backdrop-blur-md transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
    >
      <Info size={17} strokeWidth={2} aria-hidden />
    </button>
  );
}

function WatchingContent({
  item,
  onDismissCw,
}: {
  item: LibraryItem;
  onDismissCw?: ContinueDismiss;
}) {
  const t = useT();
  const { openMeta, openPicker } = useView();
  const details = useSlideDetails({ kind: "cw", key: `cw:${item._id}`, item }, true);
  const meta = details?.meta ?? cwBaseMeta(item);
  const logo = useSlideLogo(meta, true);
  const ep = cwEpisode(item);
  const dur = item.state?.duration ?? 0;
  const off = item.state?.timeOffset ?? 0;
  const progress = !item.upNext && dur > 0 ? Math.min(1, off / dur) : 0;
  const parts = [t("Continue Watching")];
  if (ep) parts.push(t("studioHome.seasonEpisode", { season: ep.season, episode: ep.episode }));
  const episode = ep ? { season: ep.season, episode: ep.episode } : undefined;
  const play = () => {
    const commands = cwCommandsFor(item._id);
    if (commands) void commands.play().catch(() => {});
    else openPicker(meta, episode, { autoPlay: true, resume: true });
  };
  const choose = () => {
    const commands = cwCommandsFor(item._id);
    if (commands) void commands.chooseSource().catch(() => {});
    else openPicker(meta, episode);
  };
  const details$ = () => openMeta(meta, episode ? { episodeHint: episode } : undefined);
  return (
    <div className="min-w-0 max-w-[640px] flex-1">
      <Breadcrumb parts={parts} />
      <TitleArt title={item.name} logo={logo} />
      {details?.episodeTitle && (
        <p
          className="shm-hero-rise mt-4 truncate text-[12.5px] leading-5 text-ink/85"
          style={rise(2)}
        >
          {details.episodeTitle}
        </p>
      )}
      {progress > 0 && (
        <div
          className="shm-hero-rise mt-2.5 h-1 w-[min(422px,36vw)] max-w-full overflow-hidden rounded-full bg-white/25"
          style={rise(3)}
        >
          <div className="h-full rounded-full bg-white" style={{ width: `${progress * 100}%` }} />
        </div>
      )}
      <div className="shm-hero-rise mt-5 flex items-center gap-3" style={rise(4)}>
        <SplitButton
          label={item.upNext ? t("Play") : t("Resume")}
          icon={<Play size={16} />}
          onClick={play}
          menu={(close) => (
            <>
              <MenuItem
                icon={<ListVideo size={16} />}
                label={t("Choose another source")}
                onSelect={() => {
                  close();
                  choose();
                }}
              />
              <MenuItem
                icon={<Info size={16} />}
                label={t("Open details")}
                onSelect={() => {
                  close();
                  details$();
                }}
              />
              {onDismissCw && (
                <>
                  <MenuSeparator />
                  <MenuItem
                    icon={<X size={16} />}
                    label={t("Remove from Continue Watching")}
                    onSelect={() => {
                      close();
                      void Promise.resolve(onDismissCw(item)).catch(() => {});
                    }}
                  />
                </>
              )}
            </>
          )}
        />
        <InfoButton label={t("Open details")} onClick={details$} />
      </div>
    </div>
  );
}

function FeaturedContent({ slide }: { slide: Slide }) {
  const t = useT();
  const { openMeta } = useView();
  const meta = slide.meta;
  const logo = useSlideLogo(meta, true);
  const inWatchlist = useInWatchlist(meta.id);
  const open = () => openMeta({ ...meta, logo: logo ?? meta.logo });
  const parts = slide.rank
    ? [
        t("#{position} in {label} Today", {
          position: slide.rank.position,
          label: t(slide.rank.label),
        }),
      ]
    : [];
  const year = meta.releaseInfo?.trim();
  const about = meta.description?.trim();
  return (
    <div className="min-w-0 max-w-[640px] flex-1">
      {parts.length > 0 && <Breadcrumb parts={parts} />}
      <TitleArt title={meta.name} logo={logo} />
      {(year || meta.genres?.length) && (
        <p
          className="shm-hero-rise mt-4 truncate text-[12.5px] leading-5 text-ink/85"
          style={rise(2)}
        >
          {[year, ...(meta.genres ?? []).slice(0, 3)].filter(Boolean).join(" · ")}
        </p>
      )}
      {about && (
        <p
          className="shm-hero-rise mt-2.5 line-clamp-2 max-w-[520px] text-[13.5px] leading-[1.45] text-ink/75"
          style={rise(3)}
        >
          {about}
        </p>
      )}
      <div className="shm-hero-rise mt-5 flex items-center gap-3" style={rise(4)}>
        <SplitButton
          label={t("Play")}
          icon={<Play size={16} />}
          onClick={open}
          menu={(close) => (
            <>
              <MenuItem
                icon={<Info size={16} />}
                label={t("More info")}
                onSelect={() => {
                  close();
                  open();
                }}
              />
            </>
          )}
        />
        {/* Save sits beside Play, as on a title page. */}
        <button
          type="button"
          data-hero-save=""
          aria-pressed={inWatchlist}
          onClick={() =>
            toggleWatchlist({
              id: meta.id,
              type: meta.type,
              name: meta.name,
              poster: meta.poster,
              addonOrigin: meta.addonOrigin,
              videos: meta.videos,
            })
          }
          className={buttonClass("secondary", "lg")}
        >
          {inWatchlist ? (
            <Check size={17} strokeWidth={2.4} aria-hidden />
          ) : (
            <ListPlus size={17} strokeWidth={2.1} aria-hidden />
          )}
          {inWatchlist ? t("In library") : t("Save to library")}
        </button>
        <InfoButton label={t("More info")} onClick={open} />
      </div>
    </div>
  );
}

function LiveContent({ stat }: { stat: ChannelStat }) {
  const t = useT();
  const lang = useUiLanguage();
  const { openPlayer } = useView();
  const [broken, setBroken] = useState(false);
  const ago = useMemo(() => relativeAgo(stat.lastAt, lang), [stat.lastAt, lang]);
  return (
    <div className="min-w-0 max-w-[640px] flex-1">
      <Breadcrumb parts={[t("Continue Watching")]} />
      <div className="shm-hero-rise mt-4 flex items-center gap-4" style={rise(1)}>
        <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-[var(--studio-radius-md)] bg-raised text-[17px] font-semibold text-ink">
          {stat.logo && !broken ? (
            <img
              src={stat.logo}
              alt=""
              draggable={false}
              onError={() => setBroken(true)}
              className="h-full w-full object-contain p-1.5"
            />
          ) : (
            channelInitials(stat.name)
          )}
        </span>
        <h2 className="line-clamp-2 text-[36px] font-semibold leading-[1.1] tracking-tight text-ink">
          {stat.name}
        </h2>
      </div>
      <p
        className="shm-hero-rise mt-4 flex items-center gap-2 truncate text-[12.5px] leading-5 text-ink/85"
        style={rise(2)}
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" aria-hidden />
        {t("studioHome.liveWatched", { ago })}
      </p>
      <div className="shm-hero-rise mt-5 flex items-center gap-3" style={rise(3)}>
        <button
          type="button"
          onClick={() => playLiveStat(stat, openPlayer)}
          className="inline-flex h-11 items-center rounded-full bg-[var(--studio-primary-bg)] px-6 text-[14.5px] font-medium text-[var(--studio-primary-ink)] transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas motion-reduce:active:scale-100"
        >
          {t("Watch")}
        </button>
      </div>
    </div>
  );
}
