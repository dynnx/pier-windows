import { useEffect, useState, type ReactNode } from "react";
import { ClipboardCopy, LogIn } from "lucide-react";
import nuvioLogo from "@/assets/nuvio.png";
import { AuthModal } from "@/components/auth-modal";
import { NuvioAuthModal } from "@/components/nuvio-auth-modal";
import { activateNuvioAccountProvider } from "@/lib/nuvio/nuvio-auth";
import { ContinueCard } from "@/components/continue-card";
import { Row } from "@/components/row";
import { useT } from "@/lib/i18n";
import { type LibraryItem } from "@/lib/stremio";
import { isLibraryItemWatched } from "@/lib/trakt/library-key";
import type { ContinueDismiss } from "@/lib/continue-card-actions";
import { QueueContinueCard } from "@/components/queue-basket/queue-continue-card";
import { useQueueResumeItem } from "@/lib/queue";
import { useIdentityCardGrouping } from "@/lib/identity/use-card-grouping";
import { useSettings } from "@/lib/settings";
import { useContextMenuActions, type ContextMenuTarget } from "@/lib/context-menu";
import { useIsStudio } from "@/chrome/studio/use-studio";
import { useRecentLiveChannels } from "./studio/live-channels";
import { useMixSizes } from "./mixed/home-look";
import { StudioLiveCard } from "./studio/studio-live-card";

/** Studio continue cards are wider, like the rest of the Studio rows. */

function lastWatchedAt(item: LibraryItem): number {
  const at = Date.parse(item.state?.lastWatched ?? item._mtime ?? "");
  return Number.isFinite(at) ? at : 0;
}

type Props = {
  signedIn: boolean;
  isNuvio?: boolean;
  items: LibraryItem[];
  watchedSet?: Set<string>;
  onDismiss: ContinueDismiss;
  onCopyCw?: () => Promise<boolean>;
  loading?: boolean;
};

