import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Ellipsis, Lock, Search } from "lucide-react";
import { AccountMenu, type AccountActions } from "@/chrome/account-menu/account-menu";
import { useSidebarNavigation } from "@/chrome/context-page-navigation";
import { NavHiddenTray } from "@/chrome/nav-edit";
import { useNavEditMode } from "@/chrome/nav-edit-mode";
import { NAV_ITEMS, type NavItemId } from "@/chrome/nav-items";
import { TogetherButton } from "@/chrome/topbar";
import { NotificationCenter } from "@/components/notification-center/notification-center";
import { ParentalPinModal } from "@/components/parental-pin-modal";
import { surfaceClass } from "@/components/studio/overlay";
import { useContextMenu } from "@/lib/context-menu";
import { useT } from "@/lib/i18n";
import { useParental } from "@/lib/parental";
import { useProfiles } from "@/lib/profiles";
import { useSearchActions, useSearchOpen } from "@/lib/search-context";
import { useSettings } from "@/lib/settings";
import type { StudioTopStyle } from "@/lib/theme";
import { useTogether } from "@/lib/together/provider";
import { useView, type View } from "@/lib/view";
import {
  closeAllTitleTabs,
  openTitleTab,
  useTitleTabs,
} from "@/views/detail/studio/title-panel-store";
import { useStudioRailActions } from "./rail-actions";
import { RailCustomize } from "./rail-customize";
import { FlyoutRow, RailFlyout } from "./rail-flyout";
import { AccountList, useRoomButton } from "./rail-foot";
import { RAIL_ICON_WEIGHT, railIcon } from "./rail-icons";
import { RailOpenProvider, RailTip, railItemClass } from "./rail-open";
import { EveryPage, RailNavItem, RowCount, type NavEntry } from "./studio-rail";
import { fitCount, splitTopBar } from "./top-nav-model";

type ListId = "rooms" | "more" | "account";
type OpenList = { id: ListId; anchor: HTMLElement; keyboard: boolean };

/** One button of the bar, whatever it looks like in the chosen style. */
type Item = {
  key: string;
  name: string;
  icon?: ReactNode;
  current: boolean;
  /** The list this button opens instead of a page. */
  list?: ListId;
  page?: { id: NavItemId; view: View };
  onSelect: (e: MouseEvent<HTMLElement>) => void;
};

/** The bar has no room for "My Library". A page the owner renamed keeps their name. */
const SHORT_NAMES: Record<string, string> = { "nav.shows": "TV", "nav.library": "Library" };
const BUILT_IN = NAV_ITEMS.map((item) => item.id);
const ICON = { size: 20, strokeWidth: RAIL_ICON_WEIGHT, "aria-hidden": true } as const;
/** One icon with the room around it. studio-top.css draws it. */
const CELL = 46;
/** A longer profile name ends in dots. Names of pages always show in full. */
const NAME_MAX = 150;
/** What studio-top.css takes off a name's padding under `data-tight`. */
const TIGHTER = 8;
/** Names this much shorter than the longest open as wide as that, so a pill that closes never
    leaves the pointer over the button before it. */
const NAME_SPREAD = 30;

/**
 * Studio's menu while it sits at the top: the main rooms on the bar, everything else under More.
 * The five looks share their buttons, lists and behaviour; studio-top.css draws them.
 */
