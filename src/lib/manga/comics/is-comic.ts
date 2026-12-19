/** Sites known to hold western comics, whatever the app they were added from calls them. */
const KNOWN = new Set(["batcave", "readcomiconline", "readcomicsonline"]);
/** Groups and sites that say "comics" and mean manga or webtoons. */
const MANGA = /\b(?:scans?|scanlations?|manga|manhwa|manhua|webtoons?)\b/i;

const plain = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]/g, "");

export type MangaSourceWords = {
  id?: string;
  name: string;
  site?: string;
  description?: string;
};

/** The parts of an id such as "ad-en.batcave" or "sx-batcave", and a site's own name. */
function names({ id = "", name, site = "" }: MangaSourceWords): string[] {
  const host = /^(?:https?:\/\/)?(?:www\.)?([^/?#:]+)/i.exec(site.trim())?.[1] ?? "";
  return [name, id, ...id.split(/[.\-_|:]/), host.split(".")[0] ?? ""].map(plain);
}

/** Whether a source holds comics rather than manga, from what it says about itself. */
export function isComicSource(source: MangaSourceWords): boolean {
  if (names(source).some((name) => KNOWN.has(name))) return true;
  const about = source.description ?? "";
  return (
    /\bcomics?\b/i.test(about) &&
    /\b(?:reader|western|american|marvel|dc)\b/i.test(about) &&
    !MANGA.test(about) &&
    !/\bscans?\b/i.test(source.name)
  );
}
