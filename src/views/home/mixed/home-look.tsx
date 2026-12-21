import { useMemo, type ReactNode } from "react";
import { RowGapContext } from "@/components/row";
import { SettingsScope, useSettings, type Settings } from "@/lib/settings";
import { useMediaQuery } from "@/lib/use-media-query";
import "./mixed.css";

const ROW_GAP = 20;
const MIXED_GAP = 14;
// The size of names under Home's posters, against the 13px every other page uses.
const NAME_SCALE = 14.5 / 13;

// Only what Harbor shows by itself. A sticker that starts off was switched on by the user, so
// it stays.
const NO_LABELS = {
  showImdbBadge: false,
  showRtBadge: false,
  showMalBadge: false,
  showSimklBadge: false,
  showDubBadge: false,
  showCardBadges: false,
  cardAwardDisplay: "none",
} as const;

/** Home's corners are a little tighter, until the user sets their own. */
export function homeRadius(saved: Settings): number {
  return saved.posterRadius === 12 ? 10 : saved.posterRadius;
}

/** The saved settings as Home's cards read them: no stickers unless the user wants them here. */
export function homeCardSettings(saved: Settings): Settings {
  const named = {
    ...saved,
    cardTitleScale: saved.cardTitleScale * NAME_SCALE,
    posterRadius: homeRadius(saved),
  };
  if (saved.studioCardLabels) return named;
  return {
    ...named,
    ...NO_LABELS,
    tvCardOptions: { ...saved.tvCardOptions, ...NO_LABELS },
  };
}

/** Everything the Studio Home draws its rows with. Other looks pass through unchanged. */
export function HomeLook({ studio, children }: { studio: boolean; children: ReactNode }) {
  const { settings } = useSettings();
  const shown = useMemo(() => (studio ? homeCardSettings(settings) : settings), [studio, settings]);
  return (
    <SettingsScope settings={shown}>
      <RowGapContext.Provider value={studio ? MIXED_GAP : ROW_GAP}>{children}</RowGapContext.Provider>
    </SettingsScope>
  );
}

/** Posters that stand on a picture or beside one go without their names. */
export function NoNames({ children }: { children: ReactNode }) {
  const { settings } = useSettings();
  const bare = useMemo(() => ({ ...settings, hidePosterTitles: true }), [settings]);
  return <SettingsScope settings={bare}>{children}</SettingsScope>;
}

const WIDE_WINDOW = { poster: 150, wide: 270, big: 168, rank: 180, day: 236 };
const SMALL_WINDOW = { poster: 124, wide: 236, big: 132, rank: 150, day: 220 };

/** Card widths of the Studio Home. */
export function useMixSizes(): typeof WIDE_WINDOW {
  return useMediaQuery("(max-width: 760px)") ? SMALL_WINDOW : WIDE_WINDOW;
}
