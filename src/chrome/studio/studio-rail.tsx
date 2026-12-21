import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Ellipsis,
  LibraryBig,
  Lock,
  PanelLeft,
  PanelLeftOpen,
  Search,
  type LucideIcon,
} from "lucide-react";
import { HarborMark } from "@/components/icons/harbor-mark";
import { ParentalPinModal } from "@/components/parental-pin-modal";
import { Tooltip } from "@/components/studio/tooltip";
import { NavEditableItem, NavHiddenTray, useNavDrag } from "@/chrome/nav-edit";
import { useNavEditMode } from "@/chrome/nav-edit-mode";
import type { NavItemId } from "@/chrome/nav-items";
import { NAV_SECTIONS } from "@/chrome/navigation-policy";
import { useContextMenu } from "@/lib/context-menu";
import { useContinueWatching, type CwCard } from "@/lib/continue-watching";
import { useHarborLogo } from "@/lib/harbor-logo";
import { effectiveBinding, formatBindingForDisplay, isBindingSet } from "@/lib/hotkeys";
import { useT } from "@/lib/i18n";
import { useParental } from "@/lib/parental";
import { osClass } from "@/lib/platform";
import { useActiveKid } from "@/lib/profiles";
import { useSearchActions, useSearchOpen } from "@/lib/search-context";
import { useSettings } from "@/lib/settings";
import { useView, useViewActions, type View } from "@/lib/view";
import { useSidebarNavigation } from "../context-page-navigation";
import { openJump } from "@/lib/jump/jump-store";
import { RAIL_ICON_WEIGHT, railIcon } from "./rail-icons";
import { useMusicNowPlaying } from "@/lib/music/use-now-playing";
import { useStudioRailActions, type StudioRailAction } from "./rail-actions";
import { FlyoutRow, FlyoutSeparator, RailFlyout, flyoutRowClass } from "./rail-flyout";
import { RailFoot, type OpenFlyout } from "./rail-foot";
import { groupRailEntries, type RailGroupId } from "./rail-groups";
import {
  RailLabel,
  RailOpenProvider,
  RailTip,
  railBadgePlace,
  railItemClass,
  studioMenuStyle,
  studioRailCanOpen,
  useIconRail,
  useMenuHidden,
  useRailOpen,
  usePanelAttribute,
} from "./rail-open";
import { RailTitles } from "./rail-titles";

const RECENT_LIMIT = 2;

export type NavEntry = ReturnType<typeof useSidebarNavigation>["entries"][number];
const GROUP_BUTTONS: Record<RailGroupId, { label: string; icon: LucideIcon }> = {
  library: { label: "chrome.sectionLibrary", icon: LibraryBig },
  more: { label: "common.more", icon: Ellipsis },
};

/** The icon of a row in the panel. */
const ROW_ICON = 20;
/** The icon of a page in a group's list, a little smaller than its group's. */
const FOLD_ICON = 18;
const ICON = {
  size: 22,
  strokeWidth: RAIL_ICON_WEIGHT,
  className: "shrink-0",
  "aria-hidden": true,
} as const;

/**
 * The Studio rail: the main pages, Search, then the groups Library and More, and at
 * the bottom the bell and the profile. A group's pages open as a list beside it; with names on they unfold under it. Everything
 * that is not a page (Settings, Watch Together, Customize) sits behind the profile picture. Only
 * arranging the menu shows every page at once, so each can be dragged or hidden.
 */