export function CWSection({
  signedIn,
  isNuvio,
  items: rawItems,
  watchedSet,
  onDismiss,
  onCopyCw,
  loading,
}: Props) {
  const { settings } = useSettings();
  const repairEnabled = settings.animeIdentityEnabled && settings.animeIdentityRepairEnabled;
  const items = useIdentityCardGrouping(rawItems, repairEnabled);
  const t = useT();
  const studio = useIsStudio();
  const { wide } = useMixSizes();
  // Studio keeps live channels watched in the last day in this row, in the order they were on.
  const liveChannels = useRecentLiveChannels(studio ? 4 : 0);
  const queueResumeItem = useQueueResumeItem();
  const showQueueCard = queueResumeItem !== null;
  const headKey = showQueueCard ? "queue" : (items[0]?._id ?? "");
  const [showAuth, setShowAuth] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"idle" | "busy">("idle");
  const { open: openContextMenu, openAt: openContextMenuAt } = useContextMenuActions();
  const copyCwMenu = (): ContextMenuTarget => ({
    kind: "actions",
    id: "home:continue-watching:diagnostics",
    label: t("Continue Watching"),
    actions: () => [
      {
        id: "home:continue-watching:copy-snapshot",
        label: "Copy CW",
        icon: <ClipboardCopy size={16} />,
        disabled: copyStatus === "busy" || (loading && items.length === 0),
        run: async () => {
          if (!onCopyCw) return;
          setCopyStatus("busy");
          try {
            if (!(await onCopyCw())) throw new Error("Could not copy the CW snapshot.");
          } finally {
            setCopyStatus("idle");
          }
        },
      },
    ],
  });
  const heading = onCopyCw ? (
    <span
      data-cw-heading=""
      tabIndex={0}
      className="cursor-context-menu rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      onContextMenu={(event) => openContextMenu(event, copyCwMenu())}
      onKeyDown={(event) => {
        if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
        event.preventDefault();
        event.stopPropagation();
        const bounds = event.currentTarget.getBoundingClientRect();
        openContextMenuAt({ x: bounds.left + 12, y: bounds.bottom + 4 }, copyCwMenu());
      }}
    >
      {t("Continue Watching")}
    </span>
  ) : (
    t("Continue Watching")
  );

  // Shadow phase: observe what identity would resolve for these cards without
  // changing the row. Loaded lazily and gated by the shadow flag.
  useEffect(() => {
    let cancelled = false;
    void import("@/lib/identity/shadow-observer")
      .then(({ observeIdentityShadow }) => {
        if (!cancelled) void observeIdentityShadow(items);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [items]);

  // Pier keeps its own progress, so Stremio is an extra and the row doesn't ask for it up top.
  // Nuvio is still asked for: choosing it as the account provider means wanting its history.
  const signInButton =
    signedIn || !isNuvio ? null : (
      <button
        type="button"
        onClick={() => setShowAuth(true)}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-edge-soft px-3 py-1 text-[12.5px] font-medium text-ink-subtle transition-colors hover:bg-raised hover:text-ink"
      >
        <LogIn size={13} strokeWidth={2.2} />
        {t("profile.signIn")}
      </button>
    );

  const authModal = showAuth ? (
    isNuvio ? (
      <NuvioAuthModal onClose={() => setShowAuth(false)} onSuccess={activateNuvioAccountProvider} />
    ) : (
      <AuthModal onClose={() => setShowAuth(false)} />
    )
  ) : null;

  if (loading && items.length === 0 && studio) {
    // Same shape as the loaded Studio row, so nothing jumps when the data arrives.
    return (
      <div aria-busy className="flex min-w-0 flex-col gap-5 pt-1">
        <h3 className="truncate text-[length:var(--studio-text-section)] font-semibold leading-6 text-ink">
          {heading}
        </h3>
        <div aria-hidden className="flex gap-3.5 overflow-hidden">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="shrink-0" style={{ width: wide }}>
              <div
                data-shimmer=""
                className="studio-skeleton aspect-video w-full rounded-[var(--poster-radius,10px)]"
              />
              <div
                data-shimmer=""
                className="studio-skeleton mt-3 h-[14px] w-1/2 rounded-[var(--studio-radius-sm)]"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (loading && items.length === 0) {
    return (
      <div className="flex flex-col gap-4 animate-in fade-in duration-200">
        <h3 className="text-[17px] font-medium tracking-tight text-ink">{heading}</h3>
        <div className="flex gap-4 overflow-hidden py-1">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="flex w-[260px] shrink-0 flex-col gap-2.5 animate-pulse">
              <div className="aspect-[16/9] w-full rounded-xl bg-elevated/40" />
              <div className="h-4 w-3/4 rounded bg-elevated/30" />
              <div className="h-3 w-1/2 rounded bg-elevated/20" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (items.length > 0 || showQueueCard || liveChannels.length > 0) {
    const cards: Array<{ at: number; node: ReactNode }> = items.map((item) => ({
      at: lastWatchedAt(item),
      node: (
        <ContinueCard
          key={item._id}
          item={item}
          watched={watchedSet ? isLibraryItemWatched(item, watchedSet) : false}
          onDismiss={onDismiss}
        />
      ),
    }));
    // Live channels slot in by time without moving the titles' own order.
    for (const stat of liveChannels) {
      const index = cards.findIndex((card) => card.at < stat.lastAt);
      cards.splice(index < 0 ? cards.length : index, 0, {
        at: stat.lastAt,
        node: <StudioLiveCard key={`live:${stat.id}`} stat={stat} />,
      });
    }
    return (
      <div className="transition-opacity duration-300">
        <Row
          key="home:cw"
          title={heading}
          min={studio ? wide : 260}
          shape="landscape"
          scrollKey="home:cw"
          scrollAnchorKey={headKey}
          headerRight={signInButton}
          className={showQueueCard ? "home-cw-with-queue" : undefined}
        >
          {[
            ...(showQueueCard ? [<QueueContinueCard key="continue-queue" />] : []),
            ...cards.map((card) => card.node),
          ]}
        </Row>
        {authModal}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h3
          className={
            studio
              ? "text-[length:var(--studio-text-section)] font-semibold leading-7 text-ink"
              : "text-[17px] font-medium tracking-tight text-ink"
          }
        >
          {heading}
        </h3>
        {signInButton}
      </div>
      <div
        className={
          studio
            ? "flex items-center py-1"
            : "flex items-center justify-center rounded-2xl border border-dashed border-edge px-6 py-14 text-center"
        }
      >
        {signedIn ? (
          <p className="text-[15.5px] leading-relaxed text-ink-muted">
            {t("Press Play on anything and it shows up here.")}
          </p>
        ) : isNuvio ? (
          <div className="flex flex-col items-center gap-3">
            <p className="text-[15.5px] leading-relaxed text-ink-muted">
              {t("Sign in to your Nuvio account to sync continue watching and watch history.")}
            </p>
            <button
              type="button"
              onClick={() => setShowAuth(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-hover"
            >
              <img src={nuvioLogo} alt="Nuvio" className="h-4 w-4 object-contain rounded-sm" />
              <span>{t("Sign in to Nuvio")}</span>
            </button>
          </div>
        ) : (
          <div className={`flex flex-col gap-1.5 ${studio ? "items-start" : "items-center"}`}>
            <p className="text-[15.5px] leading-relaxed text-ink-muted">
              {t("Press Play on anything and it shows up here.")}
            </p>
          </div>
        )}
      </div>
      {authModal}
    </div>
  );
}
