import { useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, SlidersHorizontal } from "lucide-react";
import type { CalendarItem } from "@/lib/calendar";
import { Poster, usePosterChain } from "@/components/poster";
import {
  Button,
  Chip,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  Popover,
  SegmentedPills,
  Skeleton,
  staggerStyle,
} from "@/components/studio";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { AiringCountdown } from "./airing-countdown";
import { CalendarChip } from "./calendar-chip";
import type { Cell } from "./types";
import {
  CALENDAR_POSTER_SIZES,
  formatDateLong,
  isUpcoming,
  orderedWeekdayNames,
  splitCalendarName,
} from "./utils";

export type StudioCalendarMode = "week" | "month" | "agenda";

/** The rows of seven days in a month grid. */
export function weeksOf(cells: Cell[]): Cell[][] {
  const out: Cell[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    const row = cells.slice(i, i + 7);
    // buildMonthCells always returns six rows; drop trailing rows that sit wholly in the next month.
    if (row.some((c) => c.inMonth)) out.push(row);
  }
  return out;
}

/** Short IANA zone name for "Times in …", for example "EST" or "GMT+2". */
export function shortTimeZone(locale?: string): string {
  try {
    const parts = new Intl.DateTimeFormat(locale, { timeZoneName: "short" }).formatToParts(
      new Date(),
    );
    return parts.find((p) => p.type === "timeZoneName")?.value ?? "";
  } catch {
    return "";
  }
}

function shortDate(d: Date): string {
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** "Dec 13 – 19" style range for a week row. */
export function weekRangeLabel(week: Cell[]): string {
  const first = week[0]?.date;
  const last = week[week.length - 1]?.date;
  if (!first || !last) return "";
  if (first.getMonth() === last.getMonth()) return `${shortDate(first)} – ${last.getDate()}`;
  return `${shortDate(first)} – ${shortDate(last)}`;
}

/** The period switcher on the right of the page title: ‹ label › and Today. */
export function StudioPeriodNav({
  label,
  onPrev,
  onNext,
  onToday,
  prevLabel,
  nextLabel,
}: {
  label: ReactNode;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  prevLabel: string;
  nextLabel: string;
}) {
  const t = useT();
  const arrow =
    "grid h-8 w-8 place-items-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-[var(--studio-hover)] hover:text-ink";
  return (
    <div className="flex items-center gap-1">
      <button type="button" onClick={onPrev} aria-label={prevLabel} className={arrow}>
        <ChevronLeft size={17} strokeWidth={1.9} className="dir-icon" aria-hidden />
      </button>
      <span
        key={String(label)}
        aria-live="polite"
        className="studio-anim-fade-in min-w-[150px] px-1 text-center text-[13.5px] font-medium tabular-nums text-ink"
      >
        {label}
      </span>
      <button type="button" onClick={onNext} aria-label={nextLabel} className={arrow}>
        <ChevronRight size={17} strokeWidth={1.9} className="dir-icon" aria-hidden />
      </button>
      <Button variant="secondary" size="sm" onClick={onToday} className="ms-2">
        {t("Today")}
      </Button>
    </div>
  );
}

/** Week · Month · Agenda pills. */
export function StudioModePills({
  value,
  onChange,
}: {
  value: StudioCalendarMode;
  onChange: (mode: StudioCalendarMode) => void;
}) {
  const t = useT();
  return (
    <SegmentedPills
      size="sm"
      label={t("Calendar view")}
      value={value}
      onChange={onChange}
      options={[
        { id: "week", label: t("Week") },
        { id: "month", label: t("Month") },
        { id: "agenda", label: t("Agenda") },
      ]}
    />
  );
}

/**
 * The "View options" chip: week start and poster size, which the old look showed as loose
 * toggles in the header.
 */
export function StudioViewOptions({ showPosterSize }: { showPosterSize: boolean }) {
  const t = useT();
  const { settings, update } = useSettings();
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <span ref={anchor} className="inline-flex">
      <Chip
        icon={<SlidersHorizontal size={14} strokeWidth={1.9} aria-hidden />}
        label={t("View options")}
        menu
        onClick={() => setOpen((o) => !o)}
      />
      <Popover anchorRef={anchor} open={open} onClose={() => setOpen(false)} width={240}>
        <MenuItem
          label={t("Start week on Monday")}
          checked={settings.weekStartsMonday}
          onSelect={() => update({ weekStartsMonday: !settings.weekStartsMonday })}
        />
        {showPosterSize && (
          <>
            <MenuSeparator />
            <MenuLabel>{t("Poster size")}</MenuLabel>
            {CALENDAR_POSTER_SIZES.map(({ value, label }) => (
              <MenuItem
                key={value}
                label={t(label)}
                checked={settings.calendarPosterSize === value}
                onSelect={() => update({ calendarPosterSize: value })}
              />
            ))}
          </>
        )}
      </Popover>
    </span>
  );
}