export function StudioTopNav({ look }: { look: StudioTopStyle }) {
  const t = useT();
  const { view, setView, setNavStack } = useView();
  const { entries } = useSidebarNavigation();
  const { locked, unlock } = useParental();
  const { settings } = useSettings();
  const searching = useSearchOpen();
  const { setOpen: setSearchOpen } = useSearchActions();
  const { openModal } = useTogether();
  const { tabs } = useTitleTabs();
  const extras = useStudioRailActions();
  const editing = useNavEditMode();
  const { open: openContextMenu } = useContextMenu();
  const { activeProfile } = useProfiles();
  const [pendingPinView, setPendingPinView] = useState<View | null>(null);
  const [customizing, setCustomizing] = useState(false);
  const [list, setList] = useState<OpenList | null>(null);
  const nav = useRef<HTMLElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  const profile = useRef<HTMLDivElement>(null);
  const openAccount = useRef<() => void>(() => {});
  const accountActions = useRef<AccountActions | null>(null);

  const closeList = () => setList(null);
  const toggleList = (id: ListId) => (e: MouseEvent<HTMLElement>) => {
    const anchor = e.currentTarget;
    // A click that came from the keyboard has no click count.
    const keyboard = e.detail === 0;
    setList((now) => (now?.id === id ? null : { id, anchor, keyboard }));
  };
  useEffect(() => setList(null), [view, look, editing]);

  const go = (target: View, gated?: boolean) => {
    closeList();
    if (gated) setPendingPinView(target);
    else setView(target);
  };
  const nameOf = ({ item }: NavEntry) => t(SHORT_NAMES[item.label] ?? item.label);

  const { rooms, more } = splitTopBar(entries, BUILT_IN);
  const moreName = t("common.more");
  const names = [...rooms.map(nameOf), moreName, t("common.search")];
  const room = useRoom(ruler, look, names, `${activeProfile?.name} ${locked}`);
  const shown = look === "one" || look === "slide" ? rooms : rooms.slice(0, room.count);
  const tucked = [...rooms.slice(shown.length), ...more];
  const live = view === "live";

  const openSearch = () => {
    closeList();
    setSearchOpen(true);
  };
  const search: Item = {
    key: "search",
    name: t("common.search"),
    icon: <Search {...ICON} />,
    current: searching,
    onSelect: openSearch,
  };
  const pages: Item[] = shown.map((entry) => ({
    key: entry.item.id,
    name: nameOf(entry),
    icon: railIcon(entry.item.id, false, ICON.size),
    current: !searching && view === entry.item.view,
    page: { id: entry.item.id, view: entry.item.view },
    onSelect: () => go(entry.item.view, entry.gated),
  }));
  const moreItem: Item = {
    key: "more",
    name: moreName,
    icon: <Ellipsis {...ICON} />,
    current: !searching && tucked.some((entry) => entry.item.view === view),
    list: "more",
    onSelect: toggleList("more"),
  };
  const button = (item: Item, look?: "icon" | "plain") => (
    <TopButton
      key={item.key}
      item={item}
      look={look}
      width={room.names[names.indexOf(item.name)]}
      open={!!item.list && list?.id === item.list}
    />
  );

  /** The avatar, or only the account panel it stands for where the style has no picture. */
  const account = (avatar: boolean) => (
    <div ref={profile} data-top-profile={avatar ? "" : undefined} className="relative shrink-0">
      {locked ? (
        avatar && (
          <TopButton
            item={{
              key: "profile",
              name: t("chrome.locked"),
              icon: <Lock size={16} aria-hidden />,
              current: false,
              list: "account",
              onSelect: toggleList("account"),
            }}
            open={list?.id === "account"}
          />
        )
      ) : (
        <AccountMenu
          trigger="avatar"
          placement="down"
          align={look === "one" ? "start" : "end"}
          triggerClassName={avatar ? "studio-top-item" : "hidden"}
          showName
          menuBefore={{
            expanded: list?.id === "account",
            onToggle: toggleList("account"),
            openRef: openAccount,
            actions: accountActions,
          }}
        />
      )}
    </div>
  );

  const moreRows = () => {
    const actions = extras.filter(
      (a) => !(a.id === "assistant" && settings.studioRailHidden.includes("assistant")),
    );
    const then = (action: () => void) => () => {
      closeList();
      action();
    };
    return (
      <>
        {tucked.map((entry) => (
          <RailNavItem
            key={entry.item.id}
            id={entry.item.id}
            view={entry.item.view}
            label={nameOf(entry)}
            active={view === entry.item.view}
            gated={entry.gated}
            look="row"
            onSelect={() => go(entry.item.view, entry.gated)}
          />
        ))}
        {actions.map((action) => (
          <FlyoutRow
            key={action.id}
            label={t(action.label)}
            active={action.active}
            hint={<RowCount count={action.badge ?? 0} />}
            onSelect={then(action.onSelect)}
          />
        ))}
        {!live && !settings.studioRailHidden.includes("together") && (
          <FlyoutRow label={t("Watch Together")} onSelect={then(() => openModal("auto"))} />
        )}
        {tabs.length > 0 && (
          <div role="group" aria-label={t("Open titles")} className="contents">
            <span aria-hidden className="mx-3.5 my-1.5 h-px shrink-0 bg-edge" />
            {tabs.map((tab) => (
              <FlyoutRow
                key={tab.id}
                label={tab.meta.name}
                onSelect={then(() => openTitleTab(tab.id, setNavStack))}
              />
            ))}
            <FlyoutRow
              label={t("Close all titles")}
              onSelect={then(() => closeAllTitleTabs(setNavStack))}
            />
          </div>
        )}
      </>
    );
  };
  /** Every place by name, for the style that shows only one: the list opens in the same spot. */
  const roomRows = () => {
    const swap = (id: ListId) => () => setList((now) => now && { ...now, id });
    return (
      <>
        <FlyoutRow label={search.name} active={search.current} onSelect={openSearch} />
        {shown.map((entry) => (
          <RailNavItem
            key={entry.item.id}
            id={entry.item.id}
            view={entry.item.view}
            label={nameOf(entry)}
            active={view === entry.item.view}
            gated={entry.gated}
            look="row"
            onSelect={() => go(entry.item.view, entry.gated)}
          />
        ))}
        <FlyoutRow label={moreName} active={moreItem.current} onSelect={swap("more")} />
        <FlyoutRow label={t("profile.fallback")} onSelect={swap("account")} />
      </>
    );
  };

  const here = entries.find((entry) => entry.item.view === view) ?? rooms[0];
  const body = () => {
    switch (look) {
      case "icons":
        return (
          <>
            {button(search)}
            {pages.map((item) => button(item))}
            {button(moreItem)}
            {account(true)}
          </>
        );
      case "apple":
        return (
          <>
            {button(search, "icon")}
            {pages.map((item) => button(item, "plain"))}
            {button(moreItem, "plain")}
            {account(true)}
          </>
        );
      case "words":
        return [...pages, moreItem].map((item) => button(item, "plain"));
      case "one":
        return (
          <>
            <button
              type="button"
              className="studio-top-one"
              data-list="start"
              data-current=""
              aria-haspopup="menu"
              aria-expanded={!!list}
              onClick={(e) => (list ? closeList() : toggleList("rooms")(e))}
            >
              <span className="truncate">
                {searching ? search.name : here ? nameOf(here) : moreName}
              </span>
              <ChevronDown size={17} strokeWidth={2.2} aria-hidden />
            </button>
            {account(false)}
          </>
        );
      case "slide":
        return (
          <>
            <Slide
              width={room.free}
              held={!!list}
              items={[
                search,
                ...pages,
                moreItem,
                {
                  key: "profile",
                  name: t("profile.fallback"),
                  current: false,
                  list: "account",
                  onSelect: toggleList("account"),
                },
              ]}
              button={(item) => button(item, "plain")}
            />
            <div className="absolute bottom-0 left-1/2 w-64 -translate-x-1/2">{account(false)}</div>
          </>
        );
    }
  };

  return (
    <>
      {/* Search covers the page right up to the bar, so nothing may show through behind it. */}
      {searching && <div aria-hidden className="absolute inset-0 -z-10 bg-canvas" />}
      <nav
        ref={nav}
        data-studio-topnav={look}
        data-open={list ? "" : undefined}
        data-tight={room.tight ? "" : undefined}
        aria-label={t("Main menu")}
        onKeyDown={moveAlong}
        onContextMenu={(e) => {
          if (!(e.target as HTMLElement).closest("button")) openContextMenu(e, { kind: "nav" });
        }}
      >
        {body()}
      </nav>
      {look === "words" && (
        <div data-studio-topnav="end" onKeyDown={moveAlong}>
          {button(search, "icon")}
          {account(true)}
        </div>
      )}
      {/* Every name once, to know what fits and how wide a name opens. */}
      <div ref={ruler} aria-hidden data-studio-topnav-ruler data-look={look}>
        {names.map((name, i) => (
          <span key={i} className="studio-top-item" data-plain={look === "icons" ? undefined : ""}>
            <span className="studio-top-name">{name}</span>
          </span>
        ))}
      </div>
      {list?.id === "account" ? (
        <AccountList
          flyout={list}
          below
          locked={locked}
          live={live}
          settingsEntry={entries.find((entry) => entry.item.id === "settings")}
          openAccount={openAccount}
          actions={accountActions}
          onCustomize={() => setCustomizing(true)}
          onClose={closeList}
          go={go}
        />
      ) : (
        list && (
          <RailFlyout
            key={list.id}
            below
            anchor={list.anchor}
            focusFirst={list.keyboard}
            label={list.id === "more" ? moreName : t("Main menu")}
            onClose={closeList}
          >
            {list.id === "more" ? moreRows() : roomRows()}
          </RailFlyout>
        )
      )}
      <RailCustomize
        anchorRef={look === "one" || look === "slide" ? nav : profile}
        open={customizing}
        onClose={() => setCustomizing(false)}
        canOpen={false}
        hasAssistant={extras.some((a) => a.id === "assistant")}
      />
      {editing && <Arrange entries={entries} view={view} go={go} />}
      {pendingPinView && (
        <ParentalPinModal
          mode={{
            kind: "unlock",
            onUnlock: () => {
              setPendingPinView(null);
              setView(pendingPinView);
            },
            onCancel: () => setPendingPinView(null),
          }}
          verify={unlock}
        />
      )}
    </>
  );
}

