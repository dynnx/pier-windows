import type { AnimeHit } from "@/lib/search";

export function animeHitMetaId(hit: AnimeHit): string {
  if (hit.kitsuId) return `kitsu:${hit.kitsuId}`;
  if (hit.malId) return `mal:${hit.malId}`;
  if (hit.anilistId) return `anilist:${hit.anilistId}`;
  return `mal:${hit.malId}`;
}
