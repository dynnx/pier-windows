import {
  createContext,
  useContext,
  useLayoutEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Tooltip } from "@/components/studio/tooltip";
import { harborServer } from "@/lib/server/info";
import { useSettings } from "@/lib/settings";
import { studioTopStyle, type StudioTopStyle } from "@/lib/theme";

/** True inside the floating panel, where every button is a row with its name. Aero has a dock. */
const RailOpenContext = createContext(false);
/** True while the panel is folded down to its icon rail, which shows counts as pills. */
const IconRailContext = createContext(false);

export function RailOpenProvider({
  value,
  iconRail = false,
  children,
}: {
  value: boolean;
  iconRail?: boolean;
  children: ReactNode;
}) {
  return (
    <RailOpenContext.Provider value={value}>
      <IconRailContext.Provider value={iconRail}>{children}</IconRailContext.Provider>
    </RailOpenContext.Provider>
  );
}

export function useRailOpen(): boolean {
  return useContext(RailOpenContext);
}

export function useIconRail(): boolean {
  return useContext(IconRailContext);
}

/** Aero turns the rail into a dock along the bottom, which has no wide form. */
export function studioRailCanOpen(preset: string): boolean {
  return preset !== "studio-aero";
}

/** The bar Studio draws at the top, or null while its menu is at the left. */
export function useStudioTop(): StudioTopStyle | null {
  const { settings } = useSettings();
  return studioTopStyle(settings.theme, "studio");
}

export type StudioMenuStyle = "classic" | "floating";

/** The classic menu until somebody picks the floating panel, on every system (2026-12-19). */
export function studioMenuStyle(saved: StudioMenuStyle | null | undefined): StudioMenuStyle {
  return saved === "floating" ? "floating" : "classic";
}

const PHONE = "(max-width: 640px)";
const watchers = new Set<() => void>();
let shownOnPhone = false;

function watchPhone(changed: () => void) {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", changed);
  watchers.add(changed);
  return () => {
    query.removeEventListener("change", changed);
    watchers.delete(changed);
  };
}

/**
 * Whether the panel is hidden, and how to change that. Harbor Server can be open on a phone, where
 * the panel would cover half the page. There it starts hidden, opens over the page, and is never
 * saved, because the setting is shared with the owner's other screens.
 */
export function useMenuHidden(): {
  hidden: boolean;
  phone: boolean;
  setHidden: (hidden: boolean) => void;
} {
  const { settings, update } = useSettings();
  const phone = useSyncExternalStore(
    watchPhone,
    () => harborServer() !== null && window.matchMedia(PHONE).matches,
  );
  const shown = useSyncExternalStore(watchPhone, () => shownOnPhone);
  return {
    hidden: phone ? !shown : settings.studioMenuHidden,
    phone,
    setHidden: (hidden) => {
      if (!phone) return update({ studioMenuHidden: hidden });
      shownOnPhone = !hidden;
      for (const changed of watchers) changed();
    },
  };
}

/** Pages and drawers that start beside the menu read its state from the root element. */
export function usePanelAttribute(
  state: "shown" | "hidden" | null,
  style: StudioMenuStyle,
): void {
  useLayoutEffect(() => {
    if (!state) return;
    const root = document.documentElement;
    root.dataset.studioPanel = state;
    root.dataset.studioMenu = style;
    return () => {
      delete root.dataset.studioPanel;
      delete root.dataset.studioMenu;
    };
  }, [state, style]);
}

/**
 * The shape every rail control shares: an icon button, or a full row with its name while the rail
 * is open. studio.css sets the sizes (a short window gets shorter rows, and so does arranging the
 * menu, which shows every page at once).
 */
export function railItemClass(open: boolean): string {
  return `studio-rail-item relative h-[var(--studio-rail-row)] shrink-0 rounded-[12px] text-ink-muted hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 ${
    open
      ? "flex w-full min-w-0 items-center gap-3 px-2.5"
      : "grid w-[var(--studio-rail-item-w)] place-items-center"
  }`;
}

/** Where a count sits: on the icon's corner, or at the end of an open row. */
export function railBadgePlace(open: boolean): string {
  return open ? "inset-y-0 end-2.5 my-auto" : "-end-0.5 -top-0.5";
}

/** A control's name. Renders nothing while the rail shows icons only. */
export function RailLabel({ children }: { children: ReactNode }) {
  if (!useRailOpen()) return null;
  return (
    <span className="studio-anim-fade-in min-w-0 flex-1 truncate text-start text-[15px] font-medium">
      {children}
    </span>
  );
}

/** A rail control's tooltip. An open row already shows its name, so the tooltip stays away. */
export function RailTip({
  label,
  shortcut,
  disabled,
  children,
}: {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const open = useRailOpen();
  const { settings } = useSettings();
  const top = useStudioTop();
  return (
    <Tooltip
      side={top ? "bottom" : studioRailCanOpen(settings.theme.preset) ? "right" : "top"}
      label={label}
      shortcut={shortcut}
      disabled={disabled || open}
      className={open ? "flex w-full min-w-0" : undefined}
    >
      {children}
    </Tooltip>
  );
}
