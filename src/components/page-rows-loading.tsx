import { RowSkeletonCard } from "@/components/row";
import { useIsStudio } from "@/chrome/studio/use-studio";

/** Two rows of poster placeholders, for a page whose rows have not arrived yet. */
export function PageRowsLoading() {
  const studio = useIsStudio();
  if (!studio) return null;
  return [0, 1].map((row) => (
    <div key={row} aria-hidden className="animate-pulse">
      <div className="mb-5 h-5 w-44 rounded-md bg-elevated/60" />
      <div className="flex gap-4 overflow-hidden">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="w-[164px] shrink-0">
            <RowSkeletonCard shape="portrait" />
          </div>
        ))}
      </div>
    </div>
  ));
}
