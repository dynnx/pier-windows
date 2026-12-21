import { useLocalDay } from "@/hooks/use-local-day";
import { festiveGreeting, isFestiveSeason } from "@/lib/festive";
import { useSettings } from "@/lib/settings";
import { useBpT } from "./bp-i18n";
import { useBpStudio } from "./studio";

// Lying snow, painted once behind the rows. The other apps let it fall, which a television
// stick would have to draw again for every frame.
const FLAKES = [
  [24, 38, 2],
  [96, 12, 1.4],
  [160, 66, 2.6],
  [238, 24, 1.6],
  [292, 92, 2],
  [52, 128, 1.5],
  [122, 162, 2.2],
  [206, 138, 1.3],
  [270, 186, 2.4],
  [18, 214, 1.8],
  [88, 250, 1.4],
  [176, 232, 2],
  [246, 282, 1.6],
  [140, 300, 2.4],
]
  .map(([x, y, r]) => `<circle cx='${x}' cy='${y}' r='${r}'/>`)
  .join("");
const SNOW = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='320' fill='#fff' fill-opacity='.34'>${FLAKES}</svg>`,
)}")`;

/**
 * Christmas on Home, from 1 December to 6 January: the days that are left, and still snow. Each
 * has the same switch as in the other apps.
 */
export function BpFestive({
  over,
  away,
}: {
  /** Over the corner of the big title rather than on a line of its own. */
  over?: boolean;
  /** Scrolled down, where the corner belongs to the rows. */
  away?: boolean;
}) {
  const t = useBpT();
  const studio = useBpStudio();
  const { settings } = useSettings();
  const today = useLocalDay(true);
  if (!studio || settings.homeMode === "classic" || !isFestiveSeason(today)) return null;
  const greeting = settings.festiveCountdown ? festiveGreeting(t, today) : undefined;
  const line = "text-[clamp(15px,2.2vh,25px)] font-medium text-ink";
  return (
    <>
      {settings.festiveSnow && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ backgroundImage: SNOW }}
        />
      )}
      {greeting &&
        (over ? (
          !away && (
            <p
              className={`pointer-events-none absolute end-[var(--bp-gutter)] top-[calc(var(--bp-page-top)+8px)] z-30 ${line}`}
            >
              {greeting}
            </p>
          )
        ) : (
          <p className={`relative shrink-0 px-[var(--bp-gutter)] pb-[6px] ${line}`}>{greeting}</p>
        ))}
    </>
  );
}
