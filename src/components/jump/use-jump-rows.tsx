import { useMemo, type ReactNode } from "react";
import { Layers, Settings2 } from "lucide-react";
import { useSidebarNavigation } from "@/chrome/context-page-navigation";
import { metaLooksAnime } from "@/lib/anime-detect";
import type { Meta } from "@/lib/cinemeta";
import { useContinueWatching, type CwCard } from "@/lib/continue-watching";
import { animeHitMetaId } from "@/components/search/anime-hit-meta";
import { useT } from "@/lib/i18n";
import { useEnabledPlaylists } from "@/lib/iptv/playlists-store";
import { jumpKinds, scoreJump, type JumpKind, type JumpRow } from "@/lib/jump/jump-rank";
import { searchLiveTvChannels, type SearchResults } from "@/lib/search";
import { getLeagueLabel, LEAGUES } from "@/lib/sports/espn-leagues";
import {
  cachedLeagueTeams,
  leagueOf,
  useFavourites,
  type SportsTeam,
} from "@/lib/sports/favourites";
import { askForTeam, findGame } from "@/lib/sports/open-found";
import { openSwipe } from "@/lib/swipe/swipe-store";
import { useView } from "@/lib/view";
import { useNavSearch } from "@/views/settings/nav";
import { settingsAnchor } from "@/views/settings/shared";

export type JumpItem = JumpRow & {
  icon?: ReactNode;
  run: () => void;
};

const CW_LIMIT = 12;

function metaRow(meta: Meta, open: (meta: Meta) => void): JumpItem {
  return {
    id: `meta:${meta.id}`,
    kind: meta.type === "series" ? "show" : "movie",
    label: meta.name,
    detail: meta.releaseInfo?.slice(0, 4),
    image: meta.poster,
    run: () => open(meta),
  };
}