/** One release in a week column or the agenda: small poster, title, episode line, time. */
function StudioReleaseRow({
  item,
  onOpen,
  hideTypeTag,
  wide = false,
}: {
  item: CalendarItem;
  onOpen: (item: CalendarItem) => void;
  hideTypeTag: boolean;
  wide?: boolean;
}) {
  const t = useT();
  const { settings } = useSettings();
  const large = settings.calendarPosterSize === "large";
  const poster = usePosterChain(
    settings.rpdbKey,
    item.id,
    item.poster ?? undefined,
    item.type === "tv" ? "series" : "movie",
  );
  const { title, detail } = item.kind
    ? { title: item.name, detail: item.detail ?? "" }
    : splitCalendarName(item.name);
  const kind =
    item.kind === "game"
      ? t("Game")
      : item.isAnime
        ? t("Anime")
        : item.type === "movie"
          ? t("Movie")
          : t("TV");
  const meta = [item.kind === "game" || (!hideTypeTag && !detail) ? kind : null, detail]
    .filter(Boolean)
    .join(" · ");
  return (
    <button
      type="button"
      data-tv-nav-cell=""
      onClick={() => onOpen(item)}
      className={`group flex w-full min-w-0 items-start gap-2.5 rounded-[var(--studio-radius-md)] p-1.5 text-start transition-colors duration-150 hover:bg-[var(--studio-hover)] focus-visible:bg-[var(--studio-hover)] focus-visible:outline-none ${
        wide ? "items-center gap-3.5 px-3 py-2.5" : ""
      }`}
    >
      <div
        className={`shrink-0 overflow-hidden rounded-[var(--studio-radius-xs)] bg-elevated transition-transform duration-150 group-hover:-translate-y-px ${
          large || wide ? "h-[60px] w-10" : "h-[54px] w-9"
        }`}
      >
        <Poster
          src={poster.src}
          onError={poster.onError}
          seed={item.id}
          ratio="portrait"
          className="h-full w-full"
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
        <span className="line-clamp-2 text-[13px] font-medium leading-[1.3] text-ink">{title}</span>
        {meta && (
          <span className="line-clamp-3 text-[12.5px] leading-[1.35] text-ink-muted">{meta}</span>
        )}
        {!wide && item.releaseTime && (
          <span className="text-[12px] leading-4 text-ink-subtle tabular-nums">
            {item.releaseTime}
            {isUpcoming(item) && <AiringCountdown atMs={item.releaseAtMs!} />}
          </span>
        )}
      </div>
      {wide && item.releaseTime && (
        <span className="shrink-0 text-[12.5px] tabular-nums text-ink-muted">
          {item.releaseTime}
          {isUpcoming(item) && <AiringCountdown atMs={item.releaseAtMs!} />}
        </span>
      )}
    </button>
  );
}

