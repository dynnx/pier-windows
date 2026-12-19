import { useSyncExternalStore } from "react";
import { Dropdown } from "@/components/dropdown";
import { useT } from "@/lib/i18n";
import { FREE_COMICS_ABOUT, FREE_COMICS_NAME } from "@/lib/manga/comics/free-comics";
import {
  freeComicsOn,
  HOLDS,
  setFreeComicsOn,
  setHolds,
  subscribeHolds,
  type Holds,
} from "@/lib/manga/comics/holds";
import { CARD } from "./shared";

const LABEL: Record<Holds, string> = { manga: "Manga", comics: "Comics", both: "Both" };

/** Which side of the page a source belongs on. */
export function HoldsChoice({ id, name, holds }: { id: string; name: string; holds: Holds }) {
  const t = useT();
  return (
    <div className="flex shrink-0 items-center gap-2 text-[13px] text-ink-muted">
      {t("Holds")}
      <Dropdown
        size="sm"
        className="w-28"
        value={holds}
        options={HOLDS.map((value) => ({ value, label: t(LABEL[value]) }))}
        onChange={(next) => setHolds(id, next as Holds)}
        ariaLabel={`${name}: ${t("Holds")}`}
      />
    </div>
  );
}

export function FreeComicsRow() {
  const t = useT();
  const on = useSyncExternalStore(subscribeHolds, freeComicsOn);
  return (
    <div className={`flex items-center gap-4 px-5 py-4 ${CARD}`}>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[16px] font-semibold text-ink">{t(FREE_COMICS_NAME)}</span>
        <span className="text-[13px] text-ink-muted">{t(FREE_COMICS_ABOUT)}</span>
      </span>
      <button
        type="button"
        aria-pressed={on}
        onClick={() => setFreeComicsOn(!on)}
        className="h-11 shrink-0 rounded-xl bg-raised px-4 text-[14px] font-semibold text-ink ring-1 ring-edge-soft transition-opacity hover:opacity-90"
      >
        {on ? t("Turn off") : t("Turn on")}
      </button>
    </div>
  );
}
