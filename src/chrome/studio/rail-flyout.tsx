import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { pushBackHandler } from "@/lib/back-intercept";

/** Space between the rail and the list, and between the list and the window's edge. */
const GAP = 8;
/** How long the list takes to fade back into its button when it is dismissed. */
const CLOSE_MS = 110;

/** One line of a flyout: its icon and its name. */
export const flyoutRowClass =
  "studio-menu-row relative flex h-[34px] w-full shrink-0 items-center gap-2.5 rounded-[9px] px-2.5 text-start text-[14px] text-ink transition-colors duration-100 hover:bg-[var(--studio-hover)] focus-visible:bg-[var(--studio-hover)] focus-visible:outline-none aria-[current=page]:bg-[var(--studio-on)]";

export function FlyoutRow({
  label,
  hint,
  icon,
  active = false,
  onSelect,
}: {
  label: string;
  hint?: ReactNode;
  icon?: ReactNode;
  active?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      aria-current={active ? "page" : undefined}
      className={flyoutRowClass}
    >
      {icon && (
        <span aria-hidden className="studio-menu-icon grid shrink-0 place-items-center">
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {hint}
    </button>
  );
}

/** A thin line between the groups of a flyout. */
export function FlyoutSeparator() {
  return (
    <div role="separator" aria-hidden className="studio-menu-line mx-2 my-[5px] h-px shrink-0" />
  );
}

/**
 * The list that opens beside a rail button (above it when Aero turns the rail into a dock, and above
 * the profile row of the open panel, as wide as the row). Closes on Escape, Back, a click outside
 * it, and when the window changes size.
 */
export function RailFlyout({
  anchor,
  label,
  focusFirst,
  onClose,
  below = false,
  children,
}: {
  anchor: HTMLElement;
  label: string;
  /** Opened from the keyboard: the first line takes the focus. */
  focusFirst: boolean;
  onClose: () => void;
  /** Opens under a button of the bar at the top instead. */
  below?: boolean;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{
    left: number;
    top: number;
    width?: number;
    /** Where the opening animation grows from: the side of the button. */
    origin: string;
  } | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);
  /** Dismissed (a click outside, Escape, Back): the list shrinks away before it goes. */
  const dismiss = useRef(() => {});
  dismiss.current = () => {
    if (closeTimer.current !== undefined) return;
    setClosing(true);
    closeTimer.current = window.setTimeout(() => close.current(), CLOSE_MS);
  };
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  useLayoutEffect(() => {
    const el = panel.current;
    if (!el) return;
    const button = anchor.getBoundingClientRect();
    const rail = (anchor.closest("[data-studio-rail]") ?? anchor).getBoundingClientRect();
    // offset sizes: the layout size, so the opening animation's scale cannot shrink them.
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    const within = (value: number, size: number, room: number) =>
      Math.max(GAP, Math.min(value, room - size - GAP));
    const dock = rail.width > rail.height;
    const rtl = document.documentElement.dir === "rtl";
    if (below) {
      const middle = button.left + (button.width - width) / 2;
      // A button that holds only a name starts the list where the name starts.
      const start = rtl ? button.right - width : button.left;
      setPlace({
        left: within(anchor.dataset.list === "start" ? start : middle, width, window.innerWidth),
        top: Math.max(button.bottom, button.top + 38) + GAP,
        origin: "top center",
      });
      return;
    }
    // The open panel's profile row: the list sits on top of it, as wide as the row.
    if (!dock && rail.width > 120 && anchor.closest("[data-rail-foot]")) {
      const wide = Math.max(width, button.width);
      setPlace({
        left: within(rtl ? button.right - wide : button.left, wide, window.innerWidth),
        top: within(button.top - GAP - height, height, window.innerHeight),
        width: wide,
        origin: "bottom center",
      });
      return;
    }
    const beside = rtl ? rail.left - GAP - width : rail.right + GAP;
    const top = within(
      dock ? rail.top - GAP - height : button.top - GAP,
      height,
      window.innerHeight,
    );
    const side = rtl ? "right" : "left";
    setPlace({
      left: within(dock ? button.left : beside, width, window.innerWidth),
      top,
      origin: dock
        ? "bottom center"
        : `${side} ${Math.round(button.top + button.height / 2 - top)}px`,
    });
  }, [anchor, below]);

  useEffect(() => {
    if (place && focusFirst) panel.current?.querySelector("button")?.focus();
  }, [place, focusFirst]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && !panel.current?.contains(target) && !anchor.contains(target)) dismiss.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Only the list closes, not the page under it.
        e.preventDefault();
        e.stopPropagation();
        dismiss.current();
        anchor.focus();
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const rows = [...(panel.current?.querySelectorAll("button") ?? [])];
      if (rows.length === 0) return;
      e.preventDefault();
      e.stopPropagation();
      const at = rows.indexOf(document.activeElement as HTMLButtonElement);
      const step = e.key === "ArrowDown" ? 1 : -1;
      rows[
        at < 0 ? (step > 0 ? 0 : rows.length - 1) : (at + step + rows.length) % rows.length
      ].focus();
    };
    const onResize = () => close.current();
    const forgetBack = pushBackHandler(() => {
      dismiss.current();
      return true;
    });
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    return () => {
      forgetBack();
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
    };
  }, [anchor]);

  return createPortal(
    <div
      ref={panel}
      role="menu"
      aria-label={label}
      data-rail-flyout
      data-below={below || undefined}
      data-closing={closing || undefined}
      className="studio-menu studio-sheet fixed z-[290] flex max-h-[calc(100vh-16px)] min-w-[220px] max-w-[300px] flex-col gap-px overflow-y-auto p-1.5"
      style={{
        left: place?.left ?? 0,
        top: place?.top ?? 0,
        width: place?.width,
        transformOrigin: place?.origin,
        visibility: place ? undefined : "hidden",
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
