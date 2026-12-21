import { useEffect, useRef } from "react";
import { notifTitle } from "@/components/notification-center/notification-rows";
import { popBigPicture, pushBigPicture } from "@/lib/big-picture";
import { parseHarborOpen } from "@/lib/deep-link";
import { useUiLanguage } from "@/lib/i18n";
import { markNoticesRead } from "@/lib/notice-center/notice-store";
import { relativeAgo } from "@/lib/relative-day";
import type { CenterNotif } from "@/lib/social/notifications";
import { useNotificationCenter } from "@/lib/social/use-notification-center";
import { useBpT } from "../bp-i18n";
import { BpsButton, BpsButtonRow, BpsEmptyState, BpsPageHeader, bpsFocus } from "../studio";

/** A notice about a title opens it, a reminder opens the calendar. The rest are only read. */
function openNotice(notif: CenterNotif): void {
  if (notif.source === "local") markNoticesRead([notif.id]);
  const url = notif.data?.deepLink;
  const link = typeof url === "string" ? parseHarborOpen(url) : null;
  // A game has no page in Big Picture, so its notice is only read.
  if (link?.type === "sports") return;
  if (link) pushBigPicture({ kind: "detail", metaId: link.id });
  else if (notif.data?.action === "calendar") pushBigPicture({ kind: "more-calendar" });
}

/** The bell, as a page. Friend requests first, then the newest. */
export function BpNotices() {
  const t = useBpT();
  const lang = useUiLanguage();
  const { items, pending, unread, refresh, markRead, accept, decline, clearAll } =
    useNotificationCenter({ includeLocal: true });

  // Read once the page is left, the same rule as the bell in the window.
  const markReadRef = useRef(markRead);
  markReadRef.current = markRead;
  useEffect(() => {
    void refresh();
    return () => void markReadRef.current();
  }, [refresh]);

  const empty = items.length === 0 && pending.length === 0;
  return (
    <div
      data-bp-scroll-y
      className="flex h-full flex-col overflow-y-auto px-[var(--bp-gutter)] pb-[var(--bp-hint-h)] pt-[var(--bp-page-top)]"
    >
      <BpsPageHeader title={t("Notifications")} />
      {empty ? (
        <BpsEmptyState
          title={t("No notices")}
          description={t("Invites, finished downloads and other news show up here.")}
          action={
            <BpsButton autofocus onSelect={popBigPicture}>
              {t("Back")}
            </BpsButton>
          }
        />
      ) : (
        <div className="mt-[clamp(14px,2.4vh,30px)] flex max-w-[min(1100px,74vw)] flex-col gap-[clamp(4px,0.8vh,10px)]">
          {pending.map((request, i) => (
            <section key={request.edgeId} className="pb-[clamp(12px,2vh,24px)]">
              <h2 className="text-[clamp(16px,2.4vh,27px)] font-semibold text-ink">
                {t("{name} wants to be friends", {
                  name: request.from.alias || request.from.handle,
                })}
              </h2>
              <BpsButtonRow className="mt-[clamp(8px,1.4vh,16px)]">
                <BpsButton
                  tone="primary"
                  autofocus={i === 0}
                  onSelect={() => void accept(request.edgeId)}
                >
                  {t("Accept")}
                </BpsButton>
                <BpsButton onSelect={() => void decline(request.edgeId)}>{t("Decline")}</BpsButton>
              </BpsButtonRow>
            </section>
          ))}
          {items.length > 0 && (
            <BpsButtonRow className="mb-[clamp(6px,1.2vh,14px)]">
              {unread > 0 && (
                <BpsButton onSelect={() => void markRead()}>{t("Mark all read")}</BpsButton>
              )}
              <BpsButton onSelect={() => void clearAll()}>{t("Clear all")}</BpsButton>
            </BpsButtonRow>
          )}
          {items.map((notif, i) => (
            <button
              key={notif.id}
              {...bpsFocus({
                onSelect: () => openNotice(notif),
                autofocus: pending.length === 0 && i === 0,
                restoreKey: notif.id,
              })}
              data-bps="row"
              className="flex w-full items-baseline gap-[clamp(14px,1.6vw,30px)] rounded-[var(--bp-r-md)] px-[clamp(12px,1.2vw,22px)] py-[clamp(10px,1.6vh,18px)] text-start"
            >
              <span className="min-w-0 flex-1">
                <span
                  className={`block truncate text-[clamp(16px,2.35vh,26px)] leading-[1.35] ${
                    notif.read ? "font-medium text-ink-muted" : "font-semibold text-ink"
                  }`}
                >
                  {notifTitle(notif, t)}
                </span>
                {notif.body && (
                  <span className="mt-[2px] line-clamp-2 block text-[clamp(14.5px,2vh,22px)] leading-[1.4] text-ink-muted">
                    {notif.body}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-[clamp(13.5px,1.9vh,20px)] text-ink-muted">
                {relativeAgo(notif.createdAt, lang)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
