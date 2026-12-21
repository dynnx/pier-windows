import { useEffect, type MouseEvent, type RefObject } from "react";
import { DmUnreadBadge } from "@/components/dm/dm-unread-badge";
import { GitHubAccountDialog } from "@/views/account/github-account-dialog";
import { HarborAccountDialog } from "@/views/account/harbor-account-dialog";
import { ParentalPinModal } from "@/components/parental-pin-modal";
import { useT } from "@/lib/i18n";
import { verifyProfilePassword } from "@/lib/profile-password";
import { StatusDot, StatusPicker } from "@/chrome/sidebar/status-control";
import { AccountMenuPanel } from "./account-menu-panel";
import { ProfileAvatar, SubtitleText, useAccountIdentity } from "./account-menu-parts";
import { useAccountMenu } from "./use-account-menu";
import { useDmUnreadBadgeCount } from "@/lib/social/dm-store";
import type { Profile } from "@/lib/profiles";

type TriggerKind = "row" | "pill" | "avatar";

/** What the caller's own shorter menu can ask of this one, which owns the dialogs they need. */
export type AccountActions = {
  /** Switch straight to a profile; a kid profile asks for the parent's PIN first. */
  switchTo: (profile: Profile) => void;
  signIn: () => void;
  /** Opens the status picker, when this profile has a status to set. */
  setStatus: (() => void) | null;
};

