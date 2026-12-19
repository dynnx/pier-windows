import { X } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { emitDeepLinkOpen, parseHarborOpen } from "@/lib/deep-link";
import { useT } from "@/lib/i18n";
import {
  dropPageNotice,
  pageNotices,
  subscribePageNotices,
  type PageNotice,
} from "@/lib/page-notices";

const SHOWN_MS = 12_000;

/** The alerts of the browser version, over whatever is open. */
export function PageNoticesHost() {
  const notices = useSyncExternalStore(subscribePageNotices, pageNotices, pageNotices);
  if (!notices.length) return null;
  return createPortal(
    <div className="pointer-events-none fixed end-4 top-16 z-[260] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2">
      {notices.map((notice) => (
        <Notice key={notice.id} notice={notice} />
      ))}
    </div>,
    document.body,
  );
}

function Notice({ notice }: { notice: PageNotice }) {
  const t = useT();
  const timer = useRef(0);
  const { id, title, body, image, deepLink } = notice;
  const wait = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => dropPageNotice(id), SHOWN_MS);
  };
  useEffect(() => {
    // A page in the background keeps it until somebody can have seen it.
    const start = () => {
      if (!document.hidden) wait();
    };
    start();
    document.addEventListener("visibilitychange", start);
    return () => {
      document.removeEventListener("visibilitychange", start);
      window.clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const link = deepLink ? parseHarborOpen(deepLink) : null;
  const text = (
    <>
      {image && <img src={image} alt="" className="h-12 w-9 shrink-0 rounded object-cover" />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-semibold text-ink">{title}</span>
        <span className="block text-[12.5px] text-ink-muted">{body}</span>
      </span>
    </>
  );
  return (
    <div
      role="status"
      onMouseEnter={() => window.clearTimeout(timer.current)}
      onMouseLeave={wait}
      className="pointer-events-auto flex animate-popover-in items-center gap-1 rounded-xl border border-edge-soft bg-elevated p-3 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.7)]"
    >
      {link ? (
        <button
          type="button"
          onClick={() => {
            dropPageNotice(id);
            emitDeepLinkOpen(link);
          }}
          className="flex min-w-0 flex-1 items-center gap-3 text-start"
        >
          {text}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3">{text}</div>
      )}
      <button
        type="button"
        aria-label={t("Dismiss")}
        onClick={() => dropPageNotice(id)}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-subtle transition-colors hover:text-ink"
      >
        <X size={15} />
      </button>
    </div>
  );
}