/** Everything the jump bar can offer for `query`: what this computer knows, and what came back. */
export function useJumpRows(
  query: string,
  results: SearchResults | null,
): { local: JumpItem[]; online: JumpItem[] } {
  const t = useT();
  const { entries, policy, kid } = useSidebarNavigation();
  const { setView, openSettings, openMeta, openManga, openEBook, openPlayer, openMatchDetail } =
    useView();
  const recents = useContinueWatching(undefined, CW_LIMIT);
  const playlists = useEnabledPlaylists();
  const favourites = useFavourites();
  const asked = query.trim();
  const settingHits = useNavSearch(asked.toLowerCase());

  const open = entries.filter((entry) => !entry.gated);
  const openKey = open.map((entry) => entry.item.id).join(",");
  const kinds = useMemo(
    () =>
      jumpKinds({
        kid: !!kid,
        locked: policy.locked,
        pages: new Set(openKey.split(",")),
        hiddenTabs: policy.hiddenTabs,
        hideContent: policy.hideContent,
      }),
    [kid, policy.locked, policy.hiddenTabs, policy.hideContent, openKey],
  );
  const kindKey = [...kinds].join(",");

  const teams = useMemo(() => {
    if (!kinds.has("team") || asked.length < 2) return [];
    const known = new Map<string, SportsTeam>();
    for (const team of favourites.teams)
      known.set(`${team.leagueKey}:${team.id}`, { ...team, shortName: team.name });
    for (const league of LEAGUES)
      for (const team of cachedLeagueTeams(league.key))
        if (!known.has(`${team.leagueKey}:${team.id}`))
          known.set(`${team.leagueKey}:${team.id}`, team);
    return [...known.values()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kindKey, asked.length < 2, favourites]);

  const local = useMemo<JumpItem[]>(() => {
    const recentRow = (card: CwCard): JumpItem => ({
      id: `recent:${card.id}`,
      kind: "recent",
      label: card.name,
      detail:
        card.season != null && card.episode != null
          ? `S${card.season} E${card.episode}`
          : undefined,
      image: card.poster,
      run: () =>
        openMeta(
          { id: card.id, type: card.type, name: card.name, poster: card.poster } as Meta,
          card.season != null && card.episode != null
            ? { episodeHint: { season: card.season, episode: card.episode } }
            : undefined,
        ),
    });
    const recentRows = recents
      .filter(
        (card) =>
          kinds.has(card.type === "series" ? "show" : "movie") &&
          (!card.isAnime || kinds.has("anime")),
      )
      .map(recentRow);
    const pages = open.map<JumpItem>(({ item }) => ({
      id: `page:${item.id}`,
      kind: "page",
      label: t(item.label),
      words: [item.id],
      icon: item.render(false),
      run: () => (item.view === "settings" ? openSettings() : setView(item.view)),
    }));
    const actions: JumpItem[] =
      kinds.has("movie") || kinds.has("show")
        ? [
            {
              id: "action:swipe",
              kind: "action",
              label: t("Swipe to choose"),
              words: ["swipe", "pick", "match", "together", "decide"],
              icon: <Layers size={18} strokeWidth={1.8} aria-hidden />,
              run: openSwipe,
            },
          ]
        : [];
    if (!asked) return [...(kinds.has("recent") ? recentRows.slice(0, 5) : []), ...pages];

    const rows: JumpItem[] = [...pages, ...actions, ...recentRows];
    if (kinds.has("setting")) {
      for (const section of (settingHits.matches ?? []).slice(0, 12))
        rows.push({
          id: `setting:${section.id}`,
          kind: "setting",
          label: t(section.label),
          words: section.keywords,
          icon: <Settings2 size={18} strokeWidth={1.8} aria-hidden />,
          run: () => openSettings(section.id),
        });
      for (const option of (settingHits.optionMatches ?? []).slice(0, 12))
        rows.push({
          id: `setting:${option.section}:${option.tab ?? ""}:${option.label}`,
          kind: "setting",
          label: t(option.label),
          words: option.keywords,
          icon: <Settings2 size={18} strokeWidth={1.8} aria-hidden />,
          run: () =>
            openSettings(
              option.section,
              option.tab,
              settingsAnchor(option.anchorTitle ?? option.label),
            ),
        });
    }
    if (kinds.has("channel"))
      for (const hit of searchLiveTvChannels(asked, playlists))
        rows.push({
          id: `channel:${hit.playlistId}:${hit.channelId}`,
          kind: "channel",
          label: hit.name,
          detail: hit.group ?? undefined,
          image: hit.logo,
          found: true,
          run: () =>
            openPlayer({
              meta: {
                id: `iptv:${hit.channelId}`,
                type: "tv",
                name: hit.name,
                poster: hit.logo ?? undefined,
                logo: hit.logo ?? undefined,
                background: hit.logo ?? undefined,
                description: hit.group ? `Live channel · ${hit.group}` : "Live channel",
                releaseInfo: "Live",
              },
              url: hit.url,
              title: hit.name,
              subtitle: hit.group ?? "Live",
              notWebReady: true,
            }),
        });
    for (const team of teams) {
      const league = leagueOf(team.leagueKey);
      rows.push({
        id: `team:${team.leagueKey}:${team.id}`,
        kind: "team",
        label: team.name,
        detail: league && getLeagueLabel(league),
        image: team.logo,
        words: [team.shortName, team.abbr, ...(team.aliases ?? [])].filter(Boolean),
        run: () => {
          askForTeam(team);
          setView("sports");
        },
      });
    }
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, kindKey, openKey, recents, settingHits, playlists, teams, t]);

  const online = useMemo<JumpItem[]>(() => {
    if (!results || !asked || results.query !== asked) return [];
    const rows: JumpItem[] = [];
    // A title already in the list as a recent one is not shown twice.
    const titles = new Set(
      local
        .filter((row) => row.kind === "recent" && scoreJump(asked, row) > 0)
        .map((row) => row.id.slice("recent:".length)),
    );
    const add = (meta: Meta, exact?: boolean) => {
      if (titles.has(meta.id)) return;
      titles.add(meta.id);
      if (meta.type === "anime" || metaLooksAnime(meta)) {
        if (!kinds.has("anime")) return;
      }
      const row = metaRow(meta, (m) => openMeta(m, exact ? { exact: true } : undefined));
      rows.push(meta.type === "anime" ? { ...row, kind: "anime" } : row);
    };
    if (results.topMatch) add(results.topMatch.meta);
    for (const meta of [...results.movies, ...results.series]) add(meta);
    for (const hit of results.anime)
      add(
        {
          id: animeHitMetaId(hit),
          type: "anime",
          name: hit.name,
          poster: hit.poster ?? undefined,
          background: hit.background ?? hit.poster ?? undefined,
          description: hit.overview,
          releaseInfo: hit.year ?? undefined,
          imdbRating: hit.score > 0 ? hit.score.toFixed(1) : undefined,
          malId: hit.malId || undefined,
          animeFormat: hit.format ?? undefined,
        } as Meta,
        true,
      );
    for (const manga of [...results.manga, ...results.comics])
      rows.push({
        id: `manga:${manga.id}`,
        kind: "manga",
        label: manga.title,
        detail: manga.year ? String(manga.year) : undefined,
        image: manga.cover,
        words: [manga.altTitle ?? "", ...(manga.altTitles ?? [])].filter(Boolean),
        run: () => openManga(manga.id),
      });
    for (const book of results.ebooks)
      rows.push({
        id: `book:${book.id}`,
        kind: "book",
        label: book.title,
        detail: book.authors[0],
        image: book.cover,
        words: [book.altTitle ?? "", ...book.authors].filter(Boolean),
        run: () => openEBook(book.id),
      });
    for (const event of results.sports)
      rows.push({
        id: `event:${event.id}`,
        kind: "event",
        label: event.name,
        detail: event.league,
        image: event.badge,
        found: true,
        run: () =>
          void findGame(event).then((found) =>
            found ? openMatchDetail(found.game, found.related) : setView("sports"),
          ),
      });
    return rows.filter((row) => kinds.has(row.kind as JumpKind));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, kindKey, results, local]);

  return { local: local.filter((row) => kinds.has(row.kind)), online };
}
