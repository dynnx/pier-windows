import { useLivingArt } from "@/lib/living-color";
import { useEffect, useRef, useState } from "react";
import { Check, Info, Pause, Play, Plus, Square, Loader2 } from "lucide-react";
import { Button, IconButton, MenuItem, SplitButton, useReducedMotion } from "@/components/studio";
import { useHeroContext } from "@/lib/context-menu";
import type { Meta } from "@/lib/cinemeta";
import type { LaneSource } from "@/lib/feed/featured/types";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { resolveTrailerCandidates } from "@/lib/trailer-resolver";
import { useLocalizedOverview } from "@/lib/use-localized-overview";
import { useViewActions } from "@/lib/view";
import { observe, usePageVisible } from "@/lib/visibility";
import { toggleWatchlist, useInWatchlist } from "@/lib/watchlist";
import { DetailHeroTrailer } from "@/views/detail/detail-hero-trailer";

const ROTATE_MS = 9000;
const CROSSFADE_MS = 700;

const LANE_LABEL: Record<LaneSource, string> = {
  similar: "Picked for you",
  seed: "Picked for you",
  streaming: "New on streaming",
  imdb: "Popular right now",
  tmdb: "Popular right now",
  trending: "Trending now",
  acclaimed: "Critically acclaimed",
  awards: "Award winners",
};

type TrailerState =
  | { id: string; status: "loading" }
  | { id: string; status: "none" }
  | { id: string; status: "playing"; ids: string[] };

/**
 * The full-bleed carousel at the top of Studio's Discover: artwork that fades into the page,
 * a small kicker, a large title, a meta line and overview, the library and trailer buttons, and
 * dots with a pause button. Advances on its own unless paused, hidden, focused or under reduced
 * motion (which starts it paused).
 */