function TopButton({
  item,
  look,
  width,
  open,
}: {
  item: Item;
  /** Only its icon, or only its name. Otherwise the name opens beside the icon. */
  look?: "icon" | "plain";
  width?: number;
  open: boolean;
}) {
  const { open: openContextMenu } = useContextMenu();
  const { page } = item;
  const button = (
    <button
      type="button"
      className="studio-top-item"
      data-plain={look === "plain" ? "" : undefined}
      data-harbor-nav={page?.view}
      data-harbor-search={item.key === "search" ? "" : undefined}
      data-current={item.current ? "" : undefined}
      aria-current={item.current ? (page ? "page" : "true") : undefined}
      aria-label={item.name}
      aria-haspopup={item.list ? "menu" : undefined}
      aria-expanded={item.list ? open : undefined}
      style={width ? ({ "--w": `${width}px` } as CSSProperties) : undefined}
      onClick={item.onSelect}
      onContextMenu={
        page &&
        ((e) =>
          openContextMenu(e, {
            kind: "nav",
            itemId: page.id,
            view: page.view,
            label: item.name,
            onOpen: () => item.onSelect(e),
          }))
      }
    >
      {look !== "plain" && <span className="studio-top-icon">{item.icon}</span>}
      {look !== "icon" && <span className="studio-top-name">{item.name}</span>}
    </button>
  );
  return look === "icon" ? <RailTip label={item.name}>{button}</RailTip> : button;
}