export function StudioRail() {
  const { view, setView, chromeHidden } = useView();
  const { entries } = useSidebarNavigation();
  const { locked, unlock } = useParental();
  const { settings } = useSettings();
  const canOpen = studioRailCanOpen(settings.theme.preset);
  const menu = useMenuHidden();
  // Collapsing folds the panel down to its icon rail. On a phone the panel lies over the page
  // instead, so there it still hides and the page keeps its full width.
  const style = studioMenuStyle(settings.studioMenuStyle);
  const iconRail = canOpen && menu.hidden && !menu.phone;
  const open = canOpen && !iconRail;
  const hidden = open && menu.hidden;
  usePanelAttribute(open ? (hidden || menu.phone ? "hidden" : "shown") : null, style);
  const { phone, setHidden } = menu;
  const hideOnPhone = useRef(() => {});
  hideOnPhone.current = () => {
    if (phone) setHidden(true);
  };
  useEffect(() => hideOnPhone.current(), [view]);
  const aside = useRef<HTMLElement>(null);
  const editing = useNavEditMode();
  const extras = useStudioRailActions();
  const t = useT();
  const [pendingPinView, setPendingPinView] = useState<View | null>(null);
  const { open: openContextMenu } = useContextMenu();
  const searching = useSearchOpen();
  const [flyout, setFlyout] = useState<OpenFlyout | null>(null);
  const closeFlyout = () => setFlyout(null);
  const toggleFlyout = (id: OpenFlyout["id"]) => (e: React.MouseEvent<HTMLElement>) => {
    const anchor = e.currentTarget;
    // A click that came from the keyboard has no click count.
    const keyboard = e.detail === 0;
    setFlyout((now) => (now?.id === id ? null : { id, anchor, keyboard }));
  };
  useEffect(() => setFlyout(null), [view, open, editing, chromeHidden]);

  const peek = usePeek(aside, hidden, !!flyout);
  const away = hidden && !peek.out;
  const { pinned, groups, account } = groupRailEntries(entries);
  const assistant = extras.filter(
    (a) =>
      a.slot === "bottom" &&
      !(a.id === "assistant" && settings.studioRailHidden.includes("assistant")),
  );
  const here = groups.find((g) => g.entries.some((entry) => entry.item.view === view))?.id ?? null;
  const go = (target: View, gated?: boolean) => {
    closeFlyout();
    if (gated) setPendingPinView(target);
    else setView(target);
  };
  const openEmptyMenu = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    openContextMenu(e, { kind: "nav" });
  };
  const page = (entry: NavEntry, look: PageLook, lit = view === entry.item.view) => (
    <RailNavItem
      key={entry.item.id}
      id={entry.item.id}
      view={entry.item.view}
      label={entry.item.label}
      active={lit}
      gated={entry.gated}
      look={look}
      onSelect={() => go(entry.item.view, entry.gated)}
    />
  );
  /** `apart`: a line sets the actions (Assistant) off from the pages, as the list beside the rail does. */
  const pagesOf = (id: RailGroupId, look: PageLook, apart = false) => {
    const actions = id === "more" ? assistant : [];
    const pages = groups.find((g) => g.id === id)?.entries ?? [];
    return (
      <>
        {pages.map((entry) => page(entry, look))}
        {apart && pages.length > 0 && actions.length > 0 && <FlyoutSeparator />}
        {actions.map((action) => (
          <FlyoutRow
            key={action.id}
            label={t(action.label)}
            active={action.active}
            hint={<RowCount count={action.badge ?? 0} />}
            icon={action.icon(!!action.active)}
            onSelect={() => {
              closeFlyout();
              action.onSelect();
            }}
          />
        ))}
      </>
    );
  };
  // One button is lit at a time: the list that is open, else the page on screen. In the open panel
  // the profile menu leaves the page lit: its own row is right under it.
  const lit = (id: string, onPage: boolean) =>
    flyout && (!open || flyout.id !== "account")
      ? flyout.id === id
      : searching
        ? id === "search"
        : onPage;

  return (
    <RailOpenProvider value={open} iconRail={iconRail}>
      {open && (
        <>
          {/* The panel floats, so this keeps its place beside the page. */}
          <div aria-hidden className="w-[var(--studio-rail-w)] shrink-0" />
          {phone && !hidden && !chromeHidden && (
            <div
              aria-hidden
              onClick={() => setHidden(true)}
              className="studio-anim-fade-in fixed inset-0 z-[59] bg-black/50"
            />
          )}
          {searching && !hidden && !phone && (
            <div
              aria-hidden
              className="studio-anim-fade-in fixed inset-y-0 start-0 z-[59] w-[var(--studio-rail-w)] bg-canvas"
            />
          )}
          {hidden && !chromeHidden && (
            <>
              <div
                aria-hidden
                data-rail-edge
                onPointerEnter={peek.show}
                onPointerLeave={peek.leave}
                className="fixed bottom-0 start-0 top-16 z-[59] w-3"
              />
              <RailShow />
            </>
          )}
        </>
      )}
      <aside
        ref={aside}
        data-studio-rail
        data-studio-menu-panel={open ? style : undefined}
        data-away={away || undefined}
        inert={away || undefined}
        onPointerEnter={open ? peek.enter : undefined}
        onPointerLeave={open ? peek.leave : undefined}
        data-harbor-sidebar="studio"
        data-icon-rail={iconRail || undefined}
        data-rail-editing={editing || undefined}
        data-tv-focus-scope={editing || undefined}
        aria-hidden={chromeHidden}
        aria-label={t("Main menu")}
        className={`flex flex-col ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
          open
            ? "fixed z-[60] items-stretch transition-[opacity,translate] duration-[420ms]"
            : "relative z-[60] w-[var(--studio-rail-w)] shrink-0 items-center bg-canvas pb-4 transition-[opacity,translate] duration-300"
        } ${chromeHidden ? "pointer-events-none opacity-0" : "opacity-100"}`}
      >
        {open && (
          <div aria-hidden data-panel-glass className="absolute inset-0 -z-10 rounded-[inherit]" />
        )}
        {open ? (
          <>
            <RailHead onContextMenu={openEmptyMenu} />
            <RailBrand
              classic={style === "classic"}
              onSelect={() => go("home", entries.find((entry) => entry.item.id === "home")?.gated)}
            />
            <div className="shrink-0 px-2.5 pb-3">
              <RailSearch lit={lit("search", false)} />
            </div>
          </>
        ) : (
          <>
            <div
              data-tauri-drag-region
              className="flex h-[var(--studio-bar-h)] w-full shrink-0"
              onContextMenu={openEmptyMenu}
            />
            {iconRail ? <RailUnfold /> : <RailMark />}
          </>
        )}

        <ScrollColumn onContextMenu={openEmptyMenu}>
          {editing ? (
            <EveryPage entries={entries} page={(entry) => page(entry, "arrange")} />
          ) : (
            <>
              {/* Folded to icons, Search keeps the place it has in the open panel, above the pages. */}
              {iconRail && <RailSearch lit={lit("search", false)} />}
              {pinned.map((entry) =>
                page(entry, open ? "word" : "icon", lit(entry.item.id, view === entry.item.view)),
              )}
              {!open && !iconRail && <RailSearch lit={lit("search", false)} />}
              {groups.map(({ id, entries: pages }) => {
                const extra = id === "more" ? assistant.length : 0;
                if (pages.length + extra === 0) return null;
                // A list of one page would only be an extra click.
                if (pages.length === 1 && extra === 0)
                  return page(pages[0], open ? "word" : "icon", lit(id, here === id));
                const { label, icon: Icon } = GROUP_BUTTONS[id];
                const name = t(label);
                return (
                  <RailTip key={id} label={name} disabled={flyout?.id === id}>
                    <button
                      type="button"
                      data-rail-group={id}
                      aria-label={name}
                      aria-haspopup="menu"
                      aria-expanded={flyout?.id === id}
                      data-active={lit(id, here === id) ? "" : undefined}
                      // Open or folded, a group's pages come up in the list beside the rail.
                      onClick={toggleFlyout(id)}
                      onContextMenu={open ? openEmptyMenu : undefined}
                      className={railItemClass(open)}
                    >
                      <Icon {...ICON} size={open || iconRail ? ROW_ICON : ICON.size} />
                      <RailLabel>{name}</RailLabel>
                      {open && (
                        <ChevronRight
                          size={15}
                          aria-hidden
                          className="dir-icon shrink-0 text-ink-subtle"
                        />
                      )}
                    </button>
                  </RailTip>
                );
              })}
              {extras
                .filter((a) => a.slot === "utility")
                .map((a) => (
                  <RailExtra key={a.id} action={a} />
                ))}
              {settings.studioRailRecents && <RailRecents />}
            </>
          )}
        </ScrollColumn>

        {editing && (
          <div
            data-rail-tray
            className="max-h-[45%] w-full shrink-0 overflow-y-auto px-2 pt-2 [scrollbar-width:none]"
          >
            <NavHiddenTray orientation="vertical" compact />
          </div>
        )}
        <RailTitles />
        <RailFoot
          canOpen={canOpen}
          hasAssistant={extras.some((a) => a.id === "assistant")}
          locked={locked}
          live={view === "live"}
          settingsEntry={account[0]}
          flyout={flyout?.id === "account" ? flyout : null}
          onToggle={toggleFlyout("account")}
          onClose={closeFlyout}
          go={go}
        />
      </aside>
      {flyout && flyout.id !== "account" && (
        <RailFlyout
          key={flyout.id}
          anchor={flyout.anchor}
          focusFirst={flyout.keyboard}
          label={t(GROUP_BUTTONS[flyout.id].label)}
          onClose={closeFlyout}
        >
          {pagesOf(flyout.id, "row", true)}
        </RailFlyout>
      )}
      {pendingPinView && (
        <ParentalPinModal
          mode={{
            kind: "unlock",
            onUnlock: () => {
              const v = pendingPinView;
              setPendingPinView(null);
              if (v) setView(v);
            },
            onCancel: () => setPendingPinView(null),
          }}
          verify={unlock}
        />
      )}
    </RailOpenProvider>
  );
}

