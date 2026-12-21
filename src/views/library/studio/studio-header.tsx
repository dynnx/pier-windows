import { BarChart3, Eye, MoreHorizontal } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import {
  IconButton,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  PageHeader,
  Popover,
  UnderlineTabs,
} from "@/components/studio";
import { useT } from "@/lib/i18n";
import type { Tab } from "../shared";

/**
 * The Studio Library header, on the shared PageHeader: "Library" with a grey title count, the
 * underline tabs and one ⋯ menu that keeps the old header buttons (tab chooser, featured banner,
 * stats).
 */
export function StudioLibraryHeader({
  tabs,
  shownIds,
  tab,
  onTab,
  hidden,
  onToggleTab,
  count,
  hero,
  onToggleHero,
  onStats,
}: {
  tabs: { id: Tab; label: string; icon: ReactNode }[];
  shownIds: ReadonlySet<Tab>;
  tab: Tab;
  onTab: (tab: Tab) => void;
  hidden: ReadonlySet<Tab>;
  onToggleTab: (tab: Tab) => void;
  count: number | null;
  hero: boolean;
  onToggleHero: () => void;
  onStats?: () => void;
}) {
  const t = useT();
  const moreRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <PageHeader
      inset={false}
      title={
        <span className="flex min-w-0 items-baseline gap-2.5">
          <span className="truncate">{t("Library")}</span>
          {count != null && count > 0 && (
            <span className="shrink-0 text-[14px] font-normal tracking-normal text-ink-subtle">
              {t("{n} titles", { n: count })}
            </span>
          )}
        </span>
      }
      actions={
        <>
          <IconButton
            ref={moreRef}
            label={t("More options")}
            aria-haspopup="menu"
            aria-expanded={open}
            icon={<MoreHorizontal size={18} strokeWidth={2} />}
            onClick={() => setOpen((v) => !v)}
          />
          <Popover anchorRef={moreRef} open={open} onClose={() => setOpen(false)} width={250}>
            <MenuItem
              icon={<Eye size={15} strokeWidth={2} />}
              label={t("Featured")}
              checked={hero}
              onSelect={onToggleHero}
            />
            {onStats && (
              <MenuItem
                icon={<BarChart3 size={15} strokeWidth={2} />}
                label={t("Stats")}
                onSelect={() => {
                  setOpen(false);
                  onStats();
                }}
              />
            )}
            <MenuSeparator />
            <MenuLabel>{t("Show tabs")}</MenuLabel>
            <div className="max-h-[300px] overflow-y-auto">
              {tabs
                .filter((entry) => entry.id !== "library")
                .map((entry) => (
                  <MenuItem
                    key={entry.id}
                    icon={entry.icon}
                    label={entry.label}
                    checked={!hidden.has(entry.id)}
                    onSelect={() => onToggleTab(entry.id)}
                  />
                ))}
            </div>
          </Popover>
        </>
      }
    >
      <UnderlineTabs
        label={t("Library")}
        value={tab}
        onChange={onTab}
        tabs={tabs
          .filter((entry) => shownIds.has(entry.id))
          .map((entry) => ({ id: entry.id, label: entry.label }))}
      />
    </PageHeader>
  );
}