export function StudioHero({
  items,
  sources,
  ready,
}: {
  items: Meta[];
  sources: ReadonlyMap<string, LaneSource>;
  ready: boolean;
}) {
  const t = useT();
  const { settings } = useSettings();
  const reduced = useReducedMotion();
  const visible = usePageVisible();
  const [active, setActive] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const [userPaused, setUserPaused] = useState(reduced);
  const [inView, setInView] = useState(true);
  const [focusWithin, setFocusWithin] = useState(false);
  const [trailer, setTrailer] = useState<TrailerState | null>(null);
  const root = useRef<HTMLElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const anim = useRef<Animation | null>(null);

  const count = items.length;
  const safe = count ? Math.min(active, count - 1) : 0;
  const current = count ? items[safe] : undefined;
  useLivingArt(current?.background ?? current?.poster, inView && visible);
  const trailerOn = !!trailer && trailer.id === current?.id && trailer.status === "playing";
  const running = !userPaused && !trailerOn && inView && visible && !focusWithin && count > 1;

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    return observe(el, setInView);
  }, [count > 0]);

  const go = (next: number) => {
    if (!count) return;
    const target = ((next % count) + count) % count;
    if (target === safe) return;
    setPrev(reduced ? null : safe);
    setActive(target);
    setTrailer(null);
  };
  const goRef = useRef(go);
  goRef.current = go;

  // The active dot's bar is the timer: it fills over ROTATE_MS and the slide advances when it
  // finishes, so pausing the bar pauses the carousel.
  useEffect(() => {
    const el = bar.current;
    if (!el || count < 2 || typeof el.animate !== "function") return;
    const a = el.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
      duration: ROTATE_MS,
      fill: "forwards",
    });
    a.onfinish = () => goRef.current(safe + 1);
    anim.current = a;
    return () => {
      a.onfinish = null;
      a.cancel();
      if (anim.current === a) anim.current = null;
    };
    // The dots leave the DOM while a trailer plays, so the timer restarts on a fresh bar.
  }, [safe, count, trailerOn]);

  useEffect(() => {
    const a = anim.current;
    if (!a) return;
    if (running) a.play();
    else a.pause();
  }, [running, safe, count, trailerOn]);

  const context = useHeroContext(current, current?.background ?? current?.poster);

  if (!ready && count === 0) return <HeroSkeleton />;
  if (!current) return null;

  const prevMeta = prev != null && prev !== safe ? items[prev] : undefined;

  const playTrailer = () => {
    if (trailerOn) {
      setTrailer(null);
      return;
    }
    const meta = current;
    setTrailer({ id: meta.id, status: "loading" });
    resolveTrailerCandidates(meta, settings.tmdbKey)
      .then((ids) =>
        setTrailer((s) =>
          s?.id !== meta.id
            ? s
            : ids.length
              ? { id: meta.id, status: "playing", ids }
              : { id: meta.id, status: "none" },
        ),
      )
      .catch(() => setTrailer((s) => (s?.id === meta.id ? { id: meta.id, status: "none" } : s)));
  };

  return (
    <section
      ref={root}
      aria-roledescription="carousel"
      aria-label={t("Featured")}
      onContextMenu={context}
      onFocus={() => setFocusWithin(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocusWithin(false);
      }}
      className="relative isolate h-[clamp(460px,68vh,620px)] w-full overflow-hidden"
    >
      <div aria-hidden className="studio-hero-stage absolute inset-0 -z-10">
        {prevMeta && <HeroArt key={`prev:${prevMeta.id}`} meta={prevMeta} />}
        <HeroArt key={current.id} meta={current} fade={!!prevMeta} onFaded={() => setPrev(null)} />
        {trailerOn && trailer.status === "playing" && (
          <DetailHeroTrailer key={current.id} candidateIds={trailer.ids} paused={!visible} />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-canvas via-canvas/30 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-canvas/95 via-canvas/45 to-transparent rtl:bg-gradient-to-l" />
        <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-canvas/70 to-transparent" />
      </div>

      <div className="absolute inset-x-0 bottom-0 flex items-end gap-6 px-[var(--studio-page-x)] pb-12">
        {!current.background && current.poster && (
          <img
            key={`poster:${current.id}`}
            src={current.poster}
            alt=""
            draggable={false}
            className="studio-anim-fade-up hidden w-[132px] shrink-0 rounded-[var(--studio-radius-md)] shadow-[var(--studio-shadow-card)] sm:block"
          />
        )}
        <HeroText
          key={current.id}
          meta={current}
          kicker={t(LANE_LABEL[sources.get(current.id) ?? "trending"])}
          trailer={trailer?.id === current.id ? trailer.status : null}
          onTrailer={playTrailer}
        />
        <div className="ms-auto flex shrink-0 items-center gap-3 pb-1">
          {count > 1 && !trailerOn && (
            <>
              <div role="group" aria-label={t("Slides")} className="flex items-center gap-1.5">
                {items.map((m, i) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-label={t("Show slide {n}", { n: i + 1 })}
                    aria-current={i === safe ? "true" : undefined}
                    onClick={() => go(i)}
                    className={`relative h-1.5 overflow-hidden rounded-full transition-[width,background-color] duration-[var(--studio-dur-slow)] ease-[var(--studio-ease)] motion-reduce:transition-none ${
                      i === safe ? "w-7 bg-white/30" : "w-1.5 bg-white/35 hover:bg-white/70"
                    }`}
                  >
                    {i === safe && (
                      <span
                        ref={bar}
                        className="absolute inset-0 origin-left scale-x-0 rounded-full bg-white rtl:origin-right"
                      />
                    )}
                  </button>
                ))}
              </div>
              <IconButton
                label={userPaused ? t("Play slideshow") : t("Pause slideshow")}
                icon={
                  userPaused ? (
                    <Play size={14} strokeWidth={0} fill="currentColor" />
                  ) : (
                    <Pause size={14} strokeWidth={0} fill="currentColor" />
                  )
                }
                size="sm"
                variant="secondary"
                className="bg-black/40 text-white backdrop-blur-md hover:bg-black/60"
                onClick={() => setUserPaused((p) => !p)}
              />
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function HeroArt({
  meta,
  fade = false,
  onFaded,
}: {
  meta: Meta;
  fade?: boolean;
  onFaded?: () => void;
}) {
  const art = meta.background ?? meta.poster;
  if (!art) return <div className="absolute inset-0 bg-elevated" />;
  return (
    <img
      src={art}
      alt=""
      draggable={false}
      decoding="async"
      onAnimationEnd={onFaded}
      style={fade ? { animationDuration: `${CROSSFADE_MS}ms` } : undefined}
      className={`absolute inset-0 h-full w-full object-cover object-[50%_25%] ${
        fade ? "studio-anim-fade-in" : ""
      } ${meta.background ? "" : "scale-110 opacity-60 blur-2xl"}`}
    />
  );
}

function HeroText({
  meta,
  kicker,
  trailer,
  onTrailer,
}: {
  meta: Meta;
  kicker: string;
  trailer: TrailerState["status"] | null;
  onTrailer: () => void;
}) {
  const t = useT();
  const { openMeta } = useViewActions();
  const overview = useLocalizedOverview(meta);
  const inLibrary = useInWatchlist(meta.id, [meta.imdb_id]);
  const year = (meta.releaseInfo ?? "").match(/\d{4}/)?.[0];
  const kind =
    meta.type === "series" ? t("Series") : meta.type === "movie" ? t("Movie") : undefined;
  const rating = Number(meta.imdbRating);
  const line = [
    year,
    kind,
    meta.runtime,
    ...(meta.genres ?? []).slice(0, 3),
    Number.isFinite(rating) && rating > 0 ? `★ ${rating.toFixed(1)}` : undefined,
  ].filter(Boolean);
  const toggleLibrary = () =>
    toggleWatchlist({
      id: meta.id,
      type: meta.type,
      name: meta.name,
      poster: meta.poster,
      background: meta.background ?? null,
      logo: meta.logo ?? null,
      description: meta.description ?? null,
      releaseInfo: meta.releaseInfo ?? null,
      imdbRating: meta.imdbRating ?? null,
      imdbId: meta.imdb_id ?? null,
      genres: meta.genres,
    });
  return (
    <div className="studio-anim-fade-up min-w-0 max-w-[600px] text-white">
      <div className="mb-2 flex items-center gap-2 text-[12.5px] font-medium text-white/70">
        <span>{kicker}</span>
      </div>
      <h2
        data-studio-heading
        className="line-clamp-2 text-[clamp(32px,4.2vw,52px)] font-bold leading-[1.05] tracking-[-0.02em]"
      >
        <button
          type="button"
          onClick={() => openMeta(meta)}
          className="text-start hover:underline focus-visible:outline-none focus-visible:underline"
        >
          {meta.name}
        </button>
      </h2>
      {line.length > 0 && (
        <div className="mt-3 truncate text-[13px] font-medium text-white/75">
          {line.join(" · ")}
        </div>
      )}
      {overview && (
        <p className="mt-2 line-clamp-2 max-w-[540px] text-[13.5px] leading-[1.5] text-white/70">
          {overview}
        </p>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        <SplitButton
          label={inLibrary ? t("In library") : t("Add to library")}
          icon={
            inLibrary ? <Check size={17} strokeWidth={2.4} /> : <Plus size={17} strokeWidth={2.4} />
          }
          onClick={toggleLibrary}
          size="md"
          menu={(close) => (
            <>
              <MenuItem
                icon={<Info size={14} />}
                label={t("Open details")}
                onSelect={() => {
                  close();
                  openMeta(meta);
                }}
              />
              <MenuItem
                icon={inLibrary ? <Check size={14} /> : <Plus size={14} />}
                label={inLibrary ? t("Remove from library") : t("Add to library")}
                onSelect={() => {
                  close();
                  toggleLibrary();
                }}
              />
            </>
          )}
        />
        <Button
          variant="secondary"
          size="md"
          disabled={trailer === "loading" || trailer === "none"}
          onClick={onTrailer}
          className="bg-white/15 text-white backdrop-blur-md hover:bg-white/25"
        >
          {trailer === "loading" ? (
            <Loader2 size={15} className="animate-spin motion-reduce:animate-none" />
          ) : trailer === "playing" ? (
            <Square size={13} strokeWidth={0} fill="currentColor" />
          ) : (
            <Play size={14} strokeWidth={0} fill="currentColor" />
          )}
          {trailer === "playing"
            ? t("Stop trailer")
            : trailer === "none"
              ? t("No trailer found")
              : t("Play trailer")}
        </Button>
        <IconButton
          label={t("More info")}
          icon={<Info size={17} strokeWidth={2} />}
          variant="secondary"
          size="md"
          className="bg-white/15 text-white backdrop-blur-md hover:bg-white/25"
          onClick={() => openMeta(meta)}
        />
      </div>
    </div>
  );
}

function HeroSkeleton() {
  return (
    <div
      aria-hidden
      className="relative h-[clamp(460px,68vh,620px)] w-full overflow-hidden bg-elevated/40"
    >
      <div className="absolute inset-x-0 bottom-0 px-[var(--studio-page-x)] pb-12">
        <div className="studio-skeleton h-3 w-40 rounded-[var(--studio-radius-xs)]" />
        <div className="studio-skeleton mt-3 h-12 w-[420px] max-w-[70%] rounded-[var(--studio-radius-sm)]" />
        <div className="studio-skeleton mt-4 h-3.5 w-72 rounded-[var(--studio-radius-xs)]" />
        <div className="studio-skeleton mt-2 h-3.5 w-[520px] max-w-[80%] rounded-[var(--studio-radius-xs)]" />
        <div className="mt-5 flex gap-2.5">
          <div className="studio-skeleton h-9 w-44 rounded-full" />
          <div className="studio-skeleton h-9 w-32 rounded-full" />
          <div className="studio-skeleton h-9 w-9 rounded-full" />
        </div>
      </div>
    </div>
  );
}
