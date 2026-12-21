import { Play } from "@/components/icons/play-filled";
import { useT } from "@/lib/i18n";
import { clipLength, type SportsClip } from "@/lib/sports/clips";
import { getLeagueLabel } from "@/lib/sports/espn";
import type { FavouriteTeam } from "@/lib/sports/favourites";
import { hubLeague } from "@/lib/sports/hub-data";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { SportsRail } from "./sports-rail";
import { useSportsClips } from "./use-clips";
import "./home-rows.css";

export function HighlightsRow({
  leagueKeys,
  teams,
  onlyMine,
  active,
  refresh,
}: {
  leagueKeys: readonly string[];
  teams: readonly FavouriteTeam[];
  onlyMine: boolean;
  active: boolean;
  refresh: number;
}) {
  const t = useT();
  const { openPlayer } = useView();
  const clips = useSportsClips(leagueKeys, teams, onlyMine, active, refresh);
  // ESPN's headlines often say who won.
  const hidden = useSettings().settings.sportsHideScores;
  const nameOf = (clip: SportsClip) => {
    const league = hubLeague(clip.league);
    return hidden
      ? `${t("Highlights")} · ${league ? getLeagueLabel(league) : clip.league}`
      : clip.headline;
  };
  if (!clips.length) return null;
  const play = (clip: SportsClip) =>
    openPlayer({
      meta: {
        // The "vod:" space keeps a two-minute clip out of Continue Watching and history.
        id: `vod:espn-clip:${clip.id}`,
        type: "tv",
        name: nameOf(clip),
        poster: (!hidden && clip.image) || undefined,
        background: (!hidden && clip.image) || undefined,
      },
      url: clip.url,
      title: nameOf(clip),
      subtitle: "ESPN",
      isLive: false,
      suppressCloudSync: true,
      startFromZero: true,
    });
  return (
    <SportsRail title={t("Highlights for you")} count={clips.length}>
      {clips.map((clip) => {
        const league = hubLeague(clip.league);
        return (
          <button
            key={clip.id}
            type="button"
            className="sh-clip"
            onClick={() => play(clip)}
            aria-label={`${t("Play")} · ${nameOf(clip)}`}
          >
            <span className="sh-clip-art" data-covered={hidden || undefined}>
              {clip.image && <img src={clip.image} alt="" loading="lazy" draggable={false} />}
              <span className="sh-clip-play">
                <Play size={18} />
              </span>
              {clip.seconds > 0 && <b>{clipLength(clip.seconds)}</b>}
            </span>
            <strong>{nameOf(clip)}</strong>
            <small>{league ? getLeagueLabel(league) : clip.league}</small>
          </button>
        );
      })}
    </SportsRail>
  );
}