/** The folded rail's top: Pier's mark on its own, which unfolds the panel. */
function RailUnfold() {
  const t = useT();
  const { setHidden } = useMenuHidden();
  return (
    <RailTip label={t("Expand sidebar")} shortcut={TOGGLE_KEYS}>
      <button
        type="button"
        data-rail-brand
        data-harbor-sidebar-toggle
        aria-label={t("Expand sidebar")}
        aria-expanded={false}
        onClick={() => setHidden(false)}
        className="group relative grid h-11 w-11 shrink-0 place-items-center rounded-[10px] text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
      >
        <Mark className="h-7 w-7 transition-opacity group-hover:opacity-0 group-focus-visible:opacity-0" />
        <PanelLeftOpen
          size={20}
          strokeWidth={1.8}
          aria-hidden
          className="dir-icon absolute opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        />
      </button>
    </RailTip>
  );
}

/** Harbor's mark at the start of Aero's dock. */
function RailMark() {
  return (
    <div className="grid h-11 w-11 shrink-0 place-items-center text-ink">
      <Mark className="h-7 w-7" />
    </div>
  );
}

function Mark({ className }: { className: string }) {
  const { mark } = useHarborLogo();
  return mark ? (
    <img src={mark} alt="" draggable={false} className={`shrink-0 object-contain ${className}`} />
  ) : (
    <HarborMark className={`shrink-0 ${className}`} />
  );
}

