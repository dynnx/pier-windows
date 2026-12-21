const CATALOGUE =
  "https://raw.githubusercontent.com/Seanime-contributions/Seanime-Providers/refs/heads/main/src/manga";

export type RecommendedExtension = { id: string; name: string; pitch: string; url: string };

/** Offered, never added on their own. Atsumaru is left out on purpose: it serves pages out of order. So is
 * MangaFire, which stopped answering on 2026-12-17. */
export const RECOMMENDED_EXTENSIONS: RecommendedExtension[] = [
  {
    id: "sx-chikari",
    name: "Chikari",
    pitch: "Quick, with new chapters in English.",
    url: `${CATALOGUE}/chikari/manifest.json`,
  },
];
