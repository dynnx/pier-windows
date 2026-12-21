import { shortScore } from "@/lib/sports/front-page";
import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { useT, useUiLanguage } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { useSportsEnabled } from "@/lib/sports/enabled";
import type { SportsGame } from "@/lib/sports/espn-types";
import { useFavourites } from "@/lib/sports/favourites";
import { isLiveNow } from "@/lib/sports/front-page";
import { gameKey } from "@/lib/sports/hub-cache";
import { dayStamp, HUB_DEFAULTS, HUB_LEAGUES } from "@/lib/sports/hub-data";
import { selectedSportsLeagues } from "@/lib/sports/personalization";
import { stripGames, stripLeagues } from "@/lib/sports/score-strip";
import { useWindowFullscreen } from "@/lib/use-window-fullscreen";
import { useView } from "@/lib/view";
import { useSportsHub } from "@/views/sports/use-hub";
import "./score-strip.css";

/** Live scores on every page. Nothing is asked for while it is off, hidden or full screen. */
export function ScoreStrip() {
  const enabled = useSportsEnabled();
  const fullscreen = useWindowFullscreen();
  return enabled && !fullscreen ? <Scores /> : null;
}

function Scores() {
  const t = useT();
  const locale = useUiLanguage();
  const { settings, update } = useSettings();
  const { openMatchDetail } = useView();
  const fav = useFavourites();
  const [today, setToday] = useState(() => dayStamp(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setToday(dayStamp(new Date())), 60_000);
    return () => clearInterval(timer);
  }, []);
  const leagues = useMemo(
    () =>
      stripLeagues(
        fav.teams,
        selectedSportsLeagues(
          HUB_LEAGUES,
          settings.sportsLeagues,
          !!fav.personalized,
          HUB_DEFAULTS,
        ),
      ),
    [fav.teams, fav.personalized, settings.sportsLeagues],
  );
  const board = useSportsHub(leagues, today, true, 0, "day");
  const games = useMemo(
    () => stripGames(board.games, fav.teams, Date.now()),
    [board.games, fav.teams],
  );
  if (!games.length) return null;
  const when = (game: SportsGame) =>
    isLiveNow(game)
      ? game.detail || t("Live")
      : game.state === "pre"
        ? game.dateOnly === undefined
          ? new Date(game.startMs).toLocaleTimeString(locale, {
              hour: "numeric",
              minute: "2-digit",
            })
          : t("Time TBA")
        : game.detail || t("Final");
  return (
    <section className="score-strip" aria-label={t("Scores")}>
      <ul>
        {games.map((game) => (
          <li key={gameKey(game)}>
            <button
              type="button"
              onClick={() => openMatchDetail(game)}
              aria-label={[
                `${game.away.name} ${game.away.score}`,
                `${game.home.name} ${game.home.score}`,
                when(game),
              ].join(", ")}
            >
              {[game.away, game.home].map((side, i) => (
                <span key={i}>
                  {side.logo && <img src={side.logo} alt="" draggable={false} loading="lazy" />}
                  {side.abbr || side.name}
                  {game.state !== "pre" && <b>{shortScore(side.score)}</b>}
                </span>
              ))}
              <small data-live={isLiveNow(game) || undefined}>{when(game)}</small>
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="score-strip-off"
        aria-label={t("Turn off the score strip")}
        title={t("Turn off the score strip")}
        onClick={() => update({ sportsScoreStrip: false })}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </section>
  );
}
