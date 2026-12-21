import { useEffect } from "react";
import { useT } from "@/lib/i18n";

/** Stands in for a page's rows when none of them could be fetched. Tries again by itself once online. */
export function PageLoadFailed({ title, onRetry }: { title: string; onRetry: () => void }) {
  const t = useT();
  useEffect(() => {
    window.addEventListener("online", onRetry);
    return () => window.removeEventListener("online", onRetry);
  }, [onRetry]);
  return (
    <div role="status" className="flex flex-col items-start gap-2">
      <h2 className="text-[20px] font-medium text-ink">{title}</h2>
      <p className="text-[14px] text-ink-muted">{t("Check your connection and try again.")}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 flex h-10 items-center rounded-full bg-ink px-5 text-[13.5px] font-semibold text-canvas transition-opacity hover:opacity-90"
      >
        {t("Try again")}
      </button>
    </div>
  );
}