function dayLabel(cell: Cell, todayISO: string, t: ReturnType<typeof useT>, weekday: string) {
  return cell.iso === todayISO ? t("Today") : t(weekday);
}

/** Seven columns, one per day, each a quiet card listing that day's releases. */
export function StudioWeekColumns({
  week,
  grouped,
  todayISO,
  weekStartsMonday,
  onOpenItem,
  hideTypeTag,
}: {
  week: Cell[];
  grouped: Map<string, CalendarItem[]>;
  todayISO: string;
  weekStartsMonday: boolean;
  onOpenItem: (item: CalendarItem) => void;
  hideTypeTag: boolean;
}) {
  const t = useT();
  const weekdays = orderedWeekdayNames(weekStartsMonday);
  return (
    <div
      key={week[0]?.iso}
      data-tv-nav-zone=""
      className="studio-stagger grid min-w-[900px] grid-cols-7 divide-x divide-edge-soft"
    >
      {week.map((cell, i) => {
        const items = grouped.get(cell.iso) ?? [];
        const isToday = cell.iso === todayISO;
        return (
          <section
            key={cell.iso}
            style={staggerStyle(i)}
            aria-label={formatDateLong(cell.iso)}
            className={`flex min-h-[420px] min-w-0 flex-col px-2 pb-3 pt-1 first:ps-0 last:pe-0 ${
              cell.inMonth ? "" : "opacity-45"
            }`}
          >
            <header className="mb-2 flex items-baseline justify-between px-1.5">
              <span
                className={`text-[13px] font-medium ${isToday ? "text-ink" : "text-ink-muted"}`}
              >
                {dayLabel(cell, todayISO, t, weekdays[i])}
              </span>
              <span className="text-[12px] tabular-nums text-ink-subtle">
                {shortDate(cell.date)}
              </span>
            </header>
            {items.length === 0 ? (
              <p className="px-1.5 pt-1 text-[12px] text-ink-subtle">{t("Nothing scheduled")}</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {items.map((item) => (
                  <StudioReleaseRow
                    key={item.id}
                    item={item}
                    onOpen={onOpenItem}
                    hideTypeTag={hideTypeTag}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** The month as flat day tiles. Same data and "+n more" day sheet as the old grid. */
export function StudioMonthGrid({
  cells,
  grouped,
  todayISO,
  weekStartsMonday,
  onOpenItem,
  onOpenDay,
  hideTypeTag,
}: {
  cells: Cell[];
  grouped: Map<string, CalendarItem[]>;
  todayISO: string;
  weekStartsMonday: boolean;
  onOpenItem: (item: CalendarItem) => void;
  onOpenDay: (iso: string) => void;
  hideTypeTag: boolean;
}) {
  const t = useT();
  const cap = 2;
  const weekdays = orderedWeekdayNames(weekStartsMonday);
  return (
    <div className="studio-anim-fade-in flex min-w-[900px] flex-col gap-2">
      <div className="grid grid-cols-7 gap-2">
        {weekdays.map((d) => (
          <div key={d} className="px-2 text-[12px] font-medium text-ink-subtle">
            {t(d)}
          </div>
        ))}
      </div>
      <div data-tv-nav-zone="" className="grid grid-cols-7 gap-2">
        {cells.map((cell) => {
          const events = grouped.get(cell.iso) ?? [];
          const isToday = cell.iso === todayISO;
          return (
            <div
              key={cell.iso}
              className={`flex min-h-[132px] flex-col gap-1.5 rounded-[var(--studio-radius-lg)] p-2 ${
                cell.inMonth ? "bg-surface" : "bg-surface/40 opacity-50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`grid h-6 min-w-6 place-items-center rounded-full px-1 text-[12.5px] font-medium tabular-nums ${
                    isToday
                      ? "bg-[var(--studio-primary-bg)] text-[var(--studio-primary-ink)]"
                      : cell.inMonth
                        ? "text-ink-muted"
                        : "text-ink-subtle"
                  }`}
                >
                  {cell.date.getDate()}
                </span>
                {events.length > 0 && (
                  <span className="text-[11px] tabular-nums text-ink-subtle">{events.length}</span>
                )}
              </div>
              <div className="flex min-h-0 flex-col gap-1">
                {events.slice(0, cap).map((item) => (
                  <CalendarChip
                    key={item.id}
                    item={item}
                    onOpen={onOpenItem}
                    hideTypeTag={hideTypeTag}
                  />
                ))}
                {events.length > cap && (
                  <button
                    type="button"
                    onClick={() => onOpenDay(cell.iso)}
                    className="self-start rounded-full px-1.5 py-0.5 text-start text-[11.5px] text-ink-subtle transition-colors hover:bg-[var(--studio-hover)] hover:text-ink"
                  >
                    {t("+{n} more", { n: events.length - cap })}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Every day of the month that has releases, as a dated list. */
export function StudioAgenda({
  cells,
  grouped,
  todayISO,
  onOpenItem,
  hideTypeTag,
}: {
  cells: Cell[];
  grouped: Map<string, CalendarItem[]>;
  todayISO: string;
  onOpenItem: (item: CalendarItem) => void;
  hideTypeTag: boolean;
}) {
  const t = useT();
  const days = useMemo(
    () => cells.filter((c) => c.inMonth && (grouped.get(c.iso)?.length ?? 0) > 0),
    [cells, grouped],
  );
  if (days.length === 0) {
    return <p className="py-16 text-center text-[13px] text-ink-muted">{t("Nothing scheduled")}</p>;
  }
  return (
    <div className="studio-stagger mx-auto flex max-w-[880px] flex-col gap-8">
      {days.map((cell, i) => {
        const items = grouped.get(cell.iso) ?? [];
        const isToday = cell.iso === todayISO;
        return (
          <section key={cell.iso} style={staggerStyle(i)} aria-label={formatDateLong(cell.iso)}>
            <h2 className="mb-2.5 flex items-baseline gap-2 px-1">
              <span className="text-[15px] font-semibold text-ink">
                {isToday
                  ? t("Today")
                  : cell.date.toLocaleDateString(undefined, { weekday: "long" })}
              </span>
              <span className="text-[12.5px] text-ink-muted">{shortDate(cell.date)}</span>
              <span className="ms-auto text-[12px] tabular-nums text-ink-subtle">
                {items.length}
              </span>
            </h2>
            <div
              data-tv-nav-zone=""
              className="flex flex-col divide-y divide-edge-soft border-t border-edge-soft"
            >
              {items.map((item) => (
                <StudioReleaseRow
                  key={item.id}
                  item={item}
                  onOpen={onOpenItem}
                  hideTypeTag={hideTypeTag}
                  wide
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** Loading placeholder shaped like the week columns. */
export function StudioWeekSkeleton() {
  const rows = [5, 3, 6, 4, 5, 2, 4];
  return (
    <div aria-hidden className="grid min-w-[900px] grid-cols-7 divide-x divide-edge-soft">
      {rows.map((n, i) => (
        <div
          key={i}
          className="flex min-h-[420px] flex-col gap-4 px-3.5 pb-3 pt-1 first:ps-0 last:pe-0"
        >
          <div className="flex justify-between">
            <Skeleton className="h-3 w-12" rounded="sm" />
            <Skeleton className="h-3 w-10" rounded="sm" />
          </div>
          {Array.from({ length: n }).map((_, j) => (
            <div key={j} className="flex gap-2.5">
              <Skeleton className="h-[54px] w-9 shrink-0" rounded="sm" />
              <div className="flex flex-1 flex-col gap-1.5 pt-1">
                <Skeleton className="h-3 w-4/5" rounded="sm" />
                <Skeleton className="h-2.5 w-1/2" rounded="sm" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
