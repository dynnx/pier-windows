import type { CommunityAddon, CommunityKind } from "@/lib/addons-store/community-lists";
import { InstallError } from "@/lib/video-sites/install";
import { errorText } from "@/views/settings/plugins-panel/copy";
import { pluginErrorCode } from "@/lib/streams/plugins/types";
import { installErrorText } from "@/views/video-sites/copy";

export type T = (key: string, vars?: Record<string, string | number>) => string;

export function communityKindLabel(t: T, kind: CommunityKind): string {
  switch (kind) {
    case "video":
      return t("Movies and TV");
    case "anime":
      return t("Anime");
    case "manga":
      return t("Manga");
    case "comics":
      return t("Comics");
    case "books":
      return t("Books");
    case "sites":
      return t("Video sites");
  }
}

/** The small text beside the name: the app it was made for, its language, and 18+. */
export function communityNote(
  t: T,
  addon: CommunityAddon,
  languageName: (code: string) => string,
): string {
  const spoken = addon.languages.filter((code) => code !== "multi");
  return [
    addon.family,
    spoken.length > 2
      ? t("{n} languages", { n: spoken.length })
      : spoken.map(languageName).join(", "),
    addon.adult ? "18+" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** A site's name without the parts nobody reads. */
export const siteName = (site: string): string =>
  /^https?:\/\//i.test(site) ? site.replace(/^https?:\/\/(?:www\.)?/i, "").split("/")[0] : site;

/** The second line: what it covers, and whose it is. */
export function communityAbout(t: T, addon: CommunityAddon): string {
  if (addon.plugin === "site") return addon.summary || t("Video sites");
  return [
    addon.kinds.map((kind) => communityKindLabel(t, kind)).join(", "),
    addon.site ? siteName(addon.site) : (addon.author ?? ""),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function communityErrorText(t: T, error: unknown): string {
  if (error instanceof InstallError) return installErrorText(t, error);
  if (error instanceof Error && error.message.startsWith("That extension isn't at its address"))
    return t("That extension isn't at its address any more.");
  return pluginErrorCode(error) || !(error instanceof Error)
    ? errorText(t, error)
    : t(error.message);
}