/** The room in the middle in large letters, its neighbours beside it, the rest on hover. */
function Slide({
  items,
  width,
  held,
  button,
}: {
  items: Item[];
  width: number;
  /** A list is open under it, so everything stays where it is. */
  held: boolean;
  button: (item: Item) => ReactNode;
}) {
  const home = Math.max(
    items.findIndex((item) => item.current),
    0,
  );
  const [moved, setMoved] = useState<number | null>(null);
  const middle = Math.min(moved ?? home, items.length - 1);
  const track = useRef<HTMLDivElement>(null);
  const turned = useRef(0);
  const [place, setPlace] = useState<{ x: number; before: boolean; after: boolean } | null>(null);
  const names = items.map((item) => item.name).join("\n");
  const under = useRef(false);
  const last = useRef(middle);
  // A name that was just clicked stays under the pointer. The row settles once the pointer leaves.
  useEffect(() => setMoved(under.current ? last.current : null), [home]);
  useEffect(() => {
    last.current = middle;
  }, [middle]);
  useEffect(() => {
    if (!held && !under.current) setMoved(null);
  }, [held]);
  useLayoutEffect(() => {
    const row = track.current;
    const cell = row?.children[middle] as HTMLElement | undefined;
    if (!row || !cell) return;
    const x = width / 2 - (cell.offsetLeft + cell.offsetWidth / 2);
    const left = x < -1;
    const right = x + row.offsetWidth > width + 1;
    const rtl = document.documentElement.dir === "rtl";
    setPlace({ x, before: rtl ? right : left, after: rtl ? left : right });
  }, [middle, home, width, names]);
  const step = (by: number) =>
    setMoved(Math.max(0, Math.min(items.length - 1, (moved ?? home) + by)));
  const arrow = (by: -1 | 1) => (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden
      data-tv-skip=""
      className="studio-top-step"
      data-side={by < 0 ? "start" : "end"}
      onClick={() => step(by * 2)}
    >
      {by < 0 ? (
        <ChevronLeft size={16} className="dir-icon" />
      ) : (
        <ChevronRight size={16} className="dir-icon" />
      )}
    </button>
  );
  return (
    <div
      className="studio-top-slide"
      data-held={held || moved !== null ? "" : undefined}
      style={{ width }}
      onPointerEnter={() => {
        under.current = true;
      }}
      onPointerLeave={() => {
        under.current = false;
        if (!held) setMoved(null);
      }}
      onBlur={(e) => {
        if (!held && !under.current && !e.currentTarget.contains(e.relatedTarget)) setMoved(null);
      }}
      onFocus={(e) => {
        // Only from the keyboard: a click must find its word where the pointer is.
        if (!(e.target as HTMLElement).matches(":focus-visible")) return;
        const cells = Array.from(track.current?.children ?? []);
        const at = cells.findIndex((cell) => cell.contains(e.target));
        if (at >= 0) setMoved(at);
      }}
      onWheel={(e) => {
        if (held) return;
        turned.current += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (Math.abs(turned.current) < 40) return;
        step(turned.current > 0 ? 1 : -1);
        turned.current = 0;
      }}
    >
      <div className="studio-top-window">
        <div
          ref={track}
          className="studio-top-track"
          data-ready={place ? "" : undefined}
          style={{ transform: `translateX(${place?.x ?? 0}px)` }}
        >
          {items.map((item, i) => {
            const away = Math.abs(i - middle);
            return (
              <span
                key={item.key}
                className="studio-top-stop"
                data-near={away <= 1 ? "" : undefined}
                style={{ "--far": Math.max(0.38, 0.95 - away * 0.15) } as CSSProperties}
              >
                {button(item)}
              </span>
            );
          })}
        </div>
      </div>
      {place?.before && arrow(-1)}
      {place?.after && arrow(1)}
    </div>
  );
}

