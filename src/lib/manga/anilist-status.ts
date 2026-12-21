import { anilistRequest } from "@/lib/anilist/client";
import { deleteListEntry, saveListEntry } from "@/lib/anilist/mutations";
import type { MediaListStatus } from "@/lib/anilist/types";

export const MANGA_LIST_STATUSES: Array<{ id: MediaListStatus; label: string }> = [
  { id: "CURRENT", label: "Reading" },
  { id: "PLANNING", label: "Plan to read" },
  { id: "COMPLETED", label: "Completed" },
  { id: "PAUSED", label: "On hold" },
  { id: "DROPPED", label: "Dropped" },
];

/** Where the signed-in reader has this title on AniList, null when it isn't listed. */
export async function mangaListStatus(id: number): Promise<MediaListStatus | null> {
  const data = await anilistRequest<{
    Media: { mediaListEntry: { status: MediaListStatus } | null } | null;
  }>(`query ($id: Int) { Media(id: $id, type: MANGA) { mediaListEntry { status } } }`, { id });
  const status = data.Media?.mediaListEntry?.status ?? null;
  return status === "REPEATING" ? "CURRENT" : status;
}

/** Takes the title off the reader's list, with what AniList kept about it. */
export async function removeFromMangaList(id: number): Promise<void> {
  const data = await anilistRequest<{ Media: { mediaListEntry: { id: number } | null } | null }>(
    `query ($id: Int) { Media(id: $id, type: MANGA) { mediaListEntry { id } } }`,
    { id },
  );
  const entry = data.Media?.mediaListEntry;
  if (entry && !(await deleteListEntry(entry.id))) throw new Error("not removed");
}

export async function setMangaListStatus(id: number, status: MediaListStatus): Promise<void> {
  await saveListEntry({ mediaId: id, status });
}