/** Harbor's mark and name at the top of the panel, in line with the rows' icons and names. */
function RailBrand({ classic, onSelect }: { classic: boolean; onSelect: () => void }) {
  const { wordmark } = useHarborLogo();
  if (classic)
    return (
      <div className="shrink-0 px-3 pb-3">
        <button
          type="button"
          data-rail-brand
          aria-label="Pier"
          onClick={onSelect}
          className="flex h-12 w-full items-center gap-0.5 rounded-[10px] px-1.5 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
        >
          <Mark className="h-10 w-10" />
          {wordmark ? (
            <img src={wordmark} alt="" draggable={false} className="h-8 w-auto object-contain" />
          ) : (
            <span
              aria-hidden
              className="whitespace-nowrap text-[42px] font-medium leading-none tracking-tight"
              style={{
                fontFamily: '"Fraunces", "Iowan Old Style", "Georgia", serif',
                transform: "translateY(2px)",
              }}
            >
              Pier
            </span>
          )}
        </button>
      </div>
    );
  return (
    <div className="shrink-0 px-2.5 pb-2.5">
      <button
        type="button"
        data-rail-brand
        aria-label="Pier"
        onClick={onSelect}
        className="flex h-9 w-full items-center gap-[11px] rounded-[10px] px-[9px] text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
      >
        <Mark className="h-[22px] w-[22px]" />
        {wordmark ? (
          <img src={wordmark} alt="" draggable={false} className="h-5 w-auto object-contain" />
        ) : (
          <span className="text-[17px] font-semibold leading-none tracking-tight">Pier</span>
        )}
      </button>
    </div>
  );
}

