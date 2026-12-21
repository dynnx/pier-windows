import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import {
  ArrowLeftRight,
  ChevronRight,
  GalleryHorizontalEnd,
  Lock,
  MonitorPlay,
  Popcorn,
  Settings,
  SlidersHorizontal,
} from "lucide-react";
import { AccountMenu, type AccountActions } from "@/chrome/account-menu/account-menu";
import {
  ProfileAvatar,
  SubtitleText,
  useAccountIdentity,
} from "@/chrome/account-menu/account-menu-parts";
import { StatusDot } from "@/chrome/sidebar/status-control";
import { TogetherButton } from "@/chrome/topbar";
import { NotificationCenter } from "@/components/notification-center/notification-center";
import { useAuth } from "@/lib/auth";
import { useCloudState } from "@/lib/cloud/use-github-account";
import { currentStatus, subscribeStatus } from "@/lib/social/presence";
import { currentAuthor, subscribeAuthor } from "@/lib/theme-auth";
import { enterBigPicture } from "@/lib/big-picture";
import { useT } from "@/lib/i18n";
import { useActiveKid, useProfiles } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";
import { SFX } from "@/lib/sfx";
import { useTogether } from "@/lib/together/provider";
import type { View } from "@/lib/view";
import { shouldOfferBigPicture } from "@/views/big-picture/bp-logic";
import { RailCustomize, type RailButtonId } from "./rail-customize";
import { FlyoutRow, FlyoutSeparator, RailFlyout } from "./rail-flyout";
import type { RailGroupId } from "./rail-groups";
import { RailLabel, RailTip, railItemClass, useRailOpen } from "./rail-open";
import { openSwipe } from "@/lib/swipe/swipe-store";

/** The list that is open beside the rail, the button it belongs to, and how it was opened. */
export type OpenFlyout = { id: RailGroupId | "account"; anchor: HTMLElement; keyboard: boolean };

/**
 * The bell, and under it the profile picture with the menu for everything that is not a page. A
 * Watch Together room shows its own button above them for as long as it lasts.
 */
export function RailFoot({
  canOpen,
  hasAssistant,
  locked,
  live,
  settingsEntry,
  flyout,
  onToggle,
  onClose,
  go,
}: {
  canOpen: boolean;
  hasAssistant: boolean;
  locked: boolean;
  live: boolean;
  settingsEntry?: { item: { view: View; label: string }; gated: boolean };
  flyout: OpenFlyout | null;
  onToggle: (e: React.MouseEvent<HTMLElement>) => void;
  onClose: () => void;
  go: (view: View, gated?: boolean) => void;
}) {
  const t = useT();
  const open = useRailOpen();
  const { settings } = useSettings();
  const shown = (id: RailButtonId) => !settings.studioRailHidden.includes(id);
  const { together, inRoom } = useRoomButton(live);

  const profile = useRef<HTMLDivElement>(null);
  const openAccount = useRef<() => void>(() => {});
  const accountActions = useRef<AccountActions | null>(null);
  const [customizing, setCustomizing] = useState(false);
  const profileClass = `studio-rail-item flex shrink-0 items-center rounded-full aria-expanded:bg-[var(--studio-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 ${
    open
      ? "h-[46px] w-full gap-2.5 px-1.5 hover:bg-[var(--studio-hover)]"
      : "h-11 w-11 justify-center"
  }`;

  return (
    <div
      data-rail-foot
      className={`flex shrink-0 flex-col pt-2 ${open ? "items-stretch gap-0.5 px-2.5" : "items-center gap-2.5"}`}
    >
      {together && (
        <RailTip label={t("Watch Together")}>
          {open ? (
            <TogetherButton
              variant="ghost"
              popoverPlacement="above-left"
              rowLabel={inRoom ? undefined : t("Watch Together")}
            />
          ) : (
            <TogetherButton
              variant="ghost"
              popoverPlacement="above-left"
              iconClassName={railItemClass(false)}
            />
          )}
        </RailTip>
      )}
      {/* The bell draws its own tooltip, with the unread and running counts. */}
      <NotificationCenter trigger={shown("notices")} besideRail />
      <div ref={profile} className={open ? "w-full" : undefined}>
        {locked ? (
          <RailTip label={t("chrome.locked")} disabled={!!flyout}>
            <button
              type="button"
              aria-label={t("chrome.locked")}
              aria-haspopup="menu"
              aria-expanded={!!flyout}
              onClick={onToggle}
              className={profileClass}
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-edge-soft bg-elevated text-ink-subtle">
                <Lock size={15} aria-hidden />
              </span>
              <RailLabel>{t("chrome.locked")}</RailLabel>
            </button>
          </RailTip>
        ) : (
          <AccountMenu
            trigger="avatar"
            placement="up"
            align="start"
            triggerClassName={profileClass}
            showName={open}
            menuBefore={{
              expanded: !!flyout,
              onToggle,
              openRef: openAccount,
              actions: accountActions,
            }}
          />
        )}
      </div>
      {flyout && (
        <AccountList
          flyout={flyout}
          locked={locked}
          live={live}
          settingsEntry={settingsEntry}
          openAccount={openAccount}
          actions={accountActions}
          onCustomize={() => setCustomizing(true)}
          onClose={onClose}
          go={go}
        />
      )}
      <RailCustomize
        anchorRef={profile}
        open={customizing}
        onClose={() => setCustomizing(false)}
        canOpen={canOpen}
        hasAssistant={hasAssistant}
      />
    </div>
  );
}

