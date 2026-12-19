import { Globe, Layers, Loader2 } from "lucide-react";
import { useState } from "react";
import { CoverImg } from "@/components/cover-img";
import { useT } from "@/lib/i18n";
import { coverage, readableChapters, type SourceRow } from "@/lib/manga/source-match";
import { knownMangaSources, sourceIconUrl } from "@/lib/manga/sources";
import { ALL_SOURCES } from "@/lib/manga/title-sources";
import { sourceFailureLine } from "../source-words";

function Icon({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <Globe size={18} className="shrink-0 text-ink-subtle" />;
  return (
    <CoverImg
      src={src}
      alt=""
      className="h-[18px] w-[18px] shrink-0 rounded-[4px] object-cover"
      onError={() => setFailed(true)}
    />
  );
}

const RANK = { found: 0, looking: 1, failed: 2, missing: 3 } as const;

/** Which source the chapters come from, what each of them has, and what is wrong with the rest. */
export function SourcePicker({
  rows,
  selected,
  language,
  onSelect,
  onRetry,
}: {
  rows: SourceRow[];
  selected: string | null;
  language: string;
  onSelect: (id: string) => void;
  onRetry: (id: string) => void;
}) {
  const t = useT();
  const sources = knownMangaSources();
  const sorted = rows
    .filter((row) => row.state.kind !== "failed")
    .sort((a, b) => RANK[a.state.kind] - RANK[b.state.kind]);
  const failed = rows.flatMap((row) =>
    row.state.kind === "failed" ? [{ ...row, why: row.state.why }] : [],
  );
  const status = (row: SourceRow) => {
    if (row.state.kind === "looking") return t("Looking…");
    if (row.state.kind === "missing") return t("Doesn't have it");
    if (row.state.kind === "failed") return "";
    const { count, latest } = coverage(readableChapters(row.state.chapters, language));
    return latest > 0
      ? t("{n} chapters · up to {latest}", { n: count, latest })
      : t("{n} chapters", { n: count });
  };
  const tile = (on: boolean) =>
    `flex min-w-[180px] items-center gap-2.5 rounded-xl border px-3.5 py-2 text-start transition-colors ${
      on
        ? "border-accent/70 bg-accent/10"
        : "border-edge-soft bg-surface/60 enabled:hover:border-edge enabled:hover:bg-elevated/60 disabled:opacity-50"
    }`;
  const found = rows.filter((row) => row.state.kind === "found").length;

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={t("Sources")} className="flex flex-wrap gap-2 empty:hidden">
        {sorted.map((row) => {
          const source = sources.find((one) => one.id === row.id);
          return (
            <button
              key={row.id}
              type="button"
              aria-pressed={selected === row.id}
              disabled={row.state.kind === "looking" || row.state.kind === "missing"}
              onClick={() => onSelect(row.id)}
              className={tile(selected === row.id)}
            >
              {row.state.kind === "looking" ? (
                <Loader2
                  size={18}
                  className="shrink-0 animate-spin text-ink-subtle motion-reduce:animate-none"
                />
              ) : (
                <Icon src={source ? sourceIconUrl(source) : undefined} />
              )}
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-[13.5px] font-semibold text-ink">{row.name}</span>
                <span className="truncate text-[12px] tabular-nums text-ink-subtle">
                  {status(row)}
                </span>
              </span>
            </button>
          );
        })}
        {found > 1 && (
          <button
            type="button"
            aria-pressed={selected === ALL_SOURCES}
            onClick={() => onSelect(ALL_SOURCES)}
            className={tile(selected === ALL_SOURCES)}
          >
            <Layers size={18} className="shrink-0 text-ink-subtle" />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-[13.5px] font-semibold text-ink">
                {t("All sources")}
              </span>
              <span className="truncate text-[12px] text-ink-subtle">
                {t("Every copy of each chapter")}
              </span>
            </span>
          </button>
        )}
      </div>
      {failed.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {failed.map((row) => (
            <li key={row.id} className="text-[15px] leading-relaxed text-ink-muted">
              {sourceFailureLine(t, row.name, row.why)}{" "}
              <button
                type="button"
                onClick={() => onRetry(row.id)}
                className="font-semibold text-ink underline decoration-edge underline-offset-4 transition-colors hover:decoration-ink"
              >
                {t("Try again")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
