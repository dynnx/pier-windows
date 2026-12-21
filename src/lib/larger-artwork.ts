/**
 * The same picture in the biggest size its site keeps, for the sites that name the size in the
 * address. Undefined when this is already it, or when the site has no such sizes.
 */
export function largerArtwork(src: string): string | undefined {
  let host = "";
  try {
    host = new URL(src).hostname;
  } catch {
    return undefined;
  }
  let big = src;
  if (host === "image.tmdb.org") big = src.replace(/\/t\/p\/[wh]\d+[^/]*\//, "/t/p/original/");
  else if (host.endsWith("metahub.space"))
    big = src.replace(/\/poster\/(small|medium)\//, "/poster/large/");
  else if (host === "s4.anilist.co") big = src.replace(/\/cover\/(small|medium)\//, "/cover/large/");
  else if (host === "covers.openlibrary.org") big = src.replace(/-[SM]\.jpg/, "-L.jpg");
  return big === src ? undefined : big;
}