/** Every page in one list under the bar, while the owner moves or hides them. */
function Arrange({
  entries,
  view,
  go,
}: {
  entries: NavEntry[];
  view: View;
  go: (view: View, gated?: boolean) => void;
}) {
  return (
    <RailOpenProvider value>
      <div
        data-rail-editing
        data-studio-topnav-arrange
        data-tv-focus-scope
        className={`studio-anim-pop pointer-events-auto flex flex-col gap-0.5 overflow-y-auto p-2.5 ${surfaceClass}`}
      >
        <EveryPage
          entries={entries}
          page={({ item, gated }) => (
            <RailNavItem
              key={item.id}
              id={item.id}
              view={item.view}
              label={item.label}
              active={view === item.view}
              gated={gated}
              look="arrange"
              onSelect={() => go(item.view, gated)}
            />
          )}
        />
        <div className="pt-2">
          <NavHiddenTray orientation="vertical" compact />
        </div>
      </div>
    </RailOpenProvider>
  );
}

/** What the menu at the left keeps at its foot: the room's button and the bell. */
export function StudioTopTools() {
  const t = useT();
  const { view } = useView();
  const { settings } = useSettings();
  const { together } = useRoomButton(view === "live");
  return (
    <>
      {together && (
        <RailTip label={t("Watch Together")}>
          <TogetherButton
            variant="ghost"
            popoverPlacement="below-right"
            iconClassName={railItemClass(false)}
          />
        </RailTip>
      )}
      <NotificationCenter trigger={!settings.studioRailHidden.includes("notices")} besideRail />
    </>
  );
}

