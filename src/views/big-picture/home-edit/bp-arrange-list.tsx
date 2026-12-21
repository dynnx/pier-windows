import { memo, useLayoutEffect, useRef, useState, type FocusEvent } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { setBpFocus } from "../bp-focus-core";
import { useBpT } from "../bp-i18n";
import { BpsIconButton, BpsSettingsRow } from "../studio";

export type BpArrangeItem = { key: string; title: string; value?: string };

type Part = "row" | "up" | "down";
const restoreKey = (list: string, key: string, part: Part) => `arrange:${list}:${key}:${part}`;

/** The restore key of a line, for the ring to come back to. */
export const bpLineKey = (list: string, key: string): string => restoreKey(list, key, "row");

// The height of a settings row without a second line. The lines far from the ring are only this
// much empty space: a long list drawn whole makes every press of a weak stick slower.
const LINE = "clamp(54px, 8vh, 86px)";
const NEAR = 10;

/**
 * A list to put in order with the remote: each line opens what can be done with it, and has an
 * arrow up and an arrow down beside it. `land` puts the ring on a line, such as one just added.
 */
export function BpArrangeList({
  list,
  items,
  land,
  onPress,
  onMove,
}: {
  /** Tells this list's lines from another's. */
  list: string;
  items: readonly BpArrangeItem[];
  /** Give it a new `at` each time the ring has to go there. */
  land?: { key: string; at: number } | null;
  onPress: (key: string) => void;
  onMove: (key: string, delta: -1 | 1) => void;
}) {
  const [center, setCenter] = useState(0);
  const [held, setHeld] = useState<{ key: string; part: Part } | null>(null);
  const landed = useRef(0);
  const wanted = land && land.at !== landed.current ? land.key : null;
  const hold = wanted ? { key: wanted, part: "row" as const } : held;
  const heldAt = hold ? items.findIndex((item) => item.key === hold.key) : -1;
  const middle = heldAt >= 0 ? heldAt : Math.min(center, Math.max(0, items.length - 1));
  const order = items.map((item) => item.key).join("\n");

  // Moving a line can take the pressed arrow out of the page for a moment, which drops the
  // ring. It goes back to that same arrow, now one place up or down.
  useLayoutEffect(() => {
    if (!hold || heldAt < 0) return;
    const key = CSS.escape(restoreKey(list, hold.key, hold.part));
    const el = document.querySelector<HTMLElement>(`[data-bp-restore-key="${key}"]`);
    if (!el) return;
    if (land) landed.current = land.at;
    if (el !== document.activeElement || !el.hasAttribute("data-bp-focus"))
      setBpFocus(el, { silent: true });
    setCenter(heldAt);
    setHeld(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order, land?.at, held]);

  const calls = useRef({ onPress, onMove });
  calls.current = { onPress, onMove };
  const press = useRef((key: string) => calls.current.onPress(key)).current;
  const move = useRef((key: string, delta: -1 | 1) => {
    setHeld({ key, part: delta < 0 ? "up" : "down" });
    calls.current.onMove(key, delta);
  }).current;

  return (
    <div
      className="flex flex-col gap-[2px]"
      onFocusCapture={(event: FocusEvent<HTMLElement>) => {
        const line = (event.target as HTMLElement).closest<HTMLElement>("[data-bp-line]");
        const at = Number(line?.dataset.bpLine ?? -1);
        if (at >= 0 && Math.abs(at - middle) >= NEAR / 2) setCenter(at);
      }}
    >
      {items.map((item, i) =>
        Math.abs(i - middle) > NEAR ? (
          <div key={item.key} style={{ height: LINE }} />
        ) : (
          <Line
            key={item.key}
            list={list}
            id={item.key}
            title={item.title}
            value={item.value}
            index={i}
            first={i === 0}
            last={i === items.length - 1}
            onPress={press}
            onMove={move}
          />
        ),
      )}
    </div>
  );
}

const Line = memo(function Line({
  list,
  id,
  title,
  value,
  index,
  first,
  last,
  onPress,
  onMove,
}: {
  list: string;
  id: string;
  title: string;
  value?: string;
  index: number;
  first: boolean;
  last: boolean;
  onPress: (key: string) => void;
  onMove: (key: string, delta: -1 | 1) => void;
}) {
  const t = useBpT();
  return (
    <div
      data-bp-line={index}
      className="flex items-center gap-[clamp(8px,0.7vw,14px)] pe-[8px]"
      style={{ height: LINE }}
    >
      <div className="min-w-0 flex-1">
        <BpsSettingsRow
          title={title}
          value={value ?? ""}
          restoreKey={restoreKey(list, id, "row")}
          onSelect={() => onPress(id)}
        />
      </div>
      <BpsIconButton
        icon={<ArrowUp aria-hidden size={20} strokeWidth={2} />}
        label={`${t("Move up")}, ${title}`}
        className={first ? "opacity-45" : ""}
        restoreKey={restoreKey(list, id, "up")}
        onSelect={() => !first && onMove(id, -1)}
      />
      <BpsIconButton
        icon={<ArrowDown aria-hidden size={20} strokeWidth={2} />}
        label={`${t("Move down")}, ${title}`}
        className={last ? "opacity-45" : ""}
        restoreKey={restoreKey(list, id, "down")}
        onSelect={() => !last && onMove(id, 1)}
      />
    </div>
  );
});
