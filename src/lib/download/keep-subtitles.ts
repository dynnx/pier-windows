import { invoke } from "@tauri-apps/api/core";
import { isAndroidTv } from "@/lib/platform";
import { isJapanese, resolveLangPreference } from "@/lib/player/track-preferences";
import type { Settings } from "@/lib/settings";
import { buildStreamIds } from "@/lib/streams/stream-ids";
import { gatherSubtitleAddons } from "@/lib/subtitles/addon-source";
import {
  extraCtx,
  isAllowedSubtitleUrl,
  streamHintsOf,
} from "@/lib/subtitles/fetch-into-player";
import { normalizeLang } from "@/lib/subtitles/language";
import { prepareSubtitle } from "@/lib/subtitles/prepare";
import { subtitleTrackDownloadHeaders } from "@/lib/subtitles/provider-auth";
import { releaseOf, subtitleStreamDescriptor } from "@/lib/subtitles/provider-label";
import { rankSubtitleCandidates, searchSubtitles } from "@/lib/subtitles/search";
import type { SubResult } from "@/lib/subtitles/types";
import { watchlistImdbId } from "@/lib/watchlist-cloud-id";
import { downloadPlayerSrc } from "./player-src";
import type { DownloadItem } from "./downloads-store";

const LANGUAGES = 3;
const TRIES = 3;

/**
 * Fetches subtitles for a saved video while there is still a connection, and
 * keeps the best one of each of the viewer's languages next to it.
 */
export async function keepSubtitles(
  item: DownloadItem,
  settings: Settings,
  authKey: string | null,
): Promise<number> {
  const wanted = resolveLangPreference(settings.preferredSubLangs, settings.preferredLanguages);
  const spoken = wanted.filter((lang) => !isJapanese(lang));
  const langs = (spoken.length > 0 ? spoken : wanted).slice(0, LANGUAGES);
  const episode =
    item.season != null && item.episode != null
      ? { season: item.season, episode: item.episode }
      : undefined;
  const src = downloadPlayerSrc(
    { id: item.metaId, name: item.title, type: episode ? "series" : "movie" },
    episode,
    item,
  );
  if (item.sourceRef) src.streamRef = { ...item.sourceRef, ...src.streamRef };
  const imdbId = await watchlistImdbId(item.metaId);
  const enabled = settings.subProvidersEnabled ?? {};
  const wyzie = enabled.wyzie === true && !!settings.wyzieApiKey;
  const hints = streamHintsOf(src);
  const found = await searchSubtitles(
    {
      imdbId: imdbId ?? undefined,
      stremioId: item.metaId,
      candidateIds: buildStreamIds(item.metaId, episode, imdbId),
      type: episode ? "series" : "movie",
      title: item.title,
      season: episode?.season,
      episode: episode?.episode,
      langs,
      filename: subtitleStreamDescriptor(src.streamRef),
    },
    {
      providers: {
        wyzie,
        addons: enabled.addons !== false,
        opensubtitles: enabled.opensubtitles !== false,
      },
      wyzieApiKey: wyzie ? settings.wyzieApiKey : null,
      addons: enabled.addons === false ? [] : await gatherSubtitleAddons(authKey).catch(() => []),
      preferredLangs: langs,
      streamHints: hints,
      extra: extraCtx(settings, false, false),
    },
  );
  const usable = found.filter(isAllowedSubtitleUrl);
  let kept = 0;
  for (const lang of langs) {
    if (await keepOne(item, lang, rankSubtitleCandidates(usable, [lang], hints))) kept += 1;
  }
  return kept;
}

async function keepOne(item: DownloadItem, lang: string, best: SubResult[]): Promise<boolean> {
  for (const result of best.slice(0, TRIES)) {
    try {
      const ready = await prepareSubtitle({
        url: result.url,
        format: result.format,
        encoding: result.encoding,
        language: result.lang,
        season: item.season ?? undefined,
        episode: item.episode ?? undefined,
        release: releaseOf(result) ?? undefined,
        filename: result.rawFilename,
        allowLocalNetwork: result.localTrusted === true,
        requestHeaders: subtitleTrackDownloadHeaders(
          result.downloadAuth,
          result.url,
          result.localTrusted !== true,
        ),
      });
      const { format, text } = ready;
      ready.cleanup();
      await invoke("subtitles_keep", {
        video: item.path,
        lang: normalizeLang(lang) || normalizeLang(result.lang),
        format,
        text,
      });
      return true;
    } catch (error) {
      console.warn("[downloads] subtitle not kept", error);
    }
  }
  return false;
}

type Beside = { lang: string; format: string; text: string };

/** The subtitles kept next to a saved video, as the player takes them. */
export async function subtitlesBeside(
  url: string,
): Promise<Array<{ url: string; lang: string; trustedSource: true }>> {
  if (!url.startsWith("/") || !isAndroidTv()) return [];
  const found = await invoke<Beside[]>("subtitles_beside", { video: url }).catch(() => []);
  return found.map(({ lang, text }) => {
    const file = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    // The player reads it as it opens the video.
    setTimeout(() => URL.revokeObjectURL(file), 60_000);
    return { url: file, lang, trustedSource: true };
  });
}
