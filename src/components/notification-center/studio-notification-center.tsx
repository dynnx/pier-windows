import {
  AlarmClock,
  ArrowLeft,
  Bell,
  BellOff,
  BookOpen,
  CalendarClock,
  Check,
  CircleAlert,
  Download,
  Gamepad2,
  ListChecks,
  Loader2,
  MessageSquare,
  Pause,
  RefreshCw,
  Settings2,
  Sparkles,
  Tv,
  UserPlus,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import {
  RailLabel,
  RailTip,
  railItemClass,
  useIconRail,
  useRailOpen,
} from "@/chrome/studio/rail-open";
import { useWindowButtonsOver } from "@/chrome/studio/use-window-buttons-over";
import { createPortal } from "react-dom";
import { CoverImg } from "@/components/cover-img";
import { SegmentedPills } from "@/components/studio/tabs";
import { useReducedMotion } from "@/components/studio/motion";
import { emitDeepLinkOpen, parseHarborOpen } from "@/lib/deep-link";
import { sourceAlertGame } from "@/lib/games/source-alerts";
import { useT, useUiLanguage } from "@/lib/i18n";
import { useNoticeCollectors } from "@/lib/notice-center/collectors";
import { markNoticesRead } from "@/lib/notice-center/notice-store";
import {
  clearFinishedTasks,
  removeTask,
  useTasks,
  type NoticeTask,
} from "@/lib/notice-center/task-store";
import { openDiagnosticsConsent } from "@/lib/social/diagnostics-open";
import { requestOpenDm } from "@/lib/social/dm-store";
import { subscribeNotificationOpen } from "@/lib/social/notification-open";
import type { CenterNotif } from "@/lib/social/notifications";
import { requestOpenGroup } from "@/lib/social/open-group";
import { requestOpenProfile } from "@/lib/social/open-profile";
import { openPartyInvites } from "@/lib/social/party-invite-store";
import { useNotificationCenter } from "@/lib/social/use-notification-center";
import { currentAuthor } from "@/lib/theme-auth";
import { openUpdatePanel } from "@/lib/updater/use-update";
import { useView } from "@/lib/view";
import { useOptionalGameAccess } from "@/views/games/game-access";
import { NotificationDetail, RequestRow, notifTitle } from "./notification-rows";
import { NotificationPreferences } from "./notification-preferences";
import "./studio-notify.css";

type Tab = "notices" | "tasks";
type Translate = ReturnType<typeof useT>;

/** Tasks listed before "All tasks" expands the list. */
const TASKS_SHOWN = 6;
const CLOSE_MS = 120;

/** On top of the shared rail control: stays lit while the drawer is open. */
const BELL_OPEN = "data-[open]:bg-[var(--studio-hover)] data-[open]:text-ink";

/**
 * The Studio bell: a drawer that opens beside the rail with two tabs, Notices (account notifications
 * plus what Harbor raised on this device) and Tasks (downloads, syncing, update downloads and other
 * background work). Every route the classic popover offers is kept: friend requests, the detail
 * view, the per-category settings, game source alerts, invites and messages.
 */
export function StudioNotificationCenter({
  trigger,
  besideRail = trigger,
}: {
  trigger: boolean;
  /** Opens next to the menu even when its bell is hidden. */
  besideRail?: boolean;
}) {
  useNoticeCollectors();
  const nc = useNotificationCenter({ includeLocal: true });
  const tasks = useTasks();
  const games = useOptionalGameAccess();
  const { setView, openSettings } = useView();
  const t = useT();
  const railOpen = useRailOpen();
  const iconRail = useIconRail();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [tab, setTab] = useState<Tab>("notices");
  const [detail, setDetail] = useState<CenterNotif | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [allTasks, setAllTasks] = useState(false);
  const [clearing, setClearing] = useState(false);
  const bellRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const viewedProfile = useRef(nc.profile);
  const closeTimer = useRef<number | undefined>(undefined);
  /** Beside the rail the card grows up out of the bell: its bottom, from the window's bottom. */
  const [rise, setRise] = useState<number | null>(null);

  const running = tasks.filter((task) => task.status === "running").length;
  const liveTasks = tasks.filter((task) => task.status === "running" || task.status === "paused");

  const close = () => {
    if (!open || closing) return;
    if (reduced) {
      setOpen(false);
      return;
    }
    setClosing(true);
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, CLOSE_MS);
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  const measure = () => {
    const bell = bellRef.current?.getBoundingClientRect();
    setRise(
      besideRail && bell && bell.height > 0
        ? Math.max(10, Math.round(window.innerHeight - bell.bottom - 2))
        : null,
    );
  };

  const show = (next?: Tab) => {
    measure();
    window.clearTimeout(closeTimer.current);
    setClosing(false);
    if (next) setTab(next);
    setOpen(true);
  };

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  useEffect(() => {
    setOpen(false);
    setClosing(false);
    setDetail(null);
    setSettingsOpen(false);
  }, [nc.profile, nc.accountId]);

  useEffect(() => subscribeNotificationOpen(() => show("notices")), []);

  useEffect(() => {
    if (open) return;
    setDetail(null);
    setSettingsOpen(false);
    setAllTasks(false);
    setClearing(false);
  }, [open]);

  // Same read rule as the classic popover: refresh on open, mark read on close.
  useEffect(() => {
    if (open && !wasOpen.current) {
      viewedProfile.current = nc.profile;
      void nc.refresh();
    }
    if (!open && wasOpen.current && viewedProfile.current === nc.profile) void nc.markRead();
    wasOpen.current = open;
  }, [open, nc]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      if (settingsOpen) setSettingsOpen(false);
      else if (detail) setDetail(null);
      else closeRef.current();
    };
    // Clicks outside close the drawer without blocking the rest of the window, as in the reference.
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target) || bellRef.current?.contains(target)) return;
      if ((target as Element).closest?.("[role='dialog'], [role='menu'], .studio-tooltip")) return;
      closeRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("resize", measure);
    };
  }, [open, detail, settingsOpen]);

  // Move focus into the drawer when it opens, back to the bell when it closes.
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>("[role='radio'][aria-checked='true']")?.focus();
    const bell = bellRef.current;
    return () => {
      if (document.activeElement === document.body || panel?.contains(document.activeElement))
        bell?.focus();
    };
  }, [open]);

  const toProfile = (handle: string) => {
    close();
    requestOpenProfile(handle);
  };

  const openNotif = (notif: CenterNotif) => {
    if (notif.source === "local") {
      markNoticesRead([notif.id]);
      const deepLink = typeof notif.data?.deepLink === "string" ? notif.data.deepLink : "";
      const target = deepLink ? parseHarborOpen(deepLink) : null;
      if (target) {
        close();
        emitDeepLinkOpen(target);
        return;
      }
      const action = notif.data?.action;
      if (action === "downloads" || action === "calendar") {
        close();
        setView(action);
        return;
      }
      if (action === "update") {
        close();
        openUpdatePanel();
        return;
      }
      setDetail(notif);
      return;
    }
    if (notif.kind === "game-source-available" && notif.data?.profile === nc.profile) {
      const game = sourceAlertGame(notif.data.game);
      if (game && games) {
        close();
        games.navigate({ game });
        return;
      }
    }
    if (notif.kind === "diagnostics-request") {
      close();
      const requestId =
        typeof notif.data?.requestId === "string" ? notif.data.requestId : undefined;
      if (requestId) openDiagnosticsConsent(requestId);
      return;
    }
    if (notif.kind === "watch_party_invite") {
      close();
      openPartyInvites();
      return;
    }
    if (notif.kind === "direct_message") {
      close();
      const conversationId =
        typeof notif.data?.conversationId === "string" ? notif.data.conversationId : notif.targetId;
      requestOpenDm(conversationId);
      return;
    }
    const groupKind = notif.kind === "group-added" || notif.kind === "group-post";
    const groupMention = notif.kind === "mention" && notif.entityType === "group";
    if ((groupKind || groupMention) && notif.targetId) {
      close();
      requestOpenGroup(notif.targetId);
      return;
    }
    setDetail(notif);
  };

  const openTask = (task: NoticeTask) => {
    if (task.kind === "update") {
      close();
      openUpdatePanel();
      return;
    }
    if (task.kind === "download" || task.kind === "ebook" || task.kind === "auto-download") {
      close();
      setView("downloads");
      return;
    }
    if (task.kind === "manga") {
      close();
      setView("manga");
    }
  };

  const dismissAll = () => {
    if (reduced) {
      void nc.clearAll();
      return;
    }
    setClearing(true);
    window.setTimeout(() => {
      void nc.clearAll();
      setClearing(false);
    }, 170);
  };

  const noticeCount = nc.items.length + nc.pending.length;
  const tooltip =
    nc.badge > 0 || running > 0
      ? t("Notices and tasks, {unread} unread, {running} running", {
          unread: nc.badge,
          running,
        })
      : t("Notices and tasks");

  useWindowButtonsOver(open);
  const subview = settingsOpen || detail;
  const shownTasks = allTasks ? tasks : tasks.slice(0, Math.max(TASKS_SHOWN, liveTasks.length));
  const lang = useUiLanguage();
  // Today, yesterday and everything before: headings only once there is more than one.
  const days = new Set(nc.items.map((notif) => dayGroup(notif.createdAt)));
  const hasFinished = tasks.some((task) => task.status === "done" || task.status === "failed");

  return (
    <>
      {trigger && (
        <RailTip label={tooltip}>
          <button
            ref={bellRef}
            type="button"
            data-harbor-notifications=""
            aria-label={tooltip}
            aria-haspopup="dialog"
            aria-expanded={open && !closing}
            data-open={open && !closing ? "" : undefined}
            onClick={() => (open && !closing ? close() : show())}
            className={`${railItemClass(railOpen)} ${BELL_OPEN}`}
          >
            <Bell
              size={railOpen || iconRail ? 20 : 22}
              strokeWidth={1.8}
              className="shrink-0"
              aria-hidden
            />
            <RailLabel>{t("Notifications")}</RailLabel>
            {nc.badge > 0 ? (
              railOpen ? (
                <span
                  key={nc.badge}
                  className="studio-anim-badge pointer-events-none flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-ink px-1.5 text-[12px] font-bold tabular-nums leading-none text-canvas"
                >
                  {nc.badge > 99 ? "99+" : nc.badge}
                </span>
              ) : iconRail ? (
                <span
                  key={nc.badge}
                  aria-hidden
                  className="studio-anim-badge pointer-events-none absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-raised px-1 text-[10px] font-semibold tabular-nums leading-none text-ink ring-2 ring-canvas"
                >
                  {nc.badge > 99 ? "99+" : nc.badge}
                </span>
              ) : (
                // Closed, a dot is enough: the tooltip and the panel have the number.
                <span
                  key={nc.badge}
                  aria-hidden
                  className="studio-anim-badge pointer-events-none absolute end-2.5 top-2 h-2.5 w-2.5 rounded-full bg-ink ring-2 ring-canvas"
                />
              )
            ) : running > 0 ? (
              <span
                aria-hidden
                className={`pointer-events-none absolute ${railOpen ? "end-4 top-[15px]" : "end-2.5 top-2.5"} h-2 w-2 rounded-full bg-ink-muted ring-2 ring-canvas motion-safe:animate-pulse`}
              />
            ) : null}
          </button>
        </RailTip>
      )}

      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={t("Notices and tasks")}
            data-tv-nav-zone="notifications"
            data-closing={closing ? "" : undefined}
            className="studio-notify-drawer studio-sheet fixed z-[120] flex flex-col overflow-hidden"
            style={{
              insetInlineStart: besideRail ? "calc(var(--studio-rail-w, 64px) + 8px)" : 10,
              // As tall as what it holds, up to the top of the window.
              bottom: rise ?? "calc(var(--studio-dock-h, 0px) + 10px)",
              maxHeight:
                rise != null
                  ? `calc(100vh - ${rise + 10}px)`
                  : "calc(100vh - var(--studio-dock-h, 0px) - 20px)",
              width: "min(380px, calc(100vw - 20px))",
            }}
          >
            {subview ? (
              <div className="flex h-14 shrink-0 items-center gap-2 px-3">
                <button
                  type="button"
                  onClick={() => {
                    setDetail(null);
                    setSettingsOpen(false);
                  }}
                  className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
                >
                  <ArrowLeft size={15} strokeWidth={2} aria-hidden /> {t("Back")}
                </button>
                <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">
                  {settingsOpen ? t("Notification settings") : null}
                </span>
                <CloseButton onClick={close} label={t("Close")} />
              </div>
            ) : (
              <div className="flex shrink-0 flex-col gap-3 px-4 pb-3 pt-3.5">
                <div className="flex h-8 items-center gap-1">
                  <h2 className="min-w-0 flex-1 truncate text-ink">{t("Notifications")}</h2>
                  {nc.loading && tab === "notices" && (
                    <Loader2
                      size={14}
                      className="me-1 animate-spin text-ink-subtle motion-reduce:animate-none"
                      aria-hidden
                    />
                  )}
                  {tab === "notices" && (
                    <IconButton
                      onClick={() => setSettingsOpen(true)}
                      label={t("Notification settings")}
                    >
                      <Settings2 size={16} strokeWidth={1.8} aria-hidden />
                    </IconButton>
                  )}
                  <CloseButton onClick={close} label={t("Close")} />
                </div>
                <div className="flex items-center gap-2">
                  <SegmentedPills<Tab>
                    size="sm"
                    className="studio-notify-tabs"
                    label={t("Notices and tasks")}
                    value={tab}
                    onChange={setTab}
                    options={[
                      {
                        id: "notices",
                        label: (
                          <TabLabel
                            text={t("Notices")}
                            count={nc.badge}
                            selected={tab === "notices"}
                          />
                        ),
                      },
                      {
                        id: "tasks",
                        label: (
                          <TabLabel
                            text={t("Tasks")}
                            count={liveTasks.length}
                            selected={tab === "tasks"}
                          />
                        ),
                      },
                    ]}
                  />
                  <span className="flex-1" />
                  {tab === "notices" && nc.items.length > 0 && (
                    <TextButton onClick={dismissAll}>{t("Dismiss all")}</TextButton>
                  )}
                  {tab === "tasks" && hasFinished && (
                    <TextButton onClick={clearFinishedTasks}>{t("Clear finished")}</TextButton>
                  )}
                </div>
              </div>
            )}

            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-2 pb-2">
              {settingsOpen ? (
                <div className="flex flex-col pb-4">
                  <NotificationPreferences onUpdated={() => void nc.refresh()} />
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      openSettings("webhooks");
                    }}
                    className="mx-5 mt-3 self-start text-[12.5px] text-ink-muted underline-offset-2 transition-colors hover:text-ink hover:underline"
                  >
                    {t("Alerts and webhooks in Settings")}
                  </button>
                </div>
              ) : detail ? (
                <NotificationDetail
                  notif={detail}
                  onBack={() => setDetail(null)}
                  onOpenProfile={toProfile}
                  onNavigate={close}
                  ownHandle={currentAuthor()?.handle}
                />
              ) : tab === "notices" ? (
                <div
                  className="studio-notify-list flex flex-1 flex-col"
                  data-clearing={clearing ? "" : undefined}
                >
                  {nc.pending.length > 0 && (
                    <div className="flex flex-col gap-2 px-2 pb-2">
                      <span className="px-1 text-[11px] font-medium text-ink-subtle">
                        {t("Friend requests")}
                      </span>
                      {nc.pending.map((r) => (
                        <RequestRow
                          key={r.edgeId}
                          request={r}
                          busy={false}
                          onAccept={() => nc.accept(r.edgeId)}
                          onDecline={() => nc.decline(r.edgeId)}
                          onOpen={toProfile}
                        />
                      ))}
                    </div>
                  )}
                  {nc.items.map((notif, i) => {
                    const day = dayGroup(notif.createdAt);
                    const heading =
                      days.size > 1 && (i === 0 || dayGroup(nc.items[i - 1].createdAt) !== day);
                    return (
                      <Fragment key={notif.id}>
                        {heading && (
                          <span className="px-3 pb-1 pt-3 text-[12px] font-medium text-ink-subtle first:pt-1">
                            {dayLabel(day, lang, t)}
                          </span>
                        )}
                        <NoticeRow
                          notif={notif}
                          onOpen={openNotif}
                          onDismiss={nc.dismiss}
                          reduced={reduced}
                        />
                      </Fragment>
                    );
                  })}
                  {noticeCount === 0 && (
                    <Empty
                      Icon={BellOff}
                      title={t("No notices")}
                      body={t("Invites, finished downloads and other news show up here.")}
                    />
                  )}
                </div>
              ) : (
                <div className="flex flex-1 flex-col">
                  {shownTasks.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      onOpen={openTask}
                      onRemove={removeTask}
                      reduced={reduced}
                    />
                  ))}
                  {tasks.length === 0 && (
                    <Empty
                      Icon={ListChecks}
                      title={t("No tasks")}
                      body={t("Downloads, syncing and other background work show up here.")}
                    />
                  )}
                </div>
              )}
            </div>

            {/* The notices' settings sit in the header; the tasks keep a way to the full list. */}
            {!subview && tab === "tasks" && tasks.length > 0 && (
              <div className="flex h-11 shrink-0 items-center border-t border-[var(--studio-line)] px-5">
                <FooterLink
                  onClick={() => {
                    // Expand the list first; once everything shows, open the Downloads page.
                    if (tasks.length > shownTasks.length) {
                      setAllTasks(true);
                      return;
                    }
                    close();
                    setView("downloads");
                  }}
                >
                  {tasks.length > shownTasks.length
                    ? t("All tasks ({n})", { n: tasks.length })
                    : t("All tasks")}
                </FooterLink>
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

function TabLabel({ text, count, selected }: { text: string; count: number; selected: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      {text}
      {count > 0 && (
        <span
          className={`grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10.5px] font-semibold tabular-nums leading-none ${
            selected ? "text-ink-muted" : "text-ink-subtle"
          }`}
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </span>
  );
}

function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-7 shrink-0 rounded-full px-2.5 text-[12.5px] font-medium text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
    >
      {children}
    </button>
  );
}

function IconButton({
  onClick,
  label,
  children,
}: {
  onClick: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
    >
      {children}
    </button>
  );
}

function CloseButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <IconButton onClick={onClick} label={label}>
      <X size={16} strokeWidth={2} aria-hidden />
    </IconButton>
  );
}

