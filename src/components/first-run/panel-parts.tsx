import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";

export const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/70 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas";

/** "01 Watching", the big two-tone title and the line under it. */
export function PanelHead({
  n,
  label,
  title,
  soft,
  lead,
}: {
  n: number;
  label: string;
  title: string;
  soft?: string;
  lead?: ReactNode;
}) {
  return (
    <>
      <div className="flex items-center gap-2.5 text-[12px] font-medium uppercase tracking-[0.14em] text-ink-subtle">
        <b className="font-semibold tabular-nums text-ink">{String(n).padStart(2, "0")}</b>
        {label}
      </div>
      <div
        role="heading"
        aria-level={1}
        className="fr-serif -mt-2.5 text-[44px] font-medium leading-[1.05] tracking-[-0.025em] text-ink"
      >
        {title}
        {soft && (
          <>
            <br />
            <span className="text-ink-subtle">{soft}</span>
          </>
        )}
      </div>
      {lead && (
        <p className="-mt-2 max-w-[380px] text-[15px] leading-relaxed text-ink-muted">{lead}</p>
      )}
    </>
  );
}

export function Fine({ children }: { children: ReactNode }) {
  return <p className="max-w-[380px] text-[12.5px] leading-[1.55] text-ink-subtle">{children}</p>;
}

export function PanelActions({
  label,
  onNext,
  onBack,
}: {
  label?: string;
  onNext: () => void;
  onBack?: () => void;
}) {
  const t = useT();
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        data-first-run-next=""
        onClick={onNext}
        className={`inline-flex h-12 items-center gap-2 rounded-full bg-ink px-[26px] text-[14.5px] font-semibold text-canvas transition-transform hover:scale-[1.03] active:scale-[0.97] ${FOCUS_RING}`}
      >
        {label ?? t("Continue")}
        <ArrowRight size={15} strokeWidth={2.4} className="dir-icon" />
      </button>
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className={`h-12 rounded-full px-4 text-[14px] font-medium text-ink-muted transition-colors hover:text-ink ${FOCUS_RING}`}
        >
          {t("Back")}
        </button>
      )}
    </div>
  );
}

/** The little on/off pill, as in the mockup. */
export function Toggle({ on, color }: { on: boolean; color?: string }) {
  return (
    <span
      aria-hidden
      className={`relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors ${on ? "" : "bg-raised"}`}
      style={on ? { background: color ?? "var(--color-ink)" } : undefined}
    >
      <span
        className={`absolute start-[3px] top-[3px] h-4 w-4 rounded-full transition-transform duration-[250ms] ${
          on ? "translate-x-4 rtl:-translate-x-4" : "bg-ink-subtle"
        }`}
        style={on ? { background: color ? "#fff" : "var(--color-canvas)" } : undefined}
      />
    </span>
  );
}

/** The small label on top of each stage. */
export function StageCap({ live, children }: { live?: boolean; children: ReactNode }) {
  return (
    <div className="absolute start-5 top-[18px] z-[4] inline-flex h-[30px] items-center gap-2 rounded-full bg-canvas/60 px-3 text-[12px] text-ink-muted shadow-[0_0_0_1px_var(--color-edge-soft)] backdrop-blur-md">
      <i
        className={`h-1.5 w-1.5 rounded-full ${live ? "bg-success shadow-[0_0_0_3px_rgba(58,211,99,0.2)]" : "bg-ink-subtle"}`}
      />
      <span>{children}</span>
    </div>
  );
}
