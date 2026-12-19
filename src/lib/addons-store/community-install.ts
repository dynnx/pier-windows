import { useMemo, useSyncExternalStore } from "react";
import { LNREADER_PREFIX } from "@/lib/ebook/lnreader";
import { AIDOKU_PREFIX } from "@/lib/manga/plugins/aidoku";
import { holdsOf, setHolds } from "@/lib/manga/comics/holds";
import { installSeanime, lookUpSeanime } from "@/lib/manga/seanime/install";
import { kindFor, usePluginKindsVersion, type EntryView } from "@/lib/plugins";
import { normalizeRepoUrl, repoUrlCandidates } from "@/lib/streams/plugins/manifest";
import { installedStreamPluginsSync } from "@/lib/streams/plugins/store";
import { loadedExtensions } from "@/lib/tv-link/extension-store";
import { sitesSync, subscribeSites } from "@/lib/video-sites/store";
import { mangayomiOwnId, type CommunityAddon } from "./community-lists";

const GONE = "That extension isn't at its address any more.";

const entryIs = ({ format, entryId }: CommunityAddon, entry: EntryView): boolean => {
  switch (format) {
    case "aidoku":
      return entry.id === AIDOKU_PREFIX + entryId;
    case "lnreader":
      return entry.id === LNREADER_PREFIX + entryId;
    // Its id also says which address the list was added from.
    case "mangayomi":
      return mangayomiOwnId(entry.id) === entryId;
    default:
      return entry.id === entryId;
  }
};

/** A source a list calls comics is kept as one, even where its own name doesn't say so. */
function keepAsComics({ kinds, name, site }: CommunityAddon, id: string): void {
  if (kinds.includes("comics") && holdsOf({ id, name, site }) === "manga") setHolds(id, "comics");
}

/**
 * Adds this one add-on. One that can only be had from a list brings its list along, with nothing
 * else in it installed; the list goes again when the add-on can't be installed.
 */
export async function installCommunityAddon(addon: CommunityAddon): Promise<void> {
  if (addon.plugin === "site") throw new Error("Video sites are added through their own window.");
  if (addon.format === "seanime-manga") {
    const wanted = (await lookUpSeanime(addon.address)).find(
      (found) => found.id.toLowerCase() === addon.entryId.toLowerCase(),
    );
    if (!wanted) throw new Error(GONE);
    keepAsComics(addon, (await installSeanime(wanted)).id);
    return;
  }
  const adapter = kindFor(addon.plugin);
  await adapter.load();
  const addresses = repoUrlCandidates(normalizeRepoUrl(addon.address));
  const had = adapter.repos().find((repo) => addresses.includes(repo.url));
  if (had) await adapter.refreshRepo(had.url);
  const url = had?.url ?? (await adapter.addRepo(addon.address)).url;
  try {
    const entries = adapter.repos().find((repo) => repo.url === url)?.entries ?? [];
    const wanted = entries.find((entry) => entryIs(addon, entry));
    if (!wanted) throw new Error(GONE);
    if (!wanted.installed) await adapter.install(url, wanted.id);
    keepAsComics(addon, wanted.id);
  } catch (problem) {
    if (!had) await adapter.removeRepo(url).catch(() => {});
    throw problem;
  }
}

const mark = (format: string, id: string) => `${format}|${id.toLowerCase()}`;

/** Says whether an add-on is already here, however it got here. */
export function useIsAdded(): (addon: CommunityAddon) => boolean {
  const version = usePluginKindsVersion();
  const sites = useSyncExternalStore(subscribeSites, sitesSync);
  return useMemo(() => {
    void version;
    const here = new Set([
      ...loadedExtensions().map(({ format, id }) =>
        mark(format, format === "mangayomi" ? mangayomiOwnId(id) : id),
      ),
      ...installedStreamPluginsSync()
        .filter((plugin) => plugin.format === "android-extension")
        .map((plugin) => mark(plugin.format, plugin.entryId)),
    ]);
    const addresses = new Set(sites.map((site) => site.configUrl));
    return (addon) =>
      addon.plugin === "site"
        ? addresses.has(addon.address)
        : here.has(mark(addon.format, addon.entryId));
  }, [version, sites]);
}
