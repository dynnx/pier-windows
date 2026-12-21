import { forwardRef, type ReactNode, type Ref } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useT } from "@/lib/i18n";

/**
 * The top of a Studio page: the title, an optional grey line under it, actions on the right
 * and an optional row below (tabs or filters). `sticky` keeps it pinned while the page scrolls.
 * It plays the one page entrance (`studio-page-enter`), which starts again each time a parked
 * page is shown.
 */
export function PageHeader({
  title,
  subtitle,
  actions,
  children,
  sticky = false,
  inset = true,
  as: Tag = "header",
  titleRef,
  focusableTitle = false,
  titleClassName = "",
  className = "",
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** A row under the title, for example UnderlineTabs. */
  children?: ReactNode;
  sticky?: boolean;
  /** Adds the page padding. Off for a page whose own column is already padded. */
  inset?: boolean;
  /** "div" when it sits inside another header. */
  as?: "header" | "div";
  titleRef?: Ref<HTMLHeadingElement>;
  /** Makes the title a focus target (tabIndex -1) for pages that move focus to it. */
  focusableTitle?: boolean;
  titleClassName?: string;
  className?: string;
}) {
  return (
    <Tag
      data-studio-page-header=""
      className={`studio-page-enter ${sticky ? "sticky top-0 z-20 bg-canvas/95 backdrop-blur-md" : ""} ${inset ? "px-[var(--studio-page-x)] pt-[var(--studio-page-top)]" : ""} ${className}`}
    >
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1
            ref={titleRef}
            tabIndex={focusableTitle ? -1 : undefined}
            data-studio-heading="page"
            className={`truncate text-[length:var(--studio-text-title)] font-semibold leading-8 tracking-[-0.01em] text-ink outline-none ${titleClassName}`}
          >
            {title}
          </h1>
          {subtitle && <p className="mt-0.5 text-[13px] leading-5 text-ink-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-5">{children}</div>}
    </Tag>
  );
}

/** "Continue watching" style heading for a row, with optional ‹ › arrows and a right action. */
export function SectionHeader({
  title,
  subtitle,
  action,
  onPrev,
  onNext,
  canPrev = true,
  canNext = true,
  className = "",
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  onPrev?: () => void;
  onNext?: () => void;
  canPrev?: boolean;
  canNext?: boolean;
  className?: string;
}) {
  const t = useT();
  return (
    <div data-studio-section-header="" className={`mb-3.5 flex items-end gap-3 ${className}`}>
      <div className="min-w-0 flex-1">
        <h2
          data-studio-heading="section"
          className="truncate text-[length:var(--studio-text-section)] font-semibold leading-6 text-ink"
        >
          {title}
        </h2>
        {subtitle && <p className="text-[12.5px] leading-5 text-ink-muted">{subtitle}</p>}
      </div>
      {action}
      {(onPrev || onNext) && (
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label={t("common.previous")}
            disabled={!canPrev}
            onClick={onPrev}
            className="grid h-7 w-7 place-items-center rounded-full text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink disabled:pointer-events-none disabled:opacity-30"
          >
            <ChevronLeft size={17} className="dir-icon" aria-hidden />
          </button>
          <button
            type="button"
            aria-label={t("common.next")}
            disabled={!canNext}
            onClick={onNext}
            className="grid h-7 w-7 place-items-center rounded-full text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink disabled:pointer-events-none disabled:opacity-30"
          >
            <ChevronRight size={17} className="dir-icon" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * A dark pill search box. Marked for the focus engine as a text field, so remote focus does not
 * start typing until the user activates it.
 */
export const SearchField = forwardRef<
  HTMLInputElement,
  {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    onSubmit?: (value: string) => void;
    size?: "sm" | "md";
    autoFocus?: boolean;
    className?: string;
    label?: string;
  }
>(function SearchField(
  { value, onChange, placeholder, onSubmit, size = "md", autoFocus, className = "", label },
  ref,
) {
  const t = useT();
  const text = placeholder ?? t("common.search");
  return (
    <label
      data-search-box=""
      className={`group flex items-center gap-2 rounded-full bg-elevated px-3.5 text-ink-muted transition-colors focus-within:bg-raised focus-within:text-ink hover:bg-raised ${
        size === "sm" ? "h-8" : "h-9"
      } ${className}`}
    >
      <Search size={15} strokeWidth={1.9} aria-hidden className="shrink-0" />
      <input
        ref={ref}
        type="search"
        value={value}
        autoFocus={autoFocus}
        data-tv-text-field=""
        aria-label={label ?? text}
        placeholder={text}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSubmit?.(value);
          if (e.key === "Escape" && value) {
            e.stopPropagation();
            onChange("");
          }
        }}
        className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-subtle [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label={t("Clear search")}
          onClick={() => onChange("")}
          className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-ink-subtle hover:text-ink"
        >
          <X size={13} aria-hidden />
        </button>
      )}
    </label>
  );
});

const LETTERS = ["#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

/**
 * The A–Z column on the right edge of a long sorted grid. Letters with no titles are dimmed and
 * skipped. Dragging across it jumps continuously.
 */
export function LetterScrubber({
  letters = LETTERS,
  available,
  active,
  onPick,
  className = "",
}: {
  letters?: string[];
  /** Letters that have at least one title. All are enabled when omitted. */
  available?: ReadonlySet<string>;
  active?: string | null;
  onPick: (letter: string) => void;
  className?: string;
}) {
  const t = useT();
  const pickAt = (y: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const i = Math.floor(((y - r.top) / r.height) * letters.length);
    const letter = letters[Math.max(0, Math.min(letters.length - 1, i))];
    if (!available || available.has(letter)) onPick(letter);
  };
  return (
    <nav
      aria-label={t("Jump to letter")}
      data-tv-skip=""
      className={`flex select-none flex-col items-center py-1 ${className}`}
      onPointerDown={(e) => {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        pickAt(e.clientY, e.currentTarget);
      }}
      onPointerMove={(e) => {
        if (e.buttons === 1) pickAt(e.clientY, e.currentTarget);
      }}
    >
      {letters.map((letter) => {
        const enabled = !available || available.has(letter);
        return (
          <button
            key={letter}
            type="button"
            tabIndex={-1}
            disabled={!enabled}
            aria-current={active === letter || undefined}
            className={`grid h-[22px] w-6 place-items-center rounded text-[11px] font-medium leading-none transition-colors ${
              active === letter
                ? "text-ink"
                : enabled
                  ? "text-ink-subtle hover:text-ink"
                  : "text-ink-subtle/35"
            }`}
          >
            {letter}
          </button>
        );
      })}
    </nav>
  );
}