function FooterLink({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-sm text-[12.5px] text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
    >
      {children}
    </button>
  );
}

function Empty({ Icon, title, body }: { Icon: LucideIcon; title: string; body: string }) {
  return (
    <div className="studio-anim-fade-in flex flex-1 flex-col items-center justify-center gap-1 px-8 pb-16 pt-10 text-center">
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-[var(--studio-hover)] text-ink-muted">
        <Icon size={20} strokeWidth={1.8} aria-hidden />
      </span>
      <span className="text-[14px] font-semibold text-ink">{title}</span>
      <span className="max-w-[220px] text-[12.5px] leading-relaxed text-ink-muted">{body}</span>
    </div>
  );
}

/** Folds the row away first, then removes it, so the rows below slide up instead of jumping. */
function useLeave(reduced: boolean, run: () => void): [boolean, () => void] {
  const [leaving, setLeaving] = useState(false);
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(() => runRef.current(), 200);
    return () => window.clearTimeout(id);
  }, [leaving]);
  return [
    leaving,
    () => {
      if (reduced) run();
      else setLeaving(true);
    },
  ];
}

function NoticeRow({
  notif,
  onOpen,
  onDismiss,
  reduced,
}: {
  notif: CenterNotif;
  onOpen: (notif: CenterNotif) => void;
  onDismiss: (id: string) => void;
  reduced: boolean;
}) {
  const t = useT();
  const when = useRelativeTime(notif.createdAt);
  const [leaving, leave] = useLeave(reduced, () => onDismiss(notif.id));
  const title = notifTitle(notif, t);
  const Icon = noticeIcon(notif.kind);
  return (
    <div className="studio-notify-row" data-leaving={leaving ? "" : undefined}>
      <div>
        <div className="group relative flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-[var(--studio-hover)]">
          <button
            type="button"
            data-tv-nav-cell=""
            onClick={() => onOpen(notif)}
            className="absolute inset-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/60"
            aria-label={notif.body ? `${title}. ${notif.body}` : title}
          />
          <IconTile cover={notif.cover} Icon={Icon} />
          <div className="pointer-events-none flex min-w-0 flex-1 flex-col gap-0.5 pt-px">
            <span
              className={`line-clamp-2 text-[13px] leading-snug ${notif.read ? "text-ink/85" : "font-medium text-ink"}`}
            >
              {title}
              {notif.body && notif.body !== title ? (
                <span className="font-normal text-ink-muted"> · {notif.body}</span>
              ) : null}
            </span>
            <span className="text-[12px] text-ink-subtle">{when}</span>
          </div>
          {!notif.read && (
            <span
              aria-hidden
              className="pointer-events-none absolute start-[3px] top-[24px] h-1.5 w-1.5 rounded-full bg-ink"
            />
          )}
          <button
            type="button"
            onClick={leave}
            aria-label={t("Dismiss")}
            className="relative z-[1] -me-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-ink-subtle opacity-0 transition-[opacity,color,background-color] hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
          >
            <X size={14} strokeWidth={2} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}

function TaskRow({
  task,
  onOpen,
  onRemove,
  reduced,
}: {
  task: NoticeTask;
  onOpen: (task: NoticeTask) => void;
  onRemove: (id: string) => void;
  reduced: boolean;
}) {
  const t = useT();
  const when = useRelativeTime(task.finishedAt ?? task.startedAt);
  const [leaving, leave] = useLeave(reduced, () => onRemove(task.id));
  const title = taskTitle(task, t);
  const finished = task.status === "done" || task.status === "failed";
  const pct = task.progress != null ? Math.round(task.progress * 100) : null;
  const status =
    task.status === "running"
      ? pct != null
        ? `${pct}%`
        : t("Running…")
      : task.status === "paused"
        ? pct != null
          ? t("Paused at {pct}%", { pct })
          : t("Paused")
        : task.status === "done"
          ? t("Done {when}", { when })
          : t("Failed {when}", { when });
  const Icon = taskIcon(task.kind);
  return (
    <div className="studio-notify-row" data-leaving={leaving ? "" : undefined}>
      <div>
        <div className="group relative flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-[var(--studio-hover)]">
          <button
            type="button"
            data-tv-nav-cell=""
            onClick={() => onOpen(task)}
            className="absolute inset-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/60"
            aria-label={`${title}. ${status}`}
          />
          {/* A plain line icon, as in the reference: the task's kind while it runs, then its outcome. */}
          <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--studio-hover)] text-ink-muted">
            {task.status === "paused" ? (
              <Pause size={16} strokeWidth={1.8} aria-hidden />
            ) : task.status === "failed" ? (
              <CircleAlert size={16} strokeWidth={1.8} className="text-danger" aria-hidden />
            ) : task.status === "done" ? (
              <Check size={16} strokeWidth={1.9} aria-hidden />
            ) : (
              <Icon size={16} strokeWidth={1.8} aria-hidden />
            )}
          </span>
          <div className="pointer-events-none flex min-w-0 flex-1 flex-col gap-0.5 pt-px">
            <span className="truncate text-[13px] font-medium leading-snug text-ink">{title}</span>
            <span
              className={`text-[12px] tabular-nums ${task.status === "failed" ? "text-danger/90" : "text-ink-subtle"}`}
            >
              {status}
            </span>
            {task.status !== "done" && task.status !== "failed" && (
              <span className="mt-1.5 block h-[2px] w-full overflow-hidden rounded-full bg-[var(--studio-hover)]">
                <span
                  className={`block h-full rounded-full bg-ink transition-[width] duration-300 ease-out motion-reduce:transition-none ${pct == null && task.status === "running" ? "w-1/3 motion-safe:animate-pulse" : ""}`}
                  style={pct != null ? { width: `${Math.max(2, pct)}%` } : undefined}
                />
              </span>
            )}
          </div>
          {finished && (
            <button
              type="button"
              onClick={leave}
              aria-label={t("Dismiss")}
              className="relative z-[1] -me-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-ink-subtle opacity-0 transition-[opacity,color,background-color] hover:bg-[var(--studio-hover)] hover:text-ink focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
            >
              <X size={14} strokeWidth={2} aria-hidden />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function IconTile({ cover, Icon }: { cover?: string; Icon: LucideIcon }) {
  const [broken, setBroken] = useState(false);
  const poster = !!cover && !broken;
  return (
    <span
      className={`relative grid shrink-0 place-items-center overflow-hidden bg-[var(--studio-hover)] text-ink-muted ${
        poster
          ? "h-[48px] w-8 rounded-[6px] shadow-[0_0_0_1px_var(--studio-line)]"
          : "h-8 w-8 rounded-full"
      }`}
    >
      {poster ? (
        <CoverImg
          src={cover}
          alt=""
          className="h-full w-full object-cover"
          draggable={false}
          onError={() => setBroken(true)}
        />
      ) : (
        <Icon size={14} strokeWidth={1.9} aria-hidden />
      )}
    </span>
  );
}

function noticeIcon(kind: string): LucideIcon {
  switch (kind) {
    case "local-download":
      return Download;
    case "local-download-failed":
      return CircleAlert;
    case "local-update":
      return Sparkles;
    case "local-reminder":
      return AlarmClock;
    case "local-episode":
      return Tv;
    case "local-release":
      return CalendarClock;
    case "game-source-available":
      return Gamepad2;
    case "friend-request":
    case "friend-accepted":
      return UserPlus;
    case "group-added":
    case "group-post":
    case "watch_party_invite":
    case "watch_party_join":
      return Users;
    case "direct_message":
    case "comment":
    case "review_comment":
      return MessageSquare;
    default:
      return Bell;
  }
}

function taskIcon(kind: NoticeTask["kind"]): LucideIcon {
  switch (kind) {
    case "download":
      return Download;
    case "ebook":
    case "manga":
      return BookOpen;
    case "sync":
      return RefreshCw;
    case "update":
      return Sparkles;
    case "auto-download":
      return CalendarClock;
  }
}

function taskTitle(task: NoticeTask, t: Translate): string {
  switch (task.kind) {
    case "download":
    case "ebook":
    case "manga":
      return t("Downloading {title}", { title: task.name });
    case "sync":
      return t("Syncing your profile");
    case "update":
      return task.name
        ? t("Downloading Pier {version}", { version: task.name })
        : t("Downloading the update");
    case "auto-download":
      return t("Checking for new episodes to download");
  }
}

/** "now", "4 minutes ago", "last week", in the app's language. Refreshes every 30 seconds. */
type DayGroup = "today" | "yesterday" | "earlier";

function dayGroup(ms: number): DayGroup {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (ms >= start.getTime()) return "today";
  if (ms >= start.getTime() - 86_400_000) return "yesterday";
  return "earlier";
}

/** "Today" and "Yesterday" in the app's language from Intl; "Earlier" from the catalogue. */
function dayLabel(day: DayGroup, lang: string, t: Translate): string {
  if (day === "earlier") return t("Earlier");
  let rtf: Intl.RelativeTimeFormat;
  try {
    rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  } catch {
    rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  }
  const word = rtf.format(day === "today" ? 0 : -1, "day");
  return word.charAt(0).toLocaleUpperCase(lang) + word.slice(1);
}

function useRelativeTime(ms: number): string {
  const lang = useUiLanguage();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return relativeTime(ms, lang);
}

function relativeTime(ms: number, lang: string): string {
  if (!ms) return "";
  let rtf: Intl.RelativeTimeFormat;
  try {
    rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  } catch {
    rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  }
  const s = Math.round((ms - Date.now()) / 1000);
  const abs = Math.abs(s);
  if (abs < 45) return rtf.format(0, "second");
  if (abs < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (abs < 86_400) return rtf.format(Math.round(s / 3600), "hour");
  if (abs < 7 * 86_400) return rtf.format(Math.round(s / 86_400), "day");
  if (abs < 30 * 86_400) return rtf.format(Math.round(s / (7 * 86_400)), "week");
  if (abs < 365 * 86_400) return rtf.format(Math.round(s / (30 * 86_400)), "month");
  return rtf.format(Math.round(s / (365 * 86_400)), "year");
}