const TOGGLE_KEYS = osClass() === "macos" ? "\u2318\\" : "Ctrl \\";

const headButtonClass =
  "grid h-8 shrink-0 place-items-center rounded-[9px] text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60";

/** The panel's top line: room for the Mac window buttons, and the hide button. */
function RailHead({ onContextMenu }: { onContextMenu: (e: React.MouseEvent) => void }) {
  const t = useT();
  const { hidden, setHidden } = useMenuHidden();
  const label = hidden ? t("Expand sidebar") : t("Collapse sidebar");
  return (
    <div
      data-tauri-drag-region
      onContextMenu={onContextMenu}
      className="flex h-10 shrink-0 items-center justify-end pe-2.5 ps-4"
    >
      <Tooltip label={label} shortcut={TOGGLE_KEYS} side="bottom">
        <button
          type="button"
          data-harbor-sidebar-toggle
          aria-label={label}
          aria-expanded={!hidden}
          onClick={() => setHidden(!hidden)}
          className={`${headButtonClass} w-8`}
        >
          <PanelLeft size={18} strokeWidth={1.8} className="dir-icon" aria-hidden />
        </button>
      </Tooltip>
    </div>
  );
}

/** What is left of a hidden panel: a small button in the corner, beside the window buttons. */
function RailShow() {
  const t = useT();
  const { setHidden } = useMenuHidden();
  return (
    <div
      data-rail-show
      className="studio-anim-fade-in fixed start-2.5 top-2.5 z-[59] flex h-10 items-center rounded-[13px] px-1"
    >
      <Tooltip label={t("Expand sidebar")} shortcut={TOGGLE_KEYS} side="bottom">
        <button
          type="button"
          data-harbor-sidebar-toggle
          aria-label={t("Expand sidebar")}
          aria-expanded={false}
          onClick={() => setHidden(false)}
          className={`${headButtonClass} grid-flow-col gap-2 px-[7px]`}
        >
          <Mark className="h-5 w-5 text-ink" />
          <PanelLeft size={18} strokeWidth={1.8} className="dir-icon" aria-hidden />
        </button>
      </Tooltip>
    </div>
  );
}

/**
 * A hidden panel slides out while the pointer rests on the left edge, and back once it leaves. It
 * waits while one of its own menus is open. Also owns the shortcut that hides or shows it.
 */
function usePeek(aside: RefObject<HTMLElement | null>, hidden: boolean, menuOpen: boolean) {
  const menu = useMenuHidden();
  const [out, setOut] = useState(false);
  const over = useRef(false);
  const timer = useRef(0);
  const busy = useRef(menuOpen);
  busy.current = menuOpen;
  const later = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (over.current) return;
      const waits =
        busy.current || aside.current?.querySelector("[aria-haspopup][aria-expanded=true]");
      if (waits) later();
      else setOut(false);
    }, 250);
  };
  useEffect(() => {
    setOut(false);
    return () => window.clearTimeout(timer.current);
  }, [hidden]);
  const toggle = useRef(() => {});
  toggle.current = () => menu.setHidden(!menu.hidden);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        (e.code !== "Backslash" && e.key !== "\\") ||
        !(e.metaKey || e.ctrlKey) ||
        e.altKey ||
        e.shiftKey
      )
        return;
      if (!aside.current || aside.current.getAttribute("aria-hidden") === "true") return;
      e.preventDefault();
      toggle.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aside]);
  return {
    out,
    show: () => {
      over.current = true;
      setOut(true);
    },
    enter: () => {
      over.current = true;
      window.clearTimeout(timer.current);
    },
    leave: () => {
      over.current = false;
      later();
    },
  };
}