export function AccountMenu({
  trigger = "pill",
  placement = "down",
  align = "end",
  collapsed = false,
  showSettings = false,
  onOpenSettings,
  settingsActive = false,
  triggerClassName,
  showName = false,
  menuBefore,
}: {
  trigger?: TriggerKind;
  placement?: "up" | "down";
  align?: "start" | "end" | "stretch";
  collapsed?: boolean;
  showSettings?: boolean;
  onOpenSettings?: () => void;
  settingsActive?: boolean;
  triggerClassName?: string;
  /** The avatar trigger also says whose profile it is. */
  showName?: boolean;
  /**
   * A shorter menu of the caller's own that the avatar opens instead. The caller opens this one
   * through `openRef`; a click on the avatar closes it again.
   */
  menuBefore?: {
    expanded: boolean;
    onToggle: (e: MouseEvent<HTMLElement>) => void;
    openRef: RefObject<() => void>;
    actions?: RefObject<AccountActions | null>;
  };
}) {
  const t = useT();
  const ctrl = useAccountMenu();
  const {
    ref,
    user,
    activeProfile,
    author,
    synced,
    status,
    menuOpen,
    setMenuOpen,
    statusOpen,
    toggleStatus,
    pickStatus,
    pendingSwitch,
    setPendingSwitch,
    selectProfile,
  } = ctrl;

  const openRef = menuBefore?.openRef;
  useEffect(() => {
    if (openRef) openRef.current = () => setMenuOpen(true);
  }, [openRef, setMenuOpen]);

  const { name, avatarUser, fallbackAvatar } = useAccountIdentity(user, activeProfile);
  const kid = !!activeProfile?.kid;
  const dmUnreadCount = useDmUnreadBadgeCount();
  const showStatus = !!author && !kid;
  const actions = menuBefore?.actions;
  useEffect(() => {
    if (!actions) return;
    actions.current = {
      switchTo: ctrl.requestSwitch,
      signIn: ctrl.openHarborAuth,
      setStatus: showStatus ? toggleStatus : null,
    };
  });
  const dmUnread = author ? dmUnreadCount : 0;

  const vpos = placement === "up" ? "bottom-full mb-1.5" : "top-full mt-2";
  const hpos =
    trigger === "row" && !collapsed && align === "stretch"
      ? "start-2 end-2 lg:start-4 lg:end-4"
      : collapsed
        ? "start-0 w-64"
        : align === "end"
          ? "end-0 w-64"
          : align === "start"
            ? "start-0 w-64"
            : "start-0 end-0";
  const positionClass = `${vpos} ${hpos}`;

  const avatar = (size: "md" | "lg") => (
    <span className="relative inline-flex shrink-0">
      <ProfileAvatar
        profile={activeProfile}
        user={avatarUser}
        fallbackAvatar={fallbackAvatar}
        size={size}
      />
      {showStatus && (
        <span className="pointer-events-auto">
          <StatusDot
            status={status}
            onActivate={(e) => {
              e.stopPropagation();
              toggleStatus();
            }}
          />
        </span>
      )}
      {dmUnread > 0 && (
        <DmUnreadBadge
          count={dmUnread}
          compact
          className="pointer-events-none absolute -top-1 start-[calc(100%_-_8px)] z-10 ring-1 ring-canvas"
        />
      )}
    </span>
  );

  return (
    <div ref={ref} className="relative">
      {trigger === "row" ? (
        <div
          className={`relative ${
            triggerClassName ??
            `flex w-full items-center justify-center gap-3.5 rounded-xl py-2.5 text-start transition-colors hover:bg-elevated/60 ${collapsed ? "" : "lg:justify-start lg:px-3"}`
          }`}
        >
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={name}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="absolute inset-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          />
          <span className="pointer-events-none relative shrink-0">{avatar("lg")}</span>
          <div
            data-harbor-sidebar-label
            aria-hidden={collapsed || undefined}
            className={`pointer-events-none relative hidden min-w-0 flex-1 ${collapsed ? "" : "lg:block"}`}
          >
            <div className="truncate text-[14.5px] font-medium tracking-tight text-ink">{name}</div>
            <div className="text-[12px] text-ink-subtle">
              {!synced && !kid && !collapsed ? (
                <button
                  type="button"
                  onClick={ctrl.openHarborAuth}
                  aria-label={t("Sign in with GitHub")}
                  className="group/harbor-signin pointer-events-auto grid max-w-full text-start underline underline-offset-2 transition-colors hover:text-ink focus-visible:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <span
                    aria-hidden
                    className="col-start-1 row-start-1 truncate group-hover/harbor-signin:invisible group-focus-visible/harbor-signin:invisible"
                  >
                    {t("Not synced")}
                  </span>
                  <span
                    aria-hidden
                    className="invisible col-start-1 row-start-1 truncate group-hover/harbor-signin:visible group-focus-visible/harbor-signin:visible"
                  >
                    {t("Sign in with GitHub")}
                  </span>
                </button>
              ) : (
                <SubtitleText />
              )}
            </div>
          </div>
        </div>
      ) : trigger === "avatar" ? (
        <button
          type="button"
          onClick={(e) => {
            if (menuBefore && !menuOpen) menuBefore.onToggle(e);
            else setMenuOpen((o) => !o);
          }}
          aria-haspopup="menu"
          aria-expanded={menuOpen || !!menuBefore?.expanded}
          aria-label={name}
          className={
            triggerClassName ??
            "flex items-center rounded-full transition-transform active:scale-95"
          }
        >
          {avatar("md")}
          {showName && (
            <span className="min-w-0 flex-1 truncate text-start text-[15px] text-ink">{name}</span>
          )}
        </button>
      ) : (
        <button
          onClick={() => setMenuOpen((o) => !o)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          className={
            triggerClassName ??
            "flex h-9 items-center gap-2 rounded-full ps-1 pe-3 text-[12.5px] font-medium text-ink-muted transition-colors hover:bg-elevated hover:text-ink"
          }
        >
          {avatar("md")}
          <span className="hidden max-w-[8rem] truncate sm:inline">{name}</span>
        </button>
      )}

      {statusOpen && showStatus && (
        <StatusPicker
          current={status}
          collapsed={collapsed}
          placement={placement}
          align={align}
          onPick={pickStatus}
        />
      )}

      {menuOpen && (
        <AccountMenuPanel
          ctrl={ctrl}
          positionClass={positionClass}
          showHeader={trigger !== "row"}
          showSettings={showSettings}
          onOpenSettings={onOpenSettings}
          settingsActive={settingsActive}
        />
      )}

      {ctrl.authOpen && (
        <GitHubAccountDialog
          onClose={() => ctrl.setAuthOpen(false)}
          returnFocus={ctrl.authReturnFocus.current}
        />
      )}
      {ctrl.harborAuthOpen && (
        <HarborAccountDialog
          onClose={() => ctrl.setHarborAuthOpen(false)}
          returnFocus={ctrl.authReturnFocus.current}
        />
      )}
      {pendingSwitch && activeProfile?.kid?.parentPinHash && (
        <ParentalPinModal
          mode={{
            kind: "unlock",
            onUnlock: () => {
              const target = pendingSwitch;
              setPendingSwitch(null);
              // The parent PIN clears the kid lock on the profile being LEFT. It proves
              // nothing about the target, so a target with its own PIN still has to
              // unlock itself: selectProfile refuses otherwise and the press does
              // nothing at all.
              if (target.passwordHash) ctrl.openPicker({ kind: "unlock", profileId: target.id });
              else selectProfile(target.id);
            },
            onCancel: () => setPendingSwitch(null),
          }}
          verify={(pin) => verifyProfilePassword(pin, activeProfile.kid!.parentPinHash!)}
          kids
        />
      )}
    </div>
  );
}