/**
 * The button of a Watch Together room. It owns the room's panel, so it stays on screen for as long
 * as that is open.
 */
export function useRoomButton(live: boolean): { together: boolean; inRoom: boolean } {
  const { snapshot, modalOwner } = useTogether();
  const inRoom = snapshot.state === "joined";
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (modalOwner === "auto") setAsked(true);
    else if (modalOwner === null) setAsked(false);
  }, [modalOwner]);
  return { together: !live && (inRoom || asked || modalOwner === "auto"), inRoom };
}

/** The list under the profile picture: everything that is not a page. */
export function AccountList({
  flyout,
  locked,
  live,
  settingsEntry,
  openAccount,
  actions,
  onCustomize,
  onClose,
  go,
  below,
}: {
  flyout: Pick<OpenFlyout, "anchor" | "keyboard">;
  locked: boolean;
  live: boolean;
  settingsEntry?: { item: { view: View; label: string }; gated: boolean };
  openAccount: RefObject<() => void>;
  /** The profile menu's own dialogs: switching straight to a profile, signing in, the status. */
  actions?: RefObject<AccountActions | null>;
  onCustomize: () => void;
  onClose: () => void;
  go: (view: View, gated?: boolean) => void;
  below?: boolean;
}) {
  const t = useT();
  const { settings } = useSettings();
  const shown = (id: RailButtonId) => !settings.studioRailHidden.includes(id);
  const kid = useActiveKid();
  const { openPicker, activeProfile, profiles } = useProfiles();
  const { user } = useAuth();
  const me = useAccountIdentity(user, activeProfile);
  const synced = useCloudState().user !== null;
  const status = useSyncExternalStore(subscribeStatus, currentStatus, currentStatus);
  // The same rule as the profile row's own dot: a community account, and not a kid profile.
  const author = useSyncExternalStore(subscribeAuthor, currentAuthor, currentAuthor);
  // The other profiles, a click away. Nuvio's profiles switch through their own list.
  const others =
    actions && !me.isNuvio && !locked
      ? profiles.filter((p) => p.id !== activeProfile?.id).slice(0, 5)
      : [];
  const { openModal } = useTogether();
  const bigPicture = shouldOfferBigPicture({
    kidProfileActive: kid !== null,
    buttonEnabled: settings.bigPictureButton,
    suppressedByChrome: false,
  });
  const then = (action: () => void) => () => {
    onClose();
    action();
  };
  const icon = { size: 17, strokeWidth: 1.8 } as const;
  const together = !live && shown("together");
  const swipe = !live && !kid && !locked;
  const firstGroup = !!settingsEntry || !locked;
  const secondGroup = together || swipe || bigPicture;
  return (
    <RailFlyout
      anchor={flyout.anchor}
      focusFirst={flyout.keyboard}
      label={t("Account")}
      onClose={onClose}
      below={below}
    >
      {!locked && (
        <>
          <ProfileHeader
            name={me.name}
            avatar={
              <ProfileAvatar
                profile={activeProfile}
                user={me.avatarUser}
                fallbackAvatar={me.fallbackAvatar}
              />
            }
            status={
              actions && author && !kid ? (
                <StatusDot
                  status={status}
                  onActivate={(e) => {
                    e.stopPropagation();
                    const set = actions.current?.setStatus;
                    onClose();
                    set?.();
                  }}
                />
              ) : null
            }
            signIn={!synced && !kid && actions ? then(() => actions.current?.signIn()) : undefined}
            // A kid profile reaches the account through the parent's PIN, under Switch profile.
            onOpen={kid ? undefined : then(() => openAccount.current())}
          />
          {others.length > 0 && (
            <div className="flex flex-wrap gap-1.5 px-2 pb-1 pt-0.5">
              {others.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="menuitem"
                  title={p.name}
                  aria-label={`${t("profile.switch")}: ${p.name}`}
                  onClick={then(() => actions?.current?.switchTo(p))}
                  className="studio-press grid place-items-center rounded-full opacity-80 transition-[opacity,transform] duration-100 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
                >
                  <ProfileAvatar profile={p} user={null} fallbackAvatar={null} size="sm" />
                </button>
              ))}
            </div>
          )}
          <FlyoutSeparator />
        </>
      )}
      {settingsEntry && (
        <FlyoutRow
          label={t(settingsEntry.item.label)}
          icon={<Settings {...icon} />}
          hint={settingsEntry.gated && <Lock size={12} aria-hidden className="text-ink-subtle" />}
          onSelect={() => go(settingsEntry.item.view, settingsEntry.gated)}
        />
      )}
      {!locked && (
        <FlyoutRow
          label={t("profile.switch")}
          icon={<ArrowLeftRight {...icon} />}
          // A kid profile asks for the parent's PIN, which its own list takes care of.
          onSelect={then(() => (kid ? openAccount.current() : openPicker({ kind: "list" })))}
        />
      )}
      {firstGroup && secondGroup && <FlyoutSeparator />}
      {together && (
        <FlyoutRow
          label={t("Watch Together")}
          icon={<Popcorn {...icon} />}
          // "auto" is taken over by the room's button, which shows up with it.
          onSelect={then(() => openModal("auto"))}
        />
      )}
      {swipe && (
        <FlyoutRow
          label={t("Swipe to choose")}
          icon={<GalleryHorizontalEnd {...icon} />}
          onSelect={then(openSwipe)}
        />
      )}
      {bigPicture && (
        <FlyoutRow
          label={t("Big Picture")}
          icon={<MonitorPlay {...icon} />}
          onSelect={then(() => {
            SFX.open();
            enterBigPicture();
          })}
        />
      )}
      {(firstGroup || secondGroup) && <FlyoutSeparator />}
      <FlyoutRow
        label={t("Customize menu")}
        icon={<SlidersHorizontal {...icon} />}
        onSelect={then(onCustomize)}
      />
    </RailFlyout>
  );
}

