import { useEffect, useState } from "react";
import { isCardAnimeId } from "@/lib/card-anime";
import type { Meta } from "@/lib/cinemeta";
import { useContextMenu } from "@/lib/context-menu";
import { useT } from "@/lib/i18n";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { useView } from "@/lib/view";
import { observe, usePageVisible } from "@/lib/visibility";
import { useTitleLogo, useWideArt } from "../mixed/title-art";
import { MIX_FOCUS, MIX_RADIUS, TitleFace } from "../mixed/wide-card";

const TURN_MS = 10_000;

/** A banner inside the page: one title at a time, as wide as its tile. */
export function TileBanner({
  metas,
  slim,
  loading,
}: {
  metas: Meta[];
  slim: boolean;
  loading: boolean;
}) {
  const t = useT();
  const reduce = useReducedMotion();
  const pageVisible = usePageVisible();
  const { view, meta: openDetail, player, picker } = useView();
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [inViewport, setInViewport] = useState(true);
  const [held, setHeld] = useState(false);
  const [at, setAt] = useState(0);
  const count = metas.length;
  const index = count > 0 ? at % count : 0;
  useEffect(() => (root ? observe(root, setInViewport) : undefined), [root]);
  const turning =
    count > 1 &&
    !reduce &&
    !held &&
    pageVisible &&
    inViewport &&
    view === "home" &&
    !openDetail &&
    !player &&
    !picker;
  useEffect(() => {
    if (!turning) return;
    const id = window.setTimeout(() => setAt(index + 1), TURN_MS);
    return () => window.clearTimeout(id);
  }, [turning, index]);

  const height = slim ? "h-[clamp(150px,20vh,210px)]" : "h-[clamp(220px,34vh,360px)]";
  if (count === 0) {
    return loading ? (
      <div aria-hidden className={`harbor-skel w-full bg-elevated/30 ${height} ${MIX_RADIUS}`} />
    ) : null;
  }
  return (
    <section
      ref={setRoot}
      aria-roledescription="carousel"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className={`relative w-full ${height}`}
    >
      <BannerTitle key={metas[index].id} meta={metas[index]} />
      {count > 1 && (
        <div className="pointer-events-none absolute bottom-2 end-3 flex">
          {metas.map((meta, i) => (
            <button
              key={meta.id}
              type="button"
              aria-label={t("Slide {n}", { n: i + 1 })}
              aria-current={i === index}
              onClick={() => setAt(i)}
              className="pointer-events-auto grid h-6 w-4 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${i === index ? "bg-white" : "bg-white/40"}`}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function BannerTitle({ meta }: { meta: Meta }) {
  const { openMeta } = useView();
  const { open } = useContextMenu();
  const art = useWideArt(meta, 1280);
  const logo = useTitleLogo(meta);
  return (
    <button
      type="button"
      data-no-card-ring
      aria-label={meta.name}
      onClick={() => openMeta(meta, isCardAnimeId(meta.id) ? { exact: true } : undefined)}
      onContextMenu={(e) => open(e, { kind: "meta", meta })}
      className={`mix-card tile-banner-in absolute inset-0 block overflow-hidden bg-elevated text-start ${MIX_RADIUS} ${MIX_FOCUS}`}
    >
      {art.src && (
        <img
          key={art.src}
          src={art.src}
          alt=""
          decoding="async"
          draggable={false}
          onError={art.onError}
          className={`absolute inset-0 h-full w-full object-cover ${art.portrait ? "object-[50%_25%]" : "object-[50%_30%]"}`}
        />
      )}
      <TitleFace name={meta.name} logo={logo} />
    </button>
  );
}
