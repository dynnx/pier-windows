import { useId, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";
import { AnchoredMenu } from "@/components/anchored-menu";
import { ModalShell, useEscape, useModalExit } from "@/components/modal-shell";
import { useT } from "@/lib/i18n";

/** The dark rounded card every Studio menu, popover and context menu sits on (studio.css). */
export const surfaceClass = "studio-sheet text-ink";

/** A menu-like surface with Studio's look. Use inside Popover, or alone for a context menu. */
export function MenuSurface({
  children,
  className = "",
  label,
}: {
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <div
      role="menu"
      aria-label={label}
      className={`studio-anim-pop flex min-w-[180px] flex-col overflow-y-auto p-1 ${surfaceClass} ${className}`}
    >
      {children}
    </div>
  );
}

export function MenuItem({
  icon,
  label,
  hint,
  checked,
  danger = false,
  disabled = false,
  onSelect,
}: {
  icon?: ReactNode;
  label: ReactNode;
  /** Right-aligned grey text, for example a shortcut or a count. */
  hint?: ReactNode;
  /** Shows a check mark; makes the row a menuitemcheckbox. */
  checked?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role={checked === undefined ? "menuitem" : "menuitemcheckbox"}
      aria-checked={checked}
      disabled={disabled}
      onClick={onSelect}
      className={`flex h-9 w-full items-center gap-2.5 rounded-[var(--studio-radius-md)] px-2.5 text-start text-[13px] transition-colors duration-100 hover:bg-[var(--studio-hover)] focus-visible:bg-[var(--studio-hover)] focus-visible:outline-none disabled:pointer-events-none disabled:opacity-45 ${
        danger ? "text-danger" : "text-ink"
      }`}
    >
      {icon && <span className="grid w-4 shrink-0 place-items-center text-ink-muted">{icon}</span>}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {hint && <span className="shrink-0 text-[12px] text-ink-subtle">{hint}</span>}
      {checked && <Check size={14} strokeWidth={2.2} className="shrink-0" aria-hidden />}
    </button>
  );
}

export function MenuSeparator() {
  return <div role="separator" className="mx-1 my-1 h-px bg-edge" />;
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="px-2.5 pb-1 pt-2 text-[13px] font-medium text-ink-subtle">{children}</div>;
}

/**
 * Content anchored under (or over, when there is no room) another element. Closes on Escape, an
 * outside click and scrolling of the window. Children usually are a MenuSurface's contents.
 */
export function Popover({
  anchorRef,
  open,
  onClose,
  width,
  fitContent = false,
  align = "start",
  bare = false,
  className = "",
  children,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  width?: number;
  fitContent?: boolean;
  align?: "start" | "center";
  /** Skip the Studio surface, for content that draws its own. */
  bare?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <AnchoredMenu
      anchorRef={anchorRef}
      open={open}
      onClose={onClose}
      width={width}
      fitContent={fitContent}
      align={align}
    >
      {bare ? children : <MenuSurface className={className}>{children}</MenuSurface>}
    </AnchoredMenu>
  );
}

/**
 * A centered dialog with a title row, scrolling body and optional footer. Plays the shared
 * scale-and-fade entrance and exit. Unmount it after `onClose` runs.
 */
export function Dialog({
  open = true,
  onClose,
  title,
  description,
  footer,
  width = 560,
  dismissOnBackdrop = true,
  children,
}: {
  open?: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  width?: number;
  dismissOnBackdrop?: boolean;
  children?: ReactNode;
}) {
  const t = useT();
  const titleId = useId();
  const { closing, close } = useModalExit(onClose, open);
  if (!open) return null;
  return (
    <ModalShell
      closing={closing}
      onDismiss={close}
      width={width}
      labelledBy={title ? titleId : undefined}
      backdropClassName="bg-black/55"
      dismissOnBackdrop={dismissOnBackdrop}
    >
      <div className="flex min-h-0 flex-1 flex-col rounded-[var(--studio-radius-lg)] border border-edge bg-surface">
        {(title || description) && (
          <div className="flex items-start gap-3 px-6 pb-3 pt-5">
            <div className="min-w-0 flex-1">
              {title && (
                <h2
                  id={titleId}
                  data-studio-heading
                  className="text-[17px] font-semibold leading-6 text-ink"
                >
                  {title}
                </h2>
              )}
              {description && (
                <p className="mt-1 text-[13px] leading-5 text-ink-muted">{description}</p>
              )}
            </div>
            <button
              type="button"
              aria-label={t("common.close")}
              onClick={close}
              className="-me-2 grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink"
            >
              <X size={16} aria-hidden />
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-5">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-edge-soft px-6 py-4">
            {footer}
          </div>
        )}
      </div>
    </ModalShell>
  );
}

/**
 * A full-height panel that slides in beside the rail (`side="start"`) or from the right edge.
 * Used for notifications and side panels like the assistant.
 */
export function Drawer({
  open,
  onClose,
  side = "start",
  width = 360,
  offset = "var(--studio-rail-w)",
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  side?: "start" | "end";
  width?: number;
  /** Distance from the starting edge, so a start drawer sits next to the rail. */
  offset?: string;
  label?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEscape(onClose, open);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[210]" onMouseDown={onClose}>
      <div className="studio-anim-scrim absolute inset-0 bg-black/30" />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onMouseDown={(e) => e.stopPropagation()}
        className={`${side === "start" ? "studio-anim-drawer border-e" : "studio-anim-drawer-end border-s"} studio-glass absolute bottom-[var(--studio-dock-h,0px)] top-0 flex flex-col border-edge bg-surface shadow-[var(--studio-shadow-panel)]`}
        style={{
          width: `min(${width}px, 100vw)`,
          ...(side === "start" ? { insetInlineStart: offset } : { insetInlineEnd: 0 }),
        }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
