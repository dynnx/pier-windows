import { metaLooksAnime } from "@/lib/anime-detect";
import { topMovies, topSeries, type Meta } from "@/lib/cinemeta";
import { GENRE_MOVIE_TO_TV, MOVIE_GENRES, shuffle } from "@/lib/feed/tags";
import { tmdbDiscover } from "@/lib/providers/tmdb";
import { readLocalEntries } from "@/lib/watchlist";
import { buildDeck, interleave, type SwipeCard } from "./deck";

/** "watchlist", "popular", or a genre from `SWIPE_GENRES`. */
export type SwipeSource = string;

export const SWIPE_GENRES = [
  "Action",
  "Adventure",
  "Animation",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Fantasy",
  "Horror",
  "Mystery",
  "Romance",
  "Sci-Fi",
  "Thriller",
] as const;

export type SwipeAllowed = { movies: boolean; shows: boolean; anime: boolean };

/** Loads a shuffled deck from lists Pier already uses. An empty deck means nothing was found. */
export async function loadSwipeDeck(
  source: SwipeSource,
  allowed: SwipeAllowed,
  tmdbKey: string,
): Promise<SwipeCard[]> {
  const card = (meta: Meta) => ({
    id: meta.id,
    type: meta.type,
    name: meta.name,
    poster: meta.poster,
    year: meta.releaseInfo?.match(/\d{4}/)?.[0],
  });
  if (source === "watchlist")
    return buildDeck(
      shuffle(
        readLocalEntries()
          .filter((entry) => (entry.type === "movie" ? allowed.movies : allowed.shows))
          .filter((entry) => allowed.anime || !metaLooksAnime(entry as Meta))
          .map((entry) => card(entry as Meta)),
      ),
    );

  const load = async (type: "movie" | "series"): Promise<Meta[]> => {
    if (!(type === "movie" ? allowed.movies : allowed.shows)) return [];
    const genre = source === "popular" ? undefined : source;
    const movieId = genre ? MOVIE_GENRES[genre] : undefined;
    const id = type === "movie" || movieId == null ? movieId : GENRE_MOVIE_TO_TV[movieId];
    // Some genres, such as horror, have no counterpart for shows.
    if (genre && id == null) return [];
    const page = (n: number) =>
      tmdbDiscover(tmdbKey, type === "movie" ? "movie" : "tv", {
        ...(id == null ? {} : { with_genres: String(id) }),
        sort_by: "popularity.desc",
        include_adult: "false",
        "vote_count.gte": "100",
        page: String(n),
      }).catch(() => [] as Meta[]);
    const found = (await Promise.all([page(1), page(2)])).flat();
    if (found.length > 0) return found;
    return (type === "movie" ? topMovies : topSeries)(genre).catch(() => [] as Meta[]);
  };
  const usable = (list: Meta[]) =>
    shuffle(list.filter((meta) => allowed.anime || !metaLooksAnime(meta))).map(card);
  const [movies, shows] = await Promise.all([load("movie"), load("series")]);
  return buildDeck(interleave(usable(movies), usable(shows)));
}
