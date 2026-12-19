import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Ellipsis } from "lucide-react";
import { MenuItem, MenuLabel, MenuSeparator, Popover } from "@/components/studio";
import type { Meta } from "@/lib/cinemeta";
import type { HomeRowCustomization } from "@/lib/home-customization";
import {
  canRenameTile,
  leadBanner,
  tileLooks,
  type HomeTile,
  type HomeTileLook,
  type HomeTileSize,
} from "@/lib/home-tiles";
import { useT } from "@/lib/i18n";
import { sizeImageUrl } from "@/lib/img-size";
import type { HomeRow } from "../home-types";
import { useWideArt } from "../mixed/title-art";
import { TILE_SPAN } from "./home-tiles";
import { describeTile, useTilePages } from "./tile-names";
import type { TileEdits } from "./use-tile-edits";
import "./tiles.css";

const SIZES: { id: HomeTileSize; label: string; mark: string }[] = [
  { id: "full", label: "Full width", mark: "1" },
  { id: "half", label: "Half width", mark: "½" },
  { id: "third", label: "A third of the width", mark: "⅓" },
];
const LOOK_NAMES: Record<HomeTileLook, string> = {
  auto: "Usual look",
  slim: "Slim",
  posters: "Posters",
  wide: "Wide pictures",
  top10: "Top 10",
};
const POSTERS = 12;
const DRAG_START = 6;
/** How near the top or bottom edge a dragged tile makes the page scroll, and how fast at most. */
const SCROLL_EDGE = 110;
const SCROLL_STEP = 16;

/** Home while its tiles are edited: every tile small, in its place and at its width. */
export function TileBoard({
  tiles,
  rows,
  customization,
  bannerMetas,
  watching,
  wideLooks,
  edits,
}: {
  tiles: HomeTile[];
  rows: ReadonlyMap<string, HomeRow>;
  customization: HomeRowCustomization;
  bannerMetas: (source: string) => Meta[];
  /** What Continue Watching holds. */
  watching: readonly { poster?: string }[];
  /** Whether rows can be drawn as wide pictures here. */
  wideLooks: boolean;
  edits: TileEdits;
}) {
  const t = useT();
  const pages = useTilePages();
  const drag = useTileDrag(tiles, edits.move);
  const lead = leadBanner(drag.tiles);
  return (
    <section aria-label={t("Your Home")} className="flex flex-col gap-5">
      <header>
        <h2 className="text-[22px] font-semibold leading-7 text-ink">{t("Your Home")}</h2>
        {tiles.length > 0 && (
          <p className="mt-1 text-[13.5px] leading-5 text-ink-muted">
            {t("Drag a tile to move it. Change puts something else in its place.")}
          </p>
        )}
      </header>
      {tiles.length === 0 && (
        <p className="py-10 text-[15px] text-ink-muted">
          {t("Nothing here yet. Add your first tile.")}
        </p>
      )}
      <ul className="grid grid-cols-12 gap-3">
        {drag.tiles.map((tile, index) => {
          const row = tile.source ? rows.get(tile.source) : undefined;
          const metas = tile.kind === "banner" ? bannerMetas(tile.source ?? "") : [];
          const posters =
            tile.kind === "row" ? row?.metas : tile.kind === "continue" ? watching : [];
          return (
            <BoardTile
              key={tile.id}
              tile={tile}
              index={index}
              count={tiles.length}
              words={describeTile(tile, rows, pages, customization, t)}
              tall={tile === lead}
              cover={metas[0]}
              posters={(posters ?? [])
                .flatMap((m) => (m.poster ? [m.poster] : []))
                .slice(0, POSTERS)}
              wideLooks={wideLooks}
              fresh={edits.fresh === tile.id}
              dragged={drag.dragged === tile.id}
              grab={(e) => drag.grab(e, tile.id)}
              edits={edits}
            />
          );
        })}
      </ul>
    </section>
  );
}

function scrollerOf(from: Element): Element | null {
  for (let el = from.parentElement; el; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY))
      return el;
  }
  return document.scrollingElement;
}

/** Scrolls the page while the pointer is near its top or bottom edge. */
function followPointer(scroller: Element | null, onScroll: () => void) {
  let y = window.innerHeight / 2;
  const step = () => {
    frame = requestAnimationFrame(step);
    const below = y - (window.innerHeight - SCROLL_EDGE);
    const near = Math.max(below, SCROLL_EDGE - y);
    if (near <= 0 || !scroller) return;
    const before = scroller.scrollTop;
    const by = Math.ceil(Math.min(1, near / SCROLL_EDGE) * SCROLL_STEP);
    scroller.scrollBy({ top: below > 0 ? by : -by, behavior: "instant" });
    if (scroller.scrollTop !== before) onScroll();
  };
  let frame = requestAnimationFrame(step);
  return {
    to: (next: number) => {
      y = next;
    },
    stop: () => cancelAnimationFrame(frame),
  };
}

