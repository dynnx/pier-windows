import { isWindowsDesktop, isLinuxDesktop, isMacDesktop } from "@/lib/platform";

/** The desktop app brings the runtime these need. A browser, a phone and a television have none. */
export function runsCloudStream(): boolean {
  return isMacDesktop() || isWindowsDesktop() || isLinuxDesktop();
}

/** What Pier can use from other apps, for the list on the Add-ons pages. Names stay as they are. */
export const WORKS_WITH: { title: string; names: string[] }[] = [
  {
    title: "Films, shows and anime",
    names: ["Stremio", "Nuvio", "Seanime", "Sora", "Luna", ...(runsCloudStream() ? ["CloudStream"] : [])],
  },
  { title: "Manga", names: ["Seanime", "Mangayomi", "Aidoku", "Suwayomi"] },
  { title: "Novels and books", names: ["LNReader", "Pier"] },
  { title: "Video sites", names: ["Grayjay"] },
  {
    title: "Your own servers",
    names: ["Plex", "Jellyfin", "Emby", "Komga", "Kavita", "OPDS", "Audiobookshelf"],
  },
];

/** The apps a manga library can be brought over from. */
export const LIBRARIES_FROM: string[] = [
  "Mihon",
  "Tachiyomi",
  "Suwayomi",
  "Aidoku",
  "Paperback",
  "Kotatsu",
  "Mangayomi",
  "Tachimanga",
];

export const WORKS_WITH_NOTES = {
  mihon: "Extensions made for Mihon and Tachiyomi don't work in Pier.",
  cloudStream: "CloudStream extensions only work in the Mac app.",
};
