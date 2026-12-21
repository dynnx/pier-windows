import { useCallback, useEffect, useRef, useState } from "react";
import { Globe, Search } from "lucide-react";
import { useT } from "@/lib/i18n";
import { installSublingHost, onSublingPage, type SublingWindow } from "@/lib/subling/host";
import {
  OPEN_SUBLING_EVENT,
  SUBLING_PAGES,
  isSublingSettings,
  openSublingPage,
  pageOf,
  takeAskedPage,
  type SublingPageId,
} from "@/lib/subling/pages";
import { startSublingEngine } from "@/lib/subling/state";
import { useSessionState } from "@/lib/session-state";
import { useIsStudio } from "@/chrome/studio/use-studio";
import { Button, PageHeader, UnderlineTabs } from "@/components/studio";

const TAB =
  "flex h-8 items-center rounded-full px-3.5 text-[12.5px] font-semibold transition duration-150 active:scale-[0.96]";
const TOOL =
  "inline-flex h-8 items-center gap-1.5 rounded-full bg-elevated/50 px-3 text-[12px] font-semibold text-ink-muted ring-1 ring-edge-soft transition-colors hover:text-ink";

/** Subling's own pages inside Harbor, in Harbor's colours. */
export function SublingView({ active }: { active: boolean }) {
  const t = useT();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [page, setPage] = useSessionState<SublingPageId>("subling.page", "home");
  const [first, setFirst] = useState<string | null>(null);
  const shown = useRef<string>(SUBLING_PAGES[0].path);

  const go = useCallback(
    (path: string) => {
      setPage(pageOf(path));
      const frame = frameRef.current?.contentWindow;
      if (frame) frame.location.href = `/subling/${path}`;
    },
    [setPage],
  );

  useEffect(() => {
    installSublingHost();
    startSublingEngine();
    const start =
      takeAskedPage() ?? (SUBLING_PAGES.find((p) => p.id === page) ?? SUBLING_PAGES[0]).path;
    setFirst(`/subling/${start}`);
    // Only where it starts: after that the frame moves by itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const open = () => {
      const path = takeAskedPage();
      if (path) go(path);
    };
    window.addEventListener(OPEN_SUBLING_EVENT, open);
    const stop = onSublingPage((from) => {
      if (from !== frameRef.current?.contentWindow) return;
      const path = from.location.pathname.slice("/subling/".length) + from.location.hash;
      if (isSublingSettings(path)) {
        // Its settings are under Settings, Subtitles: they open there, and this stays where it was.
        openSublingPage(path);
        from.location.replace(`/subling/${shown.current}`);
        return;
      }
      shown.current = path;
      setPage(pageOf(path));
    });
    return () => {
      window.removeEventListener(OPEN_SUBLING_EVENT, open);
      stop();
    };
  }, [go, setPage]);

  const subling = () => (frameRef.current?.contentWindow as SublingWindow | null)?.SL;
  const openLanguage = () =>
    subling()?.LangSheet?.open({ full: true, showNative: true, showLevel: true });
  const openSearch = () => subling()?.Palette?.open({});
  const studio = useIsStudio();

  if (studio) {
    return (
      <main className="flex min-h-0 flex-1 flex-col bg-canvas">
        <PageHeader
          className="shrink-0"
          title={t("Subling")}
          actions={
            <>
              <Button variant="secondary" size="sm" onClick={openLanguage}>
                <Globe size={14} />
                {t("Language")}
              </Button>
              <Button variant="secondary" size="sm" onClick={openSearch}>
                <Search size={14} />
                {t("Search")}
              </Button>
            </>
          }
        >
          <UnderlineTabs
            className="mt-4"
            label={t("Subling")}
            tabs={SUBLING_PAGES.map(({ id, label }) => ({ id, label: t(label) }))}
            value={page}
            onChange={(id) => {
              const target = SUBLING_PAGES.find((p) => p.id === id);
              if (target) go(target.path);
            }}
          />
        </PageHeader>
        {first && (
          <iframe
            ref={frameRef}
            title={t("Subling")}
            src={first}
            tabIndex={active ? 0 : -1}
            allow="microphone; autoplay; clipboard-write"
            className="studio-anim-fade-in min-h-0 w-full flex-1 border-0 bg-canvas [:root[data-living-color]_&]:bg-transparent"
          />
        )}
      </main>
    );
  }

  return (
    <main className="flex min-h-0 flex-1 flex-col bg-canvas pt-[max(6rem,var(--harbor-floating-back-space,0px))] lg:pt-[max(7rem,var(--harbor-floating-back-space,0px))]">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 px-5 pb-4 sm:px-8 lg:px-[var(--page-x,3rem)]">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <h1 data-studio-heading="" className="text-[28px] font-semibold tracking-tight text-ink">
            {t("Subling")}
          </h1>
          <nav aria-label={t("Subling")} className="flex flex-wrap items-center gap-1.5">
            {SUBLING_PAGES.map(({ id, label, path }) => (
              <button
                key={id}
                type="button"
                aria-current={page === id ? "page" : undefined}
                onClick={() => go(path)}
                className={`${TAB} ${
                  page === id
                    ? "bg-ink text-canvas"
                    : "bg-elevated/50 text-ink-muted ring-1 ring-edge-soft hover:bg-elevated hover:text-ink"
                }`}
              >
                {t(label)}
              </button>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className={TOOL} onClick={openLanguage}>
            <Globe size={14} />
            {t("Language")}
          </button>
          <button type="button" className={TOOL} onClick={openSearch}>
            <Search size={14} />
            {t("Search")}
          </button>
        </div>
      </header>
      {first && (
        <iframe
          ref={frameRef}
          title={t("Subling")}
          src={first}
          tabIndex={active ? 0 : -1}
          allow="microphone; autoplay; clipboard-write"
          className="min-h-0 w-full flex-1 border-0 bg-canvas [:root[data-living-color]_&]:bg-transparent"
        />
      )}
    </main>
  );
}
