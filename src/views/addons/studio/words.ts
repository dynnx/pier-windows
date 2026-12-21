import { errorText } from "@/views/settings/plugins-panel/copy";
import { LinkError, type AddonCover, type AddonFamily } from "@/lib/addons-store/link-kind";

export type T = (key: string, vars?: Record<string, string | number>) => string;

/** The filters, in the order they stand on the page. */
export const COVERS: AddonCover[] = [
  "video",
  "anime",
  "manga",
  "comics",
  "books",
  "subtitles",
  "live",
  "sports",
  "sites",
];

export function coverLabel(t: T, cover: AddonCover): string {
  switch (cover) {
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
    case "subtitles":
      return t("Subtitles");
    case "live":
      return t("Live TV");
    case "sports":
      return t("Sports");
    case "sites":
      return t("Video sites");
  }
}

export const coversText = (t: T, covers: readonly AddonCover[]): string =>
  covers.map((cover) => coverLabel(t, cover)).join(", ");

/** Who the add-on was made for. These are names, so only the last few are translated. */
export function familyLabel(t: T, family: AddonFamily): string {
  switch (family) {
    case "stremio":
      return "Stremio";
    case "seanime":
      return "Seanime";
    case "sora":
      return "Sora";
    case "aidoku":
      return "Aidoku";
    case "mangayomi":
      return "Mangayomi";
    case "lnreader":
      return "LNReader";
    case "grayjay":
      return "Grayjay";
    case "android":
      return t("Android extension");
    case "script":
      return t("Provider script");
    case "harbor":
      return "Pier";
  }
}

/** Why a link can't be added, in words that say what to do about it. */
export function linkErrorText(t: T, error: unknown): string {
  if (!(error instanceof LinkError)) return errorText(t, error);
  switch (error.problem) {
    case "empty":
      return t("Paste a link first.");
    case "bad-link":
      return t("That is not a web address.");
    case "app-link":
      return t("That link opens another app. Copy the https link of the add-on instead.");
    case "no-answer":
      return t("That link did not answer. Check it, or try again later.");
    case "mihon":
      return t("That is a Mihon or Tachiyomi list. Pier can't run those.");
    case "paperback":
      return t("That is a Paperback list. Pier can't run those.");
    case "cannot-run":
      return t("Pier knows this kind of add-on, but can't run anything in it.");
    case "unknown":
      return t(
        "Pier doesn't know what this is. It needs the link of an add-on, or of a list of add-ons.",
      );
  }
}

/** The directory writes its categories in lower case. */
export const categoryName = (t: T, name: string) => {
  const title = name.replace(/\b(tv|http|nsfw)\b/gi, (word) => word.toUpperCase());
  return t(title[0].toUpperCase() + title.slice(1));
};
