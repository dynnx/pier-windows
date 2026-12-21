import { useMangaDownload } from "@/lib/manga-downloads";
import { useBpT } from "../bp-i18n";

/** What is saved of a chapter: the pages so far, or that all of it is. */
export function BpChapterSaved({ id }: { id: string }) {
  const t = useBpT();
  const rec = useMangaDownload(id);
  if (rec.status === "idle") return null;
  const text =
    rec.status === "done"
      ? t("Saved")
      : rec.status === "error"
        ? t("Failed")
        : rec.status === "paused"
          ? t("Paused")
          : rec.total > 0
            ? `${rec.done}/${rec.total}`
            : t("Saving");
  return (
    <span className="shrink-0 text-[clamp(11px,1.5vh,17px)] font-medium tabular-nums text-ink-subtle group-data-[bp-focus=true]:text-ink [[data-bp-studio]_&]:text-[clamp(12.5px,1.75vh,19px)]">
      {text}
    </span>
  );
}