/**
 * The top of the profile menu: whose profile is on, its status and how it syncs. A click opens the
 * account; while nothing syncs, the second line is a way to sign in.
 */
function ProfileHeader({
  name,
  avatar,
  status,
  signIn,
  onOpen,
}: {
  name: string;
  avatar: React.ReactNode;
  status: React.ReactNode;
  signIn?: () => void;
  onOpen?: () => void;
}) {
  const t = useT();
  return (
    <div className="studio-menu-row group relative flex w-full shrink-0 items-center gap-2.5 rounded-[9px] px-2 py-1.5 transition-colors duration-100 has-[>button:first-child:hover]:bg-[var(--studio-hover)] has-[>button:first-child:focus-visible]:bg-[var(--studio-hover)]">
      {onOpen && (
        <button
          type="button"
          role="menuitem"
          aria-label={`${name}, ${t("Account")}`}
          onClick={onOpen}
          className="absolute inset-0 rounded-[9px] focus-visible:outline-none"
        />
      )}
      <span className="pointer-events-none relative shrink-0 [&>[role=button]]:pointer-events-auto [&>[role=button]]:ring-[var(--studio-sheet)]">
        {avatar}
        {status}
      </span>
      <span className="pointer-events-none relative flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[14px] font-semibold leading-tight text-ink">{name}</span>
        {signIn ? (
          <button
            type="button"
            onClick={signIn}
            className="pointer-events-auto self-start truncate rounded-sm text-[12px] leading-tight text-ink-muted underline underline-offset-2 transition-colors hover:text-ink focus-visible:text-ink focus-visible:outline-none"
          >
            {t("Sign in with GitHub")}
          </button>
        ) : (
          <span className="truncate text-[12px] leading-tight text-ink-muted">
            <SubtitleText />
          </span>
        )}
      </span>
      {onOpen && (
        <ChevronRight
          size={15}
          strokeWidth={1.8}
          aria-hidden
          className="studio-menu-icon pointer-events-none relative shrink-0 rtl:-scale-x-100"
        />
      )}
    </div>
  );
}
