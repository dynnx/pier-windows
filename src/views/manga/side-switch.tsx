import { useT } from "@/lib/i18n";
import { setReadingSide, useReadingSide, type ReadingSide } from "@/lib/manga/comics/use-comics";

const SIDES: ReadonlyArray<{ id: ReadingSide; label: string }> = [
  { id: "manga", label: "Manga" },
  { id: "comics", label: "Comics" },
];

/** Manga or comics, at the top of the page. The choice stays on this device. */
export function ReadingSideSwitch() {
  const t = useT();
  const side = useReadingSide();
  return (
    <div role="radiogroup" className="inline-flex rounded-full bg-elevated p-0.5">
      {SIDES.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={side === id}
          onClick={() => setReadingSide(id)}
          className={`h-9 rounded-full px-5 text-[14px] font-medium transition-colors ${
            side === id ? "bg-ink text-canvas" : "text-ink-muted hover:text-ink"
          }`}
        >
          {t(label)}
        </button>
      ))}
    </div>
  );
}