/** Dragging shows the new order right away and saves it once, when the tile is let go. */
function useTileDrag(saved: HomeTile[], onMove: (id: string, to: number) => void) {
  const [live, setLive] = useState<HomeTile[] | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  useEffect(() => setLive(null), [saved]);

  const grab = (e: PointerEvent<HTMLElement>, id: string) => {
    if (e.button !== 0 || (e.target as Element).closest("button, input, [role=menu]")) return;
    e.preventDefault();
    const from = { x: e.clientX, y: e.clientY };
    let order: HomeTile[] | null = null;
    // After a swap the pointer can still be over the same wider tile, which must not swap back.
    let passed: string | null = null;
    let at = from;
    let follow: ReturnType<typeof followPointer> | null = null;
    const scroller = scrollerOf(e.currentTarget);
    const place = () => {
      if (!order) return;
      const over = document.elementFromPoint(at.x, at.y)?.closest<HTMLElement>("[data-board-tile]")
        ?.dataset.boardTile;
      if (!over || over === id) {
        passed = null;
        return;
      }
      if (over === passed) return;
      passed = over;
      const to = order.findIndex((tile) => tile.id === over);
      const now = order.findIndex((tile) => tile.id === id);
      if (to < 0 || now < 0) return;
      const next = [...order];
      next.splice(to, 0, ...next.splice(now, 1));
      order = next;
      setLive(next);
    };
    const move = (ev: globalThis.PointerEvent) => {
      at = { x: ev.clientX, y: ev.clientY };
      if (!order) {
        if (Math.hypot(at.x - from.x, at.y - from.y) < DRAG_START) return;
        order = saved;
        setDragged(id);
        follow = followPointer(scroller, place);
      }
      follow?.to(at.y);
      place();
    };
    const end = (keep: boolean) => {
      stop.current?.();
      setDragged(null);
      const to = order?.findIndex((tile) => tile.id === id) ?? -1;
      if (keep && to >= 0 && saved[to]?.id !== id) onMove(id, to);
      else setLive(null);
    };
    const up = () => end(true);
    const cancel = () => end(false);
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape" || !order) return;
      ev.preventDefault();
      ev.stopPropagation();
      cancel();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key, true);
    stop.current = () => {
      follow?.stop();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key, true);
      stop.current = null;
    };
  };
  return { tiles: live ?? saved, dragged, grab };
}