/** One soft highlight that glides to the row of the page on screen. */
function GlidingMark() {
  const mark = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  useLayoutEffect(() => {
    const bar = mark.current;
    const el = bar?.parentElement;
    if (!el || !bar) return;
    const place = () => {
      const row = el.querySelector<HTMLElement>("[data-active]");
      if (!row) {
        bar.style.opacity = "0";
        placed.current = false;
        return;
      }
      const box = row.getBoundingClientRect();
      const top = box.top - el.getBoundingClientRect().top + el.scrollTop;
      if (!placed.current) bar.style.transition = "none";
      bar.style.opacity = "1";
      bar.style.height = `${box.height}px`;
      bar.style.transform = `translateY(${top}px)`;
      if (!placed.current) {
        void bar.offsetHeight;
        bar.style.transition = "";
        placed.current = true;
      }
    };
    // Its first report comes before the first paint, once the panel has its own row sizes.
    const sizes = new ResizeObserver(place);
    for (const child of Array.from(el.children)) sizes.observe(child);
    const rows = new MutationObserver(place);
    rows.observe(el, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-active", "data-open"],
    });
    return () => {
      sizes.disconnect();
      rows.disconnect();
    };
  }, []);
  return <div ref={mark} aria-hidden className="studio-rail-mark" />;
}

/** The full menu in its sections, shown while the owner moves or hides pages. */
export function EveryPage({
  entries,
  page,
}: {
  entries: NavEntry[];
  page: (entry: NavEntry) => ReactNode;
}) {
  const sections = NAV_SECTIONS.map((section) =>
    entries.filter((entry) => entry.section === section),
  ).filter((items) => items.length > 0);
  return sections.map((items, index) => (
    <Fragment key={items[0].section}>
      {index > 0 && <RailSeparator />}
      {items.map(page)}
    </Fragment>
  ));
}

/** The middle of the rail. Scrolls when the menu is taller than the window. */
function ScrollColumn({
  children,
  onContextMenu,
}: {
  children: ReactNode;
  onContextMenu: (e: React.MouseEvent) => void;
}) {
  const t = useT();
  const open = useRailOpen();
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ top: false, bottom: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const top = el.scrollTop > 4;
      const bottom = el.scrollHeight - el.scrollTop - el.clientHeight > 4;
      setEdge((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    for (const child of Array.from(el.children)) ro.observe(child);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);

  return (
    <div className="relative flex min-h-0 w-full flex-1 flex-col">
      <div
        ref={ref}
        onContextMenu={onContextMenu}
        data-edge-top={edge.top || undefined}
        data-edge-bottom={edge.bottom || undefined}
        className={`studio-rail-list ${open ? "relative" : ""} flex min-h-0 flex-1 flex-col gap-[var(--studio-rail-gap)] overflow-y-auto pb-1.5 pt-[var(--studio-rail-top)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          open ? "items-stretch px-2.5" : "items-center"
        }`}
      >
        {open && <GlidingMark />}
        {children}
        <div data-tauri-drag-region className="min-h-2 w-full flex-1" />
      </div>
      {edge.top && (
        <>
          {!open && (
            <div className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-canvas to-transparent" />
          )}
          <button
            type="button"
            data-tv-skip=""
            aria-label={t("chrome.backToTop")}
            onClick={() => ref.current?.scrollTo({ top: 0, behavior: "smooth" })}
            className="absolute left-1/2 top-0 flex h-4 w-7 -translate-x-1/2 items-center justify-center text-ink-subtle transition-colors hover:text-ink"
          >
            <ChevronUp size={12} strokeWidth={2} />
          </button>
        </>
      )}
      {edge.bottom && (
        <>
          {!open && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-canvas to-transparent" />
          )}
          <button
            type="button"
            data-tv-skip=""
            aria-label={t("chrome.scrollForMore")}
            onClick={() => ref.current?.scrollBy({ top: 120, behavior: "smooth" })}
            className="absolute bottom-0 left-1/2 flex h-4 w-7 -translate-x-1/2 items-center justify-center text-ink-subtle transition-colors hover:text-ink"
          >
            <ChevronDown size={12} strokeWidth={2} />
          </button>
        </>
      )}
    </div>
  );
}