/** Left and Right walk along the bar and stop at its ends. */
function moveAlong(e: KeyboardEvent<HTMLElement>) {
  if (e.defaultPrevented || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
  const bar = e.currentTarget.closest("[data-studio-topbar]");
  const items = [
    ...(bar?.querySelectorAll<HTMLElement>("[data-studio-topnav] button:not([tabindex='-1'])") ??
      []),
  ].filter((item) => item.getClientRects().length > 0);
  const at = items.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  const forward = (e.key === "ArrowRight") === (document.documentElement.dir !== "rtl");
  e.preventDefault();
  items[at + (forward ? 1 : -1)]?.focus();
}

type Room = {
  /** Rooms that fit beside everything that is always there. */
  count: number;
  /** How wide each name opens. */
  names: number[];
  /** The names stand closer together, so that more of them fit. */
  tight: boolean;
  /** The width a centred bar can take. */
  free: number;
};

/** Measures the names and what the window buttons, arrows and tools leave for them. */
function useRoom(
  ruler: RefObject<HTMLDivElement | null>,
  look: StudioTopStyle,
  names: string[],
  profileKey: string,
): Room {
  const [room, setRoom] = useState<Room>({
    count: names.length,
    names: [],
    tight: false,
    free: 0,
  });
  const key = names.join("\n");
  useLayoutEffect(() => {
    const row = ruler.current;
    const header = row?.closest<HTMLElement>("[data-studio-topbar]");
    if (!row || !header) return;
    const widthOf = (selector: string) =>
      header.querySelector<HTMLElement>(selector)?.offsetWidth ?? 0;
    const measure = () => {
      const cells = Array.from(row.children) as HTMLElement[];
      const texts = cells.map(
        (cell) =>
          // Rounded up: a pixel too few would cut the name off.
          Math.ceil(cell.firstElementChild!.getBoundingClientRect().width) + 1,
      );
      const name = header.querySelector("[data-top-profile] button > span:nth-child(2)");
      const own = Math.min(name ? name.scrollWidth + 1 : 0, NAME_MAX);
      const longest = Math.max(own, ...texts);
      const open = (text: number) => Math.max(text, longest - NAME_SPREAD);
      header
        .querySelector<HTMLElement>("[data-top-profile]")
        ?.style.setProperty("--w", `${open(own)}px`);

      const start = widthOf("[data-topbar-start]");
      const end = widthOf("[data-topbar-end]");
      const free = header.offsetWidth - 2 * Math.max(start, end) - 16;
      const rooms = cells.slice(0, -2).map((cell) => cell.offsetWidth);
      const more = cells[cells.length - 2].offsetWidth;
      let count = rooms.length;
      let tight = false;
      if (look === "icons") {
        // A finger has no hover, so no name ever opens there.
        const label = window.matchMedia("(hover: hover)").matches ? longest + 8 : 0;
        count = fitCount(
          rooms.map(() => CELL),
          free - 3 * CELL - label,
        );
      } else if (look === "apple" || look === "words") {
        const taken = start + end + widthOf('[data-studio-topnav="end"]') + 24;
        const left =
          look === "apple" ? free - 2 * CELL - more - 8 : header.offsetWidth - taken - more;
        count = fitCount(rooms, left);
        // First closer together, and only then the last rooms go under More.
        tight = count < rooms.length;
        if (tight)
          count = fitCount(
            rooms.map((width) => width - TIGHTER),
            left,
          );
      }
      const widths = look === "icons" ? texts.map(open) : texts;
      const next = { count, names: widths, tight, free: Math.max(free, 160) };
      setRoom((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    };
    measure();
    const sizes = new ResizeObserver(measure);
    // The names too: the app's font can arrive after the first look.
    for (const el of [
      ...row.children,
      header,
      ...header.querySelectorAll("[data-topbar-start], [data-topbar-end]"),
    ])
      sizes.observe(el);
    return () => sizes.disconnect();
  }, [ruler, look, key, profileKey]);
  return room;
}