function BoardTile({
  tile,
  index,
  count,
  words,
  tall,
  cover,
  posters,
  wideLooks,
  fresh,
  dragged,
  grab,
  edits,
}: {
  tile: HomeTile;
  index: number;
  count: number;
  words: { name: string; kind: string; missing: boolean };
  tall: boolean;
  cover?: Meta;
  posters: string[];
  wideLooks: boolean;
  fresh: boolean;
  dragged: boolean;
  grab: (e: PointerEvent<HTMLElement>) => void;
  edits: TileEdits;
}) {
  const t = useT();
  const [menu, setMenu] = useState(false);
  const [naming, setNaming] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (fresh) root.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [fresh]);
  const looks = tileLooks(tile.kind).filter((look) => wideLooks || look !== "wide");
  const empty =
    !words.missing && posters.length === 0 && (tile.kind === "row" || tile.kind === "continue");
  const run = (action: () => void) => () => {
    setMenu(false);
    action();
  };
  return (
    <li
      ref={root}
      data-board-tile={tile.id}
      onPointerDown={grab}
      className={`relative flex min-w-0 touch-pan-y select-none flex-col justify-between gap-3 overflow-hidden rounded-[10px] border bg-surface p-3.5 transition-colors ${
        TILE_SPAN[tile.size]
      } ${tall ? "min-h-[190px]" : "min-h-[124px]"} ${
        dragged ? "cursor-grabbing border-ink" : "cursor-grab border-edge hover:border-ink-subtle"
      } ${fresh ? "home-tile-fresh" : ""}`}
    >
      {cover && <Cover meta={cover} />}
      <div className="relative flex min-w-0 items-start gap-2">
        <div className="min-w-0 flex-1">
          {naming ? (
            <NameField
              value={tile.name ?? ""}
              placeholder={words.name}
              onDone={(name) => {
                setNaming(false);
                if (name !== null && name !== (tile.name ?? "")) edits.patch(tile.id, { name });
              }}
            />
          ) : (
            <p
              className={`truncate text-[15px] font-medium leading-6 ${words.missing ? "text-ink-muted" : "text-ink"}`}
            >
              {words.name}
            </p>
          )}
          <p className="truncate text-[12.5px] leading-5 text-ink-muted">{words.kind}</p>
        </div>
        <button
          type="button"
          onClick={() => edits.openPicker(tile)}
          className="h-8 shrink-0 rounded-md bg-raised px-3 text-[12.5px] font-medium text-ink transition-colors hover:bg-edge focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/70"
        >
          {t("Change")}
        </button>
        <button
          ref={more}
          type="button"
          aria-label={t("More options")}
          aria-haspopup="menu"
          aria-expanded={menu}
          onClick={() => setMenu((open) => !open)}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-raised text-ink transition-colors hover:bg-edge focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/70"
        >
          <Ellipsis size={16} aria-hidden />
        </button>
        <Popover anchorRef={more} open={menu} onClose={() => setMenu(false)} width={210}>
          {index > 0 && (
            <MenuItem label={t("Move up")} onSelect={run(() => edits.move(tile.id, index - 1))} />
          )}
          {index < count - 1 && (
            <MenuItem label={t("Move down")} onSelect={run(() => edits.move(tile.id, index + 1))} />
          )}
          {canRenameTile(tile.kind) && (
            <MenuItem label={t("Rename")} onSelect={run(() => setNaming(true))} />
          )}
          {looks.length > 0 && (
            <>
              <MenuSeparator />
              <MenuLabel>{t("Look")}</MenuLabel>
              {looks.map((look) => (
                <MenuItem
                  key={look}
                  label={t(LOOK_NAMES[look])}
                  checked={(tile.look ?? "auto") === look}
                  onSelect={run(() => edits.patch(tile.id, { look }))}
                />
              ))}
            </>
          )}
          <MenuSeparator />
          <MenuItem label={t("Remove")} danger onSelect={run(() => edits.remove(tile.id))} />
        </Popover>
      </div>
      <div className="relative flex min-w-0 items-end gap-3">
        {empty && (
          <p className="min-w-0 flex-1 truncate text-[12.5px] leading-5 text-ink-subtle">
            {t("Nothing here yet")}
          </p>
        )}
        <div
          aria-hidden
          className={empty ? "hidden" : "flex h-12 min-w-0 flex-1 gap-1.5 overflow-hidden"}
        >
          {posters.map((url, i) => (
            <img
              key={`${url}-${i}`}
              src={sizeImageUrl(url, 92)}
              alt=""
              loading="lazy"
              decoding="async"
              draggable={false}
              className="h-12 w-8 shrink-0 rounded-[4px] bg-elevated object-cover"
            />
          ))}
        </div>
        <div
          role="group"
          aria-label={t("Width")}
          className="hidden shrink-0 rounded-md bg-raised p-0.5 min-[900px]:flex"
        >
          {SIZES.map((size) => (
            <button
              key={size.id}
              type="button"
              aria-label={t(size.label)}
              title={t(size.label)}
              aria-pressed={tile.size === size.id}
              onClick={() => edits.patch(tile.id, { size: size.id })}
              className={`grid h-7 w-8 place-items-center rounded text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/70 ${
                tile.size === size.id ? "bg-ink text-canvas" : "text-ink-muted hover:text-ink"
              }`}
            >
              {size.mark}
            </button>
          ))}
        </div>
      </div>
    </li>
  );
}

function Cover({ meta }: { meta: Meta }) {
  const art = useWideArt(meta, 780);
  if (!art.src) return null;
  return (
    <img
      key={art.src}
      src={art.src}
      alt=""
      decoding="async"
      draggable={false}
      onError={art.onError}
      className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_25%] opacity-35"
    />
  );
}

/** Enter keeps the name and Escape leaves it as it was. An empty name gives the usual one back. */
function NameField({
  value,
  placeholder,
  onDone,
}: {
  value: string;
  placeholder: string;
  onDone: (name: string | null) => void;
}) {
  const t = useT();
  const [text, setText] = useState(value || placeholder);
  const closed = useRef(false);
  const done = (name: string | null) => {
    if (closed.current) return;
    closed.current = true;
    onDone(name);
  };
  const keep = () => done(text.trim() === placeholder && !value ? null : text.trim());
  return (
    <input
      autoFocus
      value={text}
      aria-label={t("Rename")}
      data-tv-text-field=""
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setText(e.target.value)}
      onBlur={keep}
      onKeyDown={(e) => {
        if (e.key === "Enter") keep();
        if (e.key === "Escape") {
          e.stopPropagation();
          done(null);
        }
      }}
      className="h-7 w-full max-w-[280px] rounded-md bg-raised px-2 text-[15px] font-medium text-ink outline-none ring-1 ring-ink-subtle select-text"
    />
  );
}
