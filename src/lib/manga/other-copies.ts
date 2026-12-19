import { catalogueListing, isCatalogueId } from "./catalogue-title";
import { chapterNumberKey, chapterSourceIdFromId } from "./chapter-identity";
import type { MangaListing } from "./directory";
import type { MangaChapter } from "./model";
import { linkedIds, linkedListing, linkListing } from "./reading-links";
import { untilSlow } from "./source-failure";
import { checkSource, readableChapters, splitRouted } from "./source-match";
import {
  activeMangaSourceId,
  aggregateSubProviders,
  ensureMangaSources,
  isComicTitle,
  providerById,
} from "./sources";
import type { MangaProvider } from "./types";

/** One chapter as another source has it, with that source's list to read on in. */
export type ChapterCopy = {
  sourceId: string;
  name: string;
  chapters: MangaChapter[];
  index: number;
};

const baseLanguage = (code: string | undefined) => (code || "en").toLowerCase().split("-")[0];

/** The same chapter, in the same language, in a source's list. Null where it isn't sure. */
export function sameChapter(
  list: MangaChapter[],
  chapter: MangaChapter,
): { chapters: MangaChapter[]; index: number } | null {
  const number = chapterNumberKey(chapter.chapter ?? chapter.title);
  if (number === null) return null;
  const language = baseLanguage(chapter.language);
  const chapters = readableChapters(
    list.filter((one) => baseLanguage(one.language) === language),
    language,
  );
  const index = chapters.findIndex((one) => chapterNumberKey(one.chapter ?? one.title) === number);
  return index < 0 ? null : { chapters, index };
}

/** The source a chapter is read from. */
export function sourceOfChapter(chapterId: string): { id: string; name: string } | null {
  const id = chapterSourceIdFromId(chapterId) || activeMangaSourceId();
  const found = providerById(id);
  return found ? { id, name: found.name } : null;
}

async function listingOf(manga: { id: string; title: string }): Promise<MangaListing | null> {
  const listing =
    linkedListing(manga.id) ??
    (isCatalogueId(manga.id) ? await catalogueListing(manga.id).catch(() => null) : null);
  if (listing || !manga.title) return listing;
  return { key: `s:${manga.id}`, id: 0, title: manga.title, altTitles: [], genres: [] };
}

async function askSource(provider: MangaProvider, listing: MangaListing) {
  const id = linkedIds(listing.key).find((one) => splitRouted(one)?.source === provider.id);
  let state = await checkSource(provider, listing, id ? { id, title: listing.title } : undefined);
  // The copy met before may have moved inside its source.
  if (id && state.kind !== "found") state = await checkSource(provider, listing);
  if (state.kind === "found" && listing.id) linkListing(state.manga.id, listing);
  return state;
}

/** A title's chapters as one named source has them. */
export async function chaptersFrom(
  sourceId: string,
  manga: { id: string; title: string },
): Promise<MangaChapter[]> {
  await ensureMangaSources();
  const provider = providerById(sourceId);
  const listing = provider && (await listingOf(manga));
  if (!provider || !listing) return [];
  const state = await askSource(provider, listing);
  return state.kind === "found" ? state.chapters : [];
}

/** Looks for a chapter in every other installed source, telling of each copy as it turns up. */
export async function findOtherCopies(
  manga: { id: string; title: string },
  chapter: MangaChapter,
  onCopy: (copy: ChapterCopy) => void,
): Promise<void> {
  await ensureMangaSources();
  // Manga sources would offer another book of the same name.
  if (isComicTitle(manga.id)) return;
  const own = chapterSourceIdFromId(chapter.id) || activeMangaSourceId();
  // Nobody asked these sources for anything, so none may open a site's check.
  const others = aggregateSubProviders(true).filter((provider) => provider.id !== own);
  const listing = others.length > 0 ? await listingOf(manga) : null;
  if (!listing) return;
  await Promise.all(
    others.map((provider) => {
      const ask = async () => {
        const state = await askSource(provider, listing);
        const same = state.kind === "found" && sameChapter(state.chapters, chapter);
        if (same) onCopy({ sourceId: provider.id, name: provider.name, ...same });
      };
      return untilSlow(ask(), () => {});
    }),
  );
}
