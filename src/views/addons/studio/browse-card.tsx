import { useState, type ReactNode } from "react";
import { Check, Languages, Plus, Star, TrendingUp } from "lucide-react";
import { Button } from "@/components/studio";
import { useT } from "@/lib/i18n";
import { Spinner } from "@/views/plugins/studio/shared";

/** The same grid for Installed and Browse, so finding an add-on looks like having one. */
export const CARD_GRID = "grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(256px,1fr))]";

export const CHIP =
  "inline-flex max-w-full items-center gap-1 rounded-full bg-raised/80 px-2.5 py-[3px] text-[12px] font-medium leading-4 text-ink-muted";

/** Small labels over the cover art. They sit on a picture, so they keep their own dark glass. */
export const GLASS =
  "inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-[3px] text-[12px] font-semibold leading-4 text-white tabular-nums ring-1 ring-inset ring-white/10 backdrop-blur-md";

/**
 * The art across the top of a card: the add-on's own background when it has one, otherwise its
 * logo blown up and blurred into a wash of its colours. It fades into the card underneath.
 */
function CardCover({
  art,
  glow,
  seed,
  dim,
}: {
  art?: string;
  glow?: string;
  seed: string;
  dim?: boolean;
}) {
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const cover = art && !broken.has(art) ? art : undefined;
  const wash = !cover && glow && !broken.has(glow) ? glow : undefined;
  const failed = (src: string) => () => setBroken((now) => new Set(now).add(src));
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-x-0 top-0 -z-10 h-[104px] overflow-hidden transition-[filter,opacity] duration-300 ${dim ? "opacity-50 grayscale" : ""}`}
    >
      {cover ? (
        <img
          src={cover}
          alt=""
          loading="lazy"
          decoding="async"
          onError={failed(cover)}
          className="h-full w-full object-cover opacity-70 transition-transform duration-700 ease-out group-hover:scale-[1.06] motion-reduce:transition-none"
        />
      ) : wash ? (
        <img
          src={wash}
          alt=""
          loading="lazy"
          decoding="async"
          onError={failed(wash)}
          className="h-full w-full scale-[2.4] object-cover opacity-50 blur-2xl saturate-150"
        />
      ) : null}
      {!cover && (
        // Under the wash, and alone when there is none: two soft lights in colours of its own.
        <div
          className={`absolute inset-0 -z-10 ${wash ? "opacity-60" : ""}`}
          style={{ background: tint(seed) }}
        />
      )}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_0%,color-mix(in_srgb,var(--card)_55%,transparent)_55%,var(--card)_100%)]" />
    </div>
  );
}

/** The same name always gets the same colours. */
export function tint(seed: string): string {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  const hue = Math.abs(hash) % 360;
  return [
    `radial-gradient(90% 140% at 12% 0%, oklch(0.58 0.14 ${hue} / 0.7), transparent 70%)`,
    `radial-gradient(70% 120% at 95% 10%, oklch(0.52 0.13 ${(hue + 70) % 360} / 0.5), transparent 65%)`,
  ].join(", ");
}

/** The card itself: art on top, a lift and a deeper shadow under the pointer. */
export function CardShell({
  seed,
  art,
  glow,
  dim = false,
  badges,
  busy = false,
  still = false,
  className = "",
  children,
}: {
  /** What the colours are picked from: its name. */
  seed: string;
  art?: string;
  glow?: string;
  dim?: boolean;
  badges?: ReactNode;
  busy?: boolean;
  /** No lift under the pointer: for a card opened wide, where moving would only distract. */
  still?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <li
      className={`group relative isolate flex min-h-[248px] flex-col overflow-hidden rounded-[18px] bg-[var(--card)] px-4 pb-4 ring-1 ring-inset ring-edge-soft transition-[transform,box-shadow] duration-300 ease-out [--card:var(--color-surface)] focus-within:ring-edge motion-reduce:transition-none ${still ? "ring-edge" : "hover:-translate-y-[3px] hover:shadow-[0_24px_48px_-24px_rgba(0,0,0,0.8)] hover:ring-edge hover:[--card:var(--color-elevated)] motion-reduce:hover:translate-y-0"} ${className}`}
      style={{ contentVisibility: "auto", containIntrinsicSize: "auto 248px" }}
      aria-busy={busy || undefined}
    >
      <CardCover art={art} glow={glow} seed={seed} dim={dim} />
      {badges && <span className="absolute end-3 top-3 flex gap-1.5">{badges}</span>}
      {children}
    </li>
  );
}

/** The add-on's logo on a raised tile that overlaps the art. */
export function LogoTile({ children, dim = false }: { children: ReactNode; dim?: boolean }) {
  return (
    <span
      className={`mt-[60px] grid h-14 w-14 shrink-0 place-items-center rounded-[16px] bg-[color-mix(in_srgb,var(--color-elevated)_85%,transparent)] shadow-[0_10px_24px_-10px_rgba(0,0,0,0.7)] ring-1 ring-inset ring-white/10 backdrop-blur-md transition-opacity ${dim ? "opacity-50" : ""}`}
    >
      {children}
    </span>
  );
}

/** A section of Browse: an icon, its name, how many there are and a line on where they come from. */
export function SectionTitle({
  icon,
  title,
  count,
  subtitle,
  action,
}: {
  icon: ReactNode;
  title: ReactNode;
  count?: number;
  subtitle?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3.5">
      <span
        aria-hidden
        className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[linear-gradient(145deg,var(--color-raised),var(--color-surface))] text-ink ring-1 ring-inset ring-edge-soft [&>svg]:size-5"
      >
        {icon}
      </span>
      <span className="me-auto flex min-w-0 flex-col">
        <h2 className="text-[20px] font-semibold leading-7 text-ink">
          {title}
          {count != null && (
            <span className="ms-2 text-[15px] font-normal tabular-nums text-ink-subtle">
              {count.toLocaleString()}
            </span>
          )}
        </h2>
        {subtitle && <span className="text-[14px] leading-5 text-ink-subtle">{subtitle}</span>}
      </span>
      {action}
    </div>
  );
}

export type BrowseCardProps = {
  icon: ReactNode;
  /** A wide picture for the top of the card. */
  art?: string;
  /** The logo's address, for the soft wash of colour when there is no picture. */
  glow?: string;
  name: string;
  /** Who made it, or where it is from. */
  by?: string;
  about?: string;
  /** Already put into words. */
  language?: string;
  chips?: string[];
  stars?: number;
  /** A badge beside the stars, such as "+12" or "New". */
  badge?: string;
  /** Bottom left: the family it belongs to. */
  family: string;
  added: boolean;
  working?: boolean;
  blocked?: boolean;
  error?: string;
  note?: string;
  onOpen?: () => void;
  onAdd?: () => void;
  addLabel?: string;
};

export function BrowseCard({
  icon,
  art,
  glow,
  name,
  by,
  about,
  language,
  chips = [],
  stars,
  badge,
  family,
  added,
  working = false,
  blocked = false,
  error,
  note,
  onOpen,
  onAdd,
  addLabel,
}: BrowseCardProps) {
  const t = useT();
  const message = error ?? note;
  const head = (
    <>
      <LogoTile>{icon}</LogoTile>
      <span className="mt-3 truncate text-[16px] font-semibold leading-6 text-ink">{name}</span>
      {by && <span className="truncate text-[13px] leading-5 text-ink-subtle">{by}</span>}
    </>
  );
  return (
    <CardShell
      seed={name}
      art={art}
      glow={glow}
      busy={working}
      badges={
        (!!stars || badge) && (
          <>
            {badge && (
              <span className={GLASS}>
                {/* Stars gained lately: the arrow says which way. */}
                {badge.startsWith("+") && (
                  <TrendingUp size={11} aria-hidden className="text-emerald-300" />
                )}
                {badge}
              </span>
            )}
            {!!stars && (
              <span className={GLASS}>
                <Star size={11} fill="currentColor" aria-hidden className="text-amber-300" />
                {stars.toLocaleString()}
              </span>
            )}
          </>
        )
      }
    >
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className="-mx-1 flex min-w-0 flex-col items-start rounded-[var(--studio-radius-md)] px-1 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
        >
          {head}
        </button>
      ) : (
        <div className="flex min-w-0 flex-col items-start">{head}</div>
      )}
      {about && (
        <p className="mt-2 line-clamp-2 text-[13px] leading-[19px] text-ink-muted">{about}</p>
      )}
      {(language || chips.length > 0) && (
        <span className="mt-3 flex flex-wrap gap-1.5">
          {language && (
            <span className={CHIP}>
              <Languages size={12} aria-hidden className="shrink-0" />
              <span className="truncate">{language}</span>
            </span>
          )}
          {chips.slice(0, 3).map((chip) => (
            <span key={chip} className={CHIP}>
              <span className="truncate">{chip}</span>
            </span>
          ))}
        </span>
      )}
      {message && (
        <span
          role={error ? "alert" : undefined}
          className={`mt-2.5 text-[13px] leading-[18px] ${error ? "text-danger" : "text-ink-subtle"}`}
        >
          {message}
        </span>
      )}
      <span className="mt-auto flex items-center gap-2 pt-4">
        <span className="me-auto truncate text-[13px] font-medium text-ink-subtle">{family}</span>
        {added ? (
          <span className="inline-flex items-center gap-1 px-2 text-[13px] font-medium text-ink-muted">
            <Check size={14} aria-hidden />
            {t("Added")}
          </span>
        ) : (
          onAdd && (
            <Button
              disabled={blocked}
              icon={working ? <Spinner size={14} /> : <Plus size={14} aria-hidden />}
              aria-label={addLabel}
              onClick={onAdd}
              // The card under the pointer offers its one action in the main colour.
              className="group-hover:bg-[var(--studio-primary-bg)] group-hover:text-[var(--studio-primary-ink)] group-focus-within:bg-[var(--studio-primary-bg)] group-focus-within:text-[var(--studio-primary-ink)]"
            >
              {t("Add")}
            </Button>
          )
        )}
      </span>
    </CardShell>
  );
}

/** Grey cards while the first page comes in. */
export function CardSkeletons({ count = 8 }: { count?: number }) {
  return (
    <ul className={CARD_GRID} aria-hidden>
      {Array.from({ length: count }, (_, index) => (
        <li
          key={index}
          className="h-[248px] animate-pulse rounded-[18px] bg-surface ring-1 ring-inset ring-edge-soft motion-reduce:animate-none"
        />
      ))}
    </ul>
  );
}
