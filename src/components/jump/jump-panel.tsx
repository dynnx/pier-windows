import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search } from "lucide-react";
import { useT } from "@/lib/i18n";
import {
  isStrongJump,
  mergeJump,
  rankJump,
  sameJumpRows,
  stepJump,
  type JumpRow,
} from "@/lib/jump/jump-rank";
import { SearchProvider, useSearchActions, useSearchData } from "@/lib/search-context";
import { useJumpRows, type JumpItem } from "./use-jump-rows";

/** How long a weak answer from the internet waits for better ones. */
const SETTLE_MS = 1200;
const SEE_ALL = "all";

type PanelProps = {
  closing: boolean;
  onClose: () => void;
  onSearchAll: (query: string) => void;
};

/** Runs on a search of its own, so what is typed here leaves the Search page as it was. */
export function JumpPanel(props: PanelProps) {
  return (
    <SearchProvider>
      <JumpBody {...props} />
    </SearchProvider>
  );
}

function JumpBody({ closing, onClose, onSearchAll }: PanelProps) {
  const t = useT();
  const listId = useId();
  const { query, results, status } = useSearchData();
  const { setQuery } = useSearchActions();
  const asked = query.trim();
  const { local, online } = useJumpRows(query, results);

  const [shown, setShown] = useState<{ query: string; rows: JumpRow[] }>({ query: "", rows: [] });
  const [picked, setPicked] = useState<string | null>(null);
  const [settledFor, setSettledFor] = useState("");
  const pointerInside = useRef(false);
  const moved = useRef<{ x: number; y: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const settled = status === "done" || settledFor === asked;

  useEffect(() => {
    if (!asked) return;
    const timer = window.setTimeout(() => setSettledFor(asked), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [asked]);

  // Before paint, so a keystroke never shows the rows of the one before.
  useLayoutEffect(() => {
    if (!asked) {
      setShown((was) =>
        was.query === "" && sameJumpRows(was.rows, local) ? was : { query: "", rows: local },
      );
      return;
    }
    const ready = online.filter((row) => settled || isStrongJump(asked, row));
    setShown((was) => {
      if (was.query !== asked) {
        pointerInside.current = false;
        return { query: asked, rows: rankJump(asked, [...local, ...ready]) };
      }
      const localIds = new Set(local.map((row) => row.id));
      const lastLocal = was.rows.reduce((last, row, i) => (localIds.has(row.id) ? i : last), -1);
      const on = was.rows.findIndex((row) => row.id === picked);
      // Under a pointer nothing may move at all, or a click would land on another row.
      const pinned = pointerInside.current ? was.rows.length : Math.max(lastLocal, on) + 1;
      const rows = mergeJump(asked, was.rows, [...local, ...ready], pinned);
      return sameJumpRows(was.rows, rows) ? was : { query: asked, rows };
    });
  }, [asked, local, online, settled, picked]);

  const latest = new Map<string, JumpItem>([...local, ...online].map((row) => [row.id, row]));
  const rows = shown.rows.flatMap((row) => latest.get(row.id) ?? []);
  const ids = [...rows.map((row) => row.id), ...(asked ? [SEE_ALL] : [])];
  const at = Math.max(0, picked ? ids.indexOf(picked) : 0);
  const current = ids[at];

  useEffect(() => {
    input.current?.focus();
  }, []);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const choose = (id: string | undefined) => {
    if (!id || closing) return;
    if (id === SEE_ALL) {
      onSearchAll(asked);
      return;
    }
    const row = latest.get(id);
    if (!row) return;
    onClose();
    row.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setPicked(ids[stepJump(ids.length, at, e.key === "ArrowDown" ? 1 : -1)] ?? null);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (!e.repeat) choose(current);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "Tab") {
      // The field is the only stop. The rows are reached with the arrows.
      e.preventDefault();
    } else return;
    e.stopPropagation();
  };

  const optionId = (id: string) => `${listId}-${ids.indexOf(id)}`;
  const option = (id: string) => ({
    id: optionId(id),
    role: "option" as const,
    "aria-selected": id === current,
    onPointerMove: (e: React.PointerEvent) => {
      // A row sliding under a still pointer is not the person choosing it.
      const last = moved.current;
      moved.current = { x: e.clientX, y: e.clientY };
      if (!last || (last.x === e.clientX && last.y === e.clientY)) return;
      pointerInside.current = true;
      if (picked !== id) setPicked(id);
    },
    onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => choose(id),
    className: `flex h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-start ${
      id === current ? "bg-ink/[0.08] text-ink" : "text-ink-muted"
    }`,
  });

  return createPortal(
    <div
      data-jump
      // Arrows, Enter and Escape are handled here, not by the page-wide navigation.
      data-harbor-context-layer
      data-tv-focus-scope="true"
      role="dialog"
      aria-modal="true"
      aria-label={t("Jump to")}
      onKeyDown={onKeyDown}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 z-[230] flex items-start justify-center bg-black/55 px-6 pt-[14vh] ${
        closing ? "pointer-events-none animate-scrim-out" : "animate-scrim-in"
      }`}
    >
      <div className="flex max-h-[68vh] w-full max-w-[620px] flex-col overflow-hidden rounded-2xl bg-surface shadow-[0_24px_70px_-20px_rgba(0,0,0,0.8)] ring-1 ring-edge-soft">
        <div className="flex shrink-0 items-center gap-3 border-b border-edge-soft px-5">
          <span className="flex w-7 shrink-0 justify-center text-ink-subtle">
            <Search size={17} strokeWidth={1.9} aria-hidden />
          </span>
          <input
            ref={input}
            data-tv-text-auto="true"
            data-jump-input
            value={query}
            onChange={(e) => {
              setPicked(null);
              setQuery(e.target.value);
            }}
            placeholder={t("Jump to")}
            aria-label={t("Jump to")}
            role="combobox"
            aria-expanded={ids.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={current ? optionId(current) : undefined}
            autoComplete="off"
            spellCheck={false}
            className="h-14 min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-subtle"
          />
        </div>
        <div
          ref={list}
          id={listId}
          role="listbox"
          aria-label={t("Jump to")}
          onPointerLeave={() => {
            pointerInside.current = false;
            moved.current = null;
          }}
          className="min-h-0 overflow-y-auto p-2"
        >
          {rows.map((row) => (
            <div key={row.id} {...option(row.id)}>
              <JumpPicture row={row} />
              <span className="min-w-0 flex-1 truncate text-[14.5px] text-ink">{row.label}</span>
              <span className="max-w-[45%] shrink-0 truncate text-[12.5px] text-ink-subtle">
                {[row.kind === "action" ? null : t(`jump.${row.kind}`), row.detail]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>
          ))}
          {asked && (
            <div {...option(SEE_ALL)}>
              <span className="flex w-7 shrink-0 justify-center">
                <Search size={16} strokeWidth={1.9} aria-hidden />
              </span>
              <span className="min-w-0 flex-1 truncate text-[14.5px]">
                {t("Search everywhere for “{query}”", { query: asked })}
              </span>
            </div>
          )}
        </div>
        <p role="status" className="sr-only">
          {asked && settled && rows.length === 0 ? t("Nothing found") : ""}
        </p>
      </div>
    </div>,
    document.body,
  );
}

/** Posters stay tall, logos and channel marks stay whole, and pages keep their menu icon. */
function JumpPicture({ row }: { row: JumpItem }) {
  const [broken, setBroken] = useState<string | null>(null);
  const image = row.image && row.image !== broken ? row.image : null;
  const mark = row.kind === "channel" || row.kind === "team" || row.kind === "event";
  return (
    <span className="flex h-9 w-7 shrink-0 items-center justify-center text-ink-muted [&_svg]:max-h-[22px] [&_svg]:max-w-[22px]">
      {image ? (
        <span
          className={
            mark
              ? "h-6 w-7"
              : "relative h-9 w-6 overflow-hidden rounded-[6px] after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-inset after:ring-white/10"
          }
        >
          <img
            src={image}
            alt=""
            draggable={false}
            onError={() => setBroken(image)}
            className={`h-full w-full ${mark ? "object-contain" : "object-cover"}`}
          />
        </span>
      ) : (
        (row.icon ?? (
          <span className={`rounded-[6px] bg-ink/[0.08] ${mark ? "h-6 w-7" : "h-9 w-6"}`} />
        ))
      )}
    </span>
  );
}
