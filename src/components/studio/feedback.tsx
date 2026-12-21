import type { CSSProperties, ReactNode } from "react";
import { Star } from "lucide-react";

/** A dark block that breathes while content loads. Size it with className or style. */
export function Skeleton({
  className = "",
  style,
  shimmer = false,
  rounded = "md",
}: {
  className?: string;
  style?: CSSProperties;
  /** A light sweep instead of the default pulse. */
  shimmer?: boolean;
  rounded?: "sm" | "md" | "lg" | "full";
}) {
  const radius =
    rounded === "full"
      ? "rounded-full"
      : rounded === "lg"
        ? "rounded-[var(--studio-radius-lg)]"
        : rounded === "sm"
          ? "rounded-[var(--studio-radius-sm)]"
          : "rounded-[var(--studio-radius-md)]";
  return (
    <div
      aria-hidden
      data-shimmer={shimmer ? "" : undefined}
      className={`studio-skeleton ${radius} ${className}`}
      style={style}
    />
  );
}

/** Lines of placeholder text; the last one is shorter. */
export function SkeletonText({
  lines = 2,
  className = "",
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div aria-hidden className={`flex flex-col gap-2 ${className}`}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          rounded="sm"
          className="h-3"
          style={{ width: i === lines - 1 && lines > 1 ? "55%" : "100%" }}
        />
      ))}
    </div>
  );
}

/**
 * The "nothing here" block, the same on every page: a title, at most one grey line and one small
 * action. `icon` is only kept so older calls still fit; it is not drawn.
 */
export function EmptyState({
  title,
  description,
  action,
  className = "",
}: {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`studio-anim-fade-in flex flex-col items-center justify-center px-6 py-16 text-center ${className}`}
    >
      <h3 className="text-[16px] font-medium leading-6 text-ink">{title}</h3>
      {description && (
        <p className="mt-2 max-w-[380px] text-[14px] leading-[1.5] text-ink-muted">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export type BadgeTone = "neutral" | "solid" | "outline" | "danger" | "success" | "overlay";

const TONE: Record<BadgeTone, string> = {
  neutral: "bg-raised text-ink",
  solid: "bg-ink text-canvas",
  outline: "border border-edge text-ink-muted",
  danger: "bg-danger text-white",
  success: "bg-success/20 text-success",
  // For badges on top of artwork.
  overlay: "bg-black/65 text-white backdrop-blur-sm",
};

export function Badge({
  tone = "neutral",
  icon,
  className = "",
  children,
}: {
  tone?: BadgeTone;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-semibold leading-none tabular-nums ${TONE[tone]} ${className}`}
    >
      {icon}
      {children}
    </span>
  );
}

/** "★ 8.8" on a dark pill, for the corner of a poster. */
export function RatingBadge({ value, className = "" }: { value: number; className?: string }) {
  return (
    <Badge
      tone="overlay"
      className={className}
      icon={<Star size={10} strokeWidth={0} fill="currentColor" aria-hidden />}
    >
      {value.toFixed(1)}
    </Badge>
  );
}

/** A count bubble for the corner of an icon. Hidden at zero. */
export function CountBadge({ count, className = "" }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      key={count}
      className={`studio-anim-badge pointer-events-none flex h-4 min-w-4 items-center justify-center rounded-full bg-raised px-1 text-[10px] font-semibold tabular-nums leading-none text-ink ring-2 ring-canvas ${className}`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** The thin white line along the bottom of a card or under the hero. `value` is 0 to 1. */
export function ProgressBar({
  value,
  className = "",
  label,
}: {
  value: number;
  className?: string;
  label?: string;
}) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={`studio-progress ${className}`}
    >
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}
