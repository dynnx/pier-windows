import { useEffect } from "react";
import { Sparkles, Star, TrendingUp } from "lucide-react";
import { Chip, SearchField, SegmentedPills } from "@/components/studio";
import type { ResolvedAddon } from "@/lib/addons-store/store";
import { useT } from "@/lib/i18n";
import { useCategories } from "@/lib/providers/stremio-addons";
import { useSessionState } from "@/lib/session-state";
import { BrowsePane } from "../browse-pane";
import { DiscoverPane } from "../discover-pane";
import { InstalledPane } from "../installed-pane";
import { categoryName } from "./words";

type Part = "discover" | "browse" | "installed";
type Mode = "top" | "rising" | "new";

const MODES: Array<{ id: Mode; label: string; sub: string; Icon: typeof Star }> = [
  { id: "top", label: "Top rated", sub: "By community stars", Icon: Star },
  { id: "rising", label: "Top rising", sub: "Most starred in 24 hours", Icon: TrendingUp },
  { id: "new", label: "Just added", sub: "Freshest on stremio-addons.net", Icon: Sparkles },
];

/**
 * Stremio add-ons the way the page first had them: the community picks, the whole directory by
 * category and by stars, and the ones you have in the order Stremio asks them.
 */
export function StremioSection({
  query,
  onQuery,
  installed,
  installedIds,
  allowAdult,
  authKey,
  onOpen,
  onUninstall,
  onManage,
  onReorder,
  onRefetch,
}: {
  query: string;
  onQuery: (query: string) => void;
  installed: ResolvedAddon[];
  installedIds: Set<string>;
  allowAdult: boolean;
  authKey: string | null;
  onOpen: (id: string) => void;
  onUninstall: (r: ResolvedAddon) => Promise<void>;
  onManage: (r: ResolvedAddon) => void;
  onReorder: () => void;
  onRefetch: () => void;
}) {
  const t = useT();
  const [part, setPart] = useSessionState<Part>("addons.studio.stremio", "discover");
  const [category, setCategory] = useSessionState<string | null>("addons.category", null);
  const [mode, setMode] = useSessionState<Mode>("addons.browseMode", "top");
  const categories = useCategories().filter((c) => allowAdult || c.slug !== "nsfw");
  const search = query.trim();
  useEffect(() => {
    if (!allowAdult && category === "nsfw") setCategory(null);
  }, [allowAdult, category, setCategory]);
  // A search looks through the directory, as it always did; your own list keeps its own search.
  const shown: Part = search && part === "discover" ? "browse" : part;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedPills<Part>
          label={t("Stremio add-ons")}
          options={[
            { id: "discover", label: t("Discover") },
            { id: "browse", label: t("Browse") },
            { id: "installed", label: t("Installed"), count: installed.length },
          ]}
          value={shown}
          onChange={setPart}
        />
        <SearchField
          value={query}
          onChange={onQuery}
          placeholder={t("Search add-ons")}
          className="w-[220px] min-[1100px]:w-[260px]"
        />
      </div>

      {shown === "browse" && (
        <div className="flex flex-col gap-3">
          <div
            role="group"
            aria-label={t("Categories")}
            data-tv-nav-zone=""
            className="flex flex-wrap items-center gap-2"
          >
            <Chip
              label={t("All")}
              selected={category === null}
              onClick={() => setCategory(null)}
              className="text-[14px]!"
            />
            {categories.map((c) => (
              <Chip
                key={c.slug}
                label={categoryName(t, c.name)}
                selected={category === c.slug}
                onClick={() => setCategory(c.slug)}
                className="text-[14px]!"
              />
            ))}
          </div>
          <div
            role="group"
            aria-label={t("Sort by")}
            data-tv-nav-zone=""
            className="flex flex-wrap items-center gap-2"
          >
            {MODES.map((m) => (
              <span key={m.id} title={t(m.sub)} className="contents">
                <Chip
                  icon={<m.Icon size={13} strokeWidth={2.2} aria-hidden />}
                  label={t(m.label)}
                  selected={mode === m.id}
                  onClick={() => setMode(m.id)}
                  className="text-[14px]!"
                />
              </span>
            ))}
          </div>
        </div>
      )}

      {shown === "discover" ? (
        <DiscoverPane
          worksWith={false}
          installedIds={installedIds}
          onOpen={onOpen}
          onCategorySelect={(slug) => {
            setCategory(slug);
            setPart("browse");
          }}
          authKey={authKey}
          onRefetch={onRefetch}
        />
      ) : shown === "browse" ? (
        <BrowsePane
          mode={mode}
          category={search ? null : category}
          search={search || null}
          allowAdult={allowAdult}
          installedIds={installedIds}
          onOpen={onOpen}
          onRefetch={onRefetch}
        />
      ) : (
        <InstalledPane
          installed={installed}
          search={search || null}
          onOpen={onOpen}
          onUninstall={onUninstall}
          onManage={onManage}
          onReorder={onReorder}
        />
      )}
    </div>
  );
}