function RailSeparator() {
  const open = useRailOpen();
  return (
    <span
      aria-hidden
      data-rail-line
      className={`my-1.5 h-px shrink-0 rounded-full bg-edge ${open ? "mx-[11px]" : "w-6"}`}
    />
  );
}

/** A count at the end of a line of text. */
export function RowCount({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="shrink-0 text-[12px] tabular-nums text-ink-subtle">
      {count > 99 ? "99+" : count}
    </span>
  );
}

function RailBadge({ count }: { count: number }) {
  const open = useRailOpen();
  if (count <= 0) return null;
  return (
    <span
      className={`studio-anim-badge pointer-events-none absolute ${railBadgePlace(open)} flex h-4 min-w-4 items-center justify-center rounded-full bg-raised px-1 text-[10px] font-semibold tabular-nums leading-none text-ink ring-2 ring-canvas`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/**
 * How a page is drawn: an icon, the same row with its name, a line in a list, or (while the menu is
 * being arranged) a smaller icon that shows its name when there is room.
 */
type PageLook = "icon" | "word" | "row" | "arrange";

export function RailNavItem({
  id,
  view,
  label,
  active,
  gated,
  look,
  onSelect,
}: {
  id: NavItemId;
  view: View;
  label: string;
  active: boolean;
  gated?: boolean;
  look: PageLook;
  onSelect: () => void;
}) {
  const t = useT();
  // The panel calls Shows what the owner calls it.
  const text = id === "shows" && look === "word" ? t("TV") : t(label);
  const editing = useNavEditMode();
  const drag = useNavDrag(id, "vertical");
  const { open: openContextMenu } = useContextMenu();
  const open = useRailOpen();
  const iconRail = useIconRail();
  const inList = look === "row";
  const button = (
    <button
      type="button"
      onClick={onSelect}
      onContextMenu={(e) =>
        openContextMenu(e, { kind: "nav", itemId: id, view, label: text, onOpen: onSelect })
      }
      data-harbor-nav={view}
      data-active={active ? "" : undefined}
      aria-current={active ? "page" : undefined}
      aria-label={gated ? t("chrome.lockedRequiresPin", { label: text }) : text}
      data-tauri-drag-region={editing ? "false" : undefined}
      onPointerDown={drag.onPointerDown}
      onKeyDown={drag.onKeyDown}
      data-nav-drop-id={id}
      className={
        inList ? flyoutRowClass : `${railItemClass(open)} ${drag.over ? "ring-2 ring-accent" : ""}`
      }
    >
      {/* Every page shows its icon, in the rail and in the lists beside it alike. */}
      <span className={`studio-menu-icon shrink-0 ${gated ? "opacity-70" : ""}`}>
        {railIcon(
          id,
          active,
          look === "icon"
            ? iconRail
              ? ROW_ICON
              : ICON.size
            : look === "word"
              ? ROW_ICON
              : look === "row"
                ? FOLD_ICON
                : undefined,
        )}
      </span>
      {inList ? (
        <>
          <span className="min-w-0 flex-1 truncate">{text}</span>
          {id === "music" && <MusicPlayingMark />}
        </>
      ) : look === "arrange" && open ? (
        <span className="min-w-0 flex-1 truncate text-start text-[14px] font-medium">{text}</span>
      ) : (
        <RailLabel>{text}</RailLabel>
      )}
      {gated &&
        (inList || open ? (
          <Lock size={12} aria-hidden className="shrink-0 text-ink-subtle" />
        ) : (
          <span className="absolute bottom-0.5 end-0.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-canvas text-ink-subtle ring-1 ring-edge">
            <Lock size={8} strokeWidth={2.4} />
          </span>
        ))}
    </button>
  );
  if (inList) return button;
  return (
    <NavEditableItem itemId={id}>
      <RailTip label={gated ? t("chrome.lockedShort", { label: text }) : text} disabled={editing}>
        {button}
      </RailTip>
    </NavEditableItem>
  );
}

/** Three small bars beside Music in a list while a song plays. */
function MusicPlayingMark() {
  const t = useT();
  const { phase } = useMusicNowPlaying();
  if (phase !== "playing") return null;
  return (
    <span role="img" aria-label={t("music.queue.nowPlaying")} className="studio-eq">
      <span />
      <span />
      <span />
    </span>
  );
}

function RailSearch({ lit }: { lit: boolean }) {
  const t = useT();
  const { settings } = useSettings();
  const { setOpen } = useSearchActions();
  const searching = useSearchOpen();
  const open = useRailOpen();
  const iconRail = useIconRail();
  const kid = useActiveKid();
  if (kid) return null;
  const binding = effectiveBinding("globalSearchFocus", settings.hotkeys ?? {});
  const shortcut = isBindingSet(binding) ? formatBindingForDisplay(binding) : undefined;
  const row = (
    <RailTip label={t("common.search")} shortcut={shortcut}>
      <button
        type="button"
        data-harbor-search
        aria-label={t("common.search")}
        aria-pressed={searching}
        data-active={lit ? "" : undefined}
        onClick={() => setOpen(true)}
        className={railItemClass(open)}
      >
        <Search {...ICON} size={open || iconRail ? ROW_ICON : ICON.size} />
        <RailLabel>{t("common.search")}</RailLabel>
      </button>
    </RailTip>
  );
  const jump = effectiveBinding("globalJump", settings.hotkeys ?? {});
  if (!open || !isBindingSet(jump)) return row;
  return (
    <div className="relative">
      {row}
      <button
        type="button"
        aria-label={t("Jump to")}
        onClick={openJump}
        className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded-md px-1.5 py-1 text-[11px] leading-none text-ink-subtle transition-colors hover:text-ink"
      >
        {formatBindingForDisplay(jump).replace("⌘ + ", "⌘")}
      </button>
    </div>
  );
}

function RailExtra({ action }: { action: StudioRailAction }) {
  const t = useT();
  const label = t(action.label);
  const open = useRailOpen();
  return (
    <RailTip label={label}>
      <button
        type="button"
        aria-label={label}
        data-active={action.active ? "" : undefined}
        aria-pressed={action.active || undefined}
        onClick={action.onSelect}
        className={railItemClass(open)}
      >
        <span className="flex w-[18px] shrink-0 justify-center">
          {action.icon(!!action.active)}
        </span>
        <RailLabel>{label}</RailLabel>
        <RailBadge count={action.badge ?? 0} />
      </button>
    </RailTip>
  );
}

/** Small posters of the last titles watched, straight back into their page. */
function RailRecents() {
  const cards = useContinueWatching(undefined, RECENT_LIMIT);
  const recent = cards.filter((c) => c.poster).slice(0, RECENT_LIMIT);
  if (recent.length === 0) return null;
  return (
    <>
      <RailSeparator />
      {recent.map((card) => (
        <RecentTile key={card.id} card={card} />
      ))}
    </>
  );
}

function RecentTile({ card }: { card: CwCard }) {
  const t = useT();
  const { openMeta } = useViewActions();
  const open = useRailOpen();
  const hint =
    card.season != null && card.episode != null
      ? { episodeHint: { season: card.season, episode: card.episode } }
      : undefined;
  return (
    <RailTip label={card.name}>
      <button
        type="button"
        aria-label={t("Continue {title}", { title: card.name })}
        onClick={() =>
          openMeta({ id: card.id, type: card.type, name: card.name, poster: card.poster }, hint)
        }
        className={`studio-rail-item h-12 shrink-0 rounded-[8px] text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 ${
          open
            ? "flex w-full min-w-0 items-center gap-3 ps-[5px] pe-3 hover:bg-[var(--studio-hover)] hover:text-ink"
            : "grid w-10 place-items-center"
        }`}
      >
        <img
          src={card.poster}
          alt=""
          draggable={false}
          loading="lazy"
          className="h-11 w-[30px] shrink-0 rounded-[5px] object-cover opacity-85 ring-1 ring-edge-soft transition-opacity duration-150 hover:opacity-100"
        />
        <RailLabel>{card.name}</RailLabel>
      </button>
    </RailTip>
  );
}
