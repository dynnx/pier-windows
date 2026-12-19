import { CommunityAddonsRail } from "@/components/community-addons-rail";
import { CategoryGrid } from "./category-grid";
import { AddonSpotlight } from "./addon-spotlight";
import { LazyReveal } from "./lazy-reveal";
import { SyncNudge } from "./sync-nudge";
import { WorksWith } from "./works-with";

export function DiscoverPane({
  onOpen,
  onCategorySelect,
  installedIds,
  authKey,
  onRefetch,
  worksWith = true,
}: {
  onOpen: (id: string) => void;
  onCategorySelect: (cat: string) => void;
  installedIds: Set<string>;
  authKey: string | null;
  onRefetch?: () => void;
  /** Studio shows the list itself, above this. */
  worksWith?: boolean;
}) {
  return (
    <div className="flex flex-col gap-12">
      <SyncNudge authKey={authKey} />
      <AddonSpotlight installedIds={installedIds} onOpen={onOpen} onChange={onRefetch} />
      {worksWith && <WorksWith />}
      <CommunityAddonsRail installedIds={installedIds} onChange={onRefetch} onOpen={onOpen} />
      <LazyReveal minHeight={220}>
        <CategoryGrid onCategorySelect={onCategorySelect} />
      </LazyReveal>
    </div>
  );
}
