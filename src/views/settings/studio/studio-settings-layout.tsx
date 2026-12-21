import type { ReactNode, RefObject } from "react";
import { PageHeader, UnderlineTabs } from "@/components/studio";
import { useT } from "@/lib/i18n";
import { harborServer } from "@/lib/server/info";
import { useSettings } from "@/lib/settings";
import { PAGE_LABELS } from "../settings-sidebar";
import type { SectionId } from "../shared";
import type { SubTabReg } from "../sub-tabs";
import { useSavedHint } from "./saved-hint";
import { StudioSettingsNav, studioSectionLabel } from "./studio-settings-nav";

const NATIVE = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** The same tab filter the classic sidebar applies, so both looks offer the same pages. */
function visibleTabs(
  section: SectionId,
  reg: NonNullable<SubTabReg>,
  accountProvider: string | undefined,
  relayUrl: string | undefined,
) {
  if (
    (!NATIVE && (section === "mpv" || section === "shaders")) ||
    (!NATIVE && section === "plugins" && !harborServer()) ||
    (section === "relay" && !relayUrl)
  ) {
    return [];
  }
  return reg.tabs.filter((tab) => {
    if (section === "account")
      return tab.id !== (accountProvider === "nuvio" ? "stremio" : "nuvio");
    return NATIVE || section !== "theme" || tab.id !== "window";
  });
}

/**
 * Studio's settings page frame. It renders the same panels and state as the classic page
 * (settings.tsx passes them in as `children`); only the frame differs: a grouped page list on
 * the left, a title, grey subtitle and tabs above the page on the right.
 */
export function StudioSettingsLayout({
  shellRef,
  scrollRef,
  titleRef,
  browseRef,
  active,
  meta,
  query,
  setQuery,
  compact,
  browseOpen,
  setBrowseOpen,
  subReg,
  wide,
  chromeHidden,
  onSelect,
  onJump,
  footer,
  after,
  children,
}: {
  shellRef: RefObject<HTMLDivElement | null>;
  scrollRef: RefObject<HTMLElement | null>;
  titleRef: RefObject<HTMLHeadingElement | null>;
  browseRef: RefObject<HTMLButtonElement | null>;
  active: SectionId;
  meta: Record<SectionId, { label: string; sub: string }>;
  query: string;
  setQuery: (value: string) => void;
  compact: boolean;
  browseOpen: boolean;
  setBrowseOpen: (update: (open: boolean) => boolean) => void;
  subReg: SubTabReg;
  wide: boolean;
  chromeHidden: boolean;
  onSelect: (id: SectionId) => void;
  onJump: (id: SectionId, anchor?: string, tab?: string) => void;
  footer: ReactNode;
  after: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  const { settings } = useSettings();
  useSavedHint(scrollRef, settings);

  const tabs = subReg
    ? visibleTabs(active, subReg, settings.accountProvider, settings.togetherRelayUrl)
    : [];

  return (
    <div
      ref={shellRef}
      data-studio=""
      className="harbor-settings-shell sset-shell flex h-full flex-col"
      style={{ ["--sset-saved-label" as string]: JSON.stringify(t("Saved")) }}
    >
      <div
        data-tauri-drag-region
        className="shrink-0"
        style={{ blockSize: "var(--hset-chrome-h, 92px)" }}
      />
      <div className="sset-body" data-browse-open={compact && browseOpen ? "" : undefined}>
        <StudioSettingsNav
          active={active}
          meta={meta}
          query={query}
          setQuery={(value) => {
            setQuery(value);
            if (compact && value.trim()) setBrowseOpen(() => true);
          }}
          onSelect={onSelect}
          onJump={onJump}
        />
        <main
          ref={scrollRef}
          inert={compact && browseOpen}
          className="hset-main"
          data-hset-wide={wide ? "" : undefined}
        >
          <PageHeader
            inset={false}
            className="sset-head"
            titleRef={titleRef}
            focusableTitle
            titleClassName="sset-title"
            title={t(studioSectionLabel(active, meta))}
            subtitle={t(meta[active].sub)}
            actions={
              <button
                ref={browseRef}
                type="button"
                className="sset-browse-toggle"
                aria-expanded={browseOpen}
                aria-controls="hset-page-navigation"
                onClick={() => setBrowseOpen((open) => !open)}
              >
                {browseOpen ? t("Close pages") : t("Browse pages")}
              </button>
            }
          >
            {!chromeHidden && subReg && tabs.length > 1 && (
              <UnderlineTabs
                label={t(studioSectionLabel(active, meta))}
                value={subReg.value}
                onChange={subReg.onChange}
                tabs={tabs.map((tab) => ({
                  id: tab.id,
                  label: t(PAGE_LABELS[`${active}.${tab.id}`] ?? tab.label),
                  count: tab.count,
                }))}
              />
            )}
          </PageHeader>
          <div className="hset-content">{children}</div>
          {footer}
        </main>
      </div>
      {after}
    </div>
  );
}
