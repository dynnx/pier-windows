import type { ReactNode } from "react";
import {
  Blocks,
  BookOpen,
  Download,
  Gamepad2,
  Headphones,
  LogOut,
  Music,
  Puzzle,
  Smartphone,
  Smile,
  TvMinimalPlay,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { NavGlyph } from "@/components/icons/nav-glyph";
import { exitBigPicture, pushBigPicture, type BigPictureRoute } from "@/lib/big-picture";
import { isAndroidTv } from "@/lib/platform";
import { useActiveKid } from "@/lib/profiles";
import { pageOffOnServer } from "@/lib/server/info";
import { SFX } from "@/lib/sfx";
import { useView } from "@/lib/view";
import { useHasBooks } from "../books/bp-books-state";
import { useBpT } from "../bp-i18n";
import { bpTvShell } from "../bp-logic";
import { bpNavIcon, type BpNavKind } from "../bp-studio-nav";
import { bpTabKinds, useBpTabGate } from "../bp-top-bar";
import { BpsPageHeader, bpsFocus, useBpStudio } from "../studio";

const GLYPH = "h-[clamp(34px,5vh,58px)] w-[clamp(34px,5vh,58px)]";

// PARITY-DRIFT: tvAbout and tvOnly keep the Google TV wording and its Downloads room (saved on the TV's own storage) off the Mac, whose More page opens the desktop Downloads page instead.
type Room = {
  route: BigPictureRoute;
  name: string;
  about: string;
  tvAbout?: string;
  tvOnly?: boolean;
  icon: ReactNode;
};

const ROOMS: Room[] = [
  {
    route: { kind: "more-kids" },
    name: "Kids",
    about: "Family picks by age, and worlds to explore",
    icon: <Smile className={GLYPH} strokeWidth={1.8} />,
  },
  {
    route: { kind: "more-calendar" },
    name: "Calendar",
    about: "When the next episodes of your shows come out",
    icon: <NavGlyph name="calendar" className={GLYPH} />,
  },
  {
    route: { kind: "more-together" },
    name: "Watch together",
    about: "Start a room and keep in step with friends",
    icon: <UsersRound className={GLYPH} strokeWidth={1.8} />,
  },
  {
    route: { kind: "more-addons" },
    name: "Add-ons",
    about: "Add, remove and reorder where streams come from",
    icon: <NavGlyph name="addons" className={GLYPH} />,
  },
  {
    route: { kind: "more-extensions" },
    name: "Extensions",
    about: "Find more streams, manga and books with extensions you add",
    icon: <Blocks className={GLYPH} strokeWidth={1.8} />,
  },
  {
    route: { kind: "more-sites" },
    name: "Video sites",
    about: "Browse and watch other sites with Grayjay plugins",
    icon: <TvMinimalPlay className={GLYPH} strokeWidth={1.8} />,
  },
  {
    route: { kind: "more-audiobooks" },
    name: "Audiobooks",
    about: "Books and podcasts from your Audiobookshelf server",
    icon: <Headphones className={GLYPH} strokeWidth={1.8} />,
  },
  {
    route: { kind: "more-books" },
    name: "Books",
    about: "Read from your own server or the book lists you added",
    tvAbout: "Thousands of free books, and your own",
    icon: <BookOpen className={GLYPH} strokeWidth={1.8} />,
  },
  {
    route: { kind: "more-downloads" },
    name: "Downloads",
    about: "Videos and recordings saved on this TV",
    tvOnly: true,
    icon: <Download className={GLYPH} strokeWidth={1.8} />,
  },
  {
    route: { kind: "more-phone" },
    name: "Phone remote",
    about: "Control this TV and type from your phone",
    icon: <Smartphone className={GLYPH} strokeWidth={1.8} />,
  },
  {
    route: { kind: "more-account" },
    name: "Account",
    about: "Sign in with GitHub to keep all your devices alike",
    icon: <UserRound className={GLYPH} strokeWidth={1.8} />,
  },
];

/** An account is the grown-up's, and nothing rates what the others carry. */
const NOT_FOR_KIDS = new Set([
  "more-account",
  "more-extensions",
  "more-sites",
  "more-audiobooks",
  "more-books",
  "more-downloads",
]);

const STUDIO_ICONS: Partial<Record<BigPictureRoute["kind"], LucideIcon>> = {
  "more-kids": Smile,
  "more-together": UsersRound,
  "more-extensions": Puzzle,
  "more-audiobooks": Headphones,
  "more-downloads": Download,
  "more-phone": Smartphone,
  "more-account": UserRound,
};

type StudioRoom = { key: string; name: string; icon: LucideIcon; open: () => void };

/** Pages only the desktop app has. Big Picture has no ten-foot copy of them yet, so their tiles
 *  leave it and open the page itself. */
const DESKTOP_PAGES: Array<{
  id: "games" | "music" | "downloads";
  name: string;
  icon: LucideIcon;
}> = [
  { id: "games", name: "Games", icon: Gamepad2 },
  { id: "music", name: "Music", icon: Music },
  { id: "downloads", name: "Downloads", icon: Download },
];

/**
 * Every page without a row of its own in the menu: the same grid on the television and the
 * desktop. The desktop adds its own pages and the way out.
 */
function BpMoreStudio({
  rooms,
  collections,
  tv,
  navHidden,
}: {
  rooms: Room[];
  collections: boolean;
  tv: boolean;
  navHidden: readonly string[];
}) {
  const t = useBpT();
  const { setView } = useView();
  const tiles: StudioRoom[] = [
    ...(collections
      ? [{ route: { kind: "collections" } as BigPictureRoute, name: "Collections" }]
      : []),
    ...rooms,
    { route: { kind: "settings" } as BigPictureRoute, name: "Settings" },
  ].map(({ route, name }) => ({
    key: route.kind,
    name,
    // The same icon as in the menu for the rooms that are in both.
    icon: STUDIO_ICONS[route.kind] ?? bpNavIcon(route.kind as BpNavKind),
    open: () => pushBigPicture(route),
  }));
  if (!tv) {
    for (const page of DESKTOP_PAGES) {
      if (pageOffOnServer(page.id) || navHidden.includes(page.id)) continue;
      tiles.push({
        key: `page-${page.id}`,
        name: page.name,
        icon: page.icon,
        open: () => {
          exitBigPicture();
          setView(page.id);
        },
      });
    }
  }
  if (!bpTvShell()) {
    tiles.push({ key: "leave", name: "Leave Big Picture", icon: LogOut, open: exitBigPicture });
  }
  return (
    <div
      data-bp-scroll-y
      className="h-full overflow-y-auto px-[var(--bp-gutter)] pb-[var(--bp-hint-h)] pt-[var(--bp-page-top)]"
    >
      <BpsPageHeader title={t("More")} />
      <div
        data-bp-grid
        className={`mt-[clamp(18px,3vh,36px)] grid gap-[clamp(14px,1.4vw,26px)] ${tiles.length > 9 ? "grid-cols-4" : "grid-cols-3"}`}
      >
        {tiles.map(({ key, name, icon: Icon, open }, i) => (
          <button
            key={key}
            {...bpsFocus({ onSelect: open, autofocus: i === 0, restoreKey: key })}
            data-bp-tile="wide"
            className="flex min-h-[clamp(104px,16vh,200px)] flex-col items-start justify-between gap-[clamp(8px,1.4vh,18px)] bg-elevated p-[clamp(14px,2.2vh,28px)] text-start"
          >
            <Icon
              aria-hidden
              strokeWidth={1.75}
              className="h-[clamp(22px,3.5vh,40px)] w-[clamp(22px,3.5vh,40px)] text-ink"
            />
            <span className="max-w-full truncate text-[clamp(16px,2.4vh,28px)] font-semibold leading-[1.3] text-ink">
              {t(name)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function BpMore() {
  const t = useBpT();
  const studio = useBpStudio();
  const kid = useActiveKid() !== null;
  const books = useHasBooks();
  const gate = useBpTabGate();
  const tv = isAndroidTv();
  const rooms = ROOMS.filter(
    (room) =>
      (!kid || !NOT_FOR_KIDS.has(room.route.kind)) &&
      (books || room.route.kind !== "more-books") &&
      (tv || !room.tvOnly),
  ).map((room) => (tv && room.tvAbout ? { ...room, about: room.tvAbout } : room));
  if (studio)
    return (
      <BpMoreStudio
        rooms={rooms}
        collections={bpTabKinds(gate).includes("collections")}
        tv={tv}
        navHidden={gate.navHidden}
      />
    );
  return (
    <div className="flex h-full flex-col justify-center px-[var(--bp-gutter)] pb-[var(--bp-hint-h)] pt-[var(--bp-page-top)]">
      <div
        data-bp-grid
        className={`grid gap-[clamp(14px,1.6vw,30px)] ${rooms.length > 9 ? "grid-cols-4" : "grid-cols-3"}`}
      >
        {rooms.map((room, i) => (
          <button
            key={room.route.kind}
            type="button"
            data-bp-focusable
            data-bp-tile="wide"
            data-bp-autofocus={i === 0 ? "true" : undefined}
            data-bp-restore-key={room.route.kind}
            onClick={() => {
              SFX.click();
              pushBigPicture(room.route);
            }}
            className="group flex min-h-[clamp(120px,21vh,250px)] flex-col justify-between rounded-[var(--bp-r-md)] bg-[var(--bp-panel)] p-[clamp(16px,2.2vh,32px)] text-start text-ink"
          >
            {room.icon}
            <span className="flex flex-col gap-[4px]">
              <span className="text-[clamp(19px,2.9vh,34px)] font-semibold">{t(room.name)}</span>
              <span className="text-[clamp(13px,1.75vh,20px)] leading-[1.35] text-ink-subtle group-data-[bp-focus=true]:text-ink">
                {t(room.about)}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
