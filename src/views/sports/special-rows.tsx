import { useEffect, useState } from "react";
import { useT, useUiLanguage } from "@/lib/i18n";
import type { SportsGame } from "@/lib/sports/espn";
import {
  fetchChristmasGames,
  fetchCollegePlayoff,
  fetchNflRace,
  showsChristmasGames,
  showsPlayoffs,
  type BracketRound,
  type PlayoffConference,
  type PlayoffTeam,
} from "@/lib/sports/specials";
import { useCoveredScores, useGameCover } from "@/lib/sports/hide-scores";
import { GameList } from "./front-page";
import { EventLogo } from "./hub-cards";
import { SportsRail } from "./sports-rail";
import { TeamProfileLink } from "./team-profile-link";
import { kickoffLabel } from "./team-row";
import "./special-rows.css";

/** Christmas Day's NBA and NFL games, from 1 December until the day is over. */
export function ChristmasRow({
  leagueKeys,
  filter,
  onOpen,
  active,
  refresh,
}: {
  leagueKeys: readonly string[];
  filter: (games: SportsGame[]) => SportsGame[];
  onOpen: (game: SportsGame) => void;
  active: boolean;
  refresh: number;
}) {
  const t = useT();
  const [games, setGames] = useState<SportsGame[]>([]);
  const picked = leagueKeys.filter((key) => key === "NBA" || key === "NFL").join("|");
  const shown = showsChristmasGames(new Date()) && !!picked;
  useEffect(() => {
    if (!active || !shown) return;
    const controller = new AbortController();
    fetchChristmasGames(picked.split("|"), new Date(), controller.signal)
      .then((next) => {
        if (!controller.signal.aborted && next.length) setGames(next);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [picked, shown, active, refresh]);
  const covered = useCoveredScores(games);
  if (!shown) return null;
  return <GameList title={t("Christmas Day")} games={filter(covered)} onOpen={onOpen} />;
}

/** The NFL seeds and the College Football Playoff bracket, for the one(s) the viewer picked. */
export function PlayoffRow({
  leagueKeys,
  onOpen,
  active,
  refresh,
}: {
  leagueKeys: readonly string[];
  onOpen: (game: SportsGame) => void;
  active: boolean;
  refresh: number;
}) {
  const t = useT();
  const nfl = leagueKeys.includes("NFL");
  const college = leagueKeys.includes("NCAAF");
  const shown = showsPlayoffs(new Date()) && (nfl || college);
  const [race, setRace] = useState<PlayoffConference[]>([]);
  const [bracket, setBracket] = useState<BracketRound[]>([]);
  useEffect(() => {
    if (!active || !shown) return;
    const controller = new AbortController();
    const keep =
      <T,>(set: (value: T[]) => void) =>
      (value: T[]) => {
        if (!controller.signal.aborted && value.length) set(value);
      };
    if (nfl)
      fetchNflRace(controller.signal)
        .then(keep(setRace))
        .catch(() => {});
    if (college)
      fetchCollegePlayoff(controller.signal)
        .then(keep(setBracket))
        .catch(() => {});
    return () => controller.abort();
  }, [nfl, college, shown, active, refresh]);
  const conferences = nfl ? race : [];
  const rounds = college ? bracket : [];
  if (!shown || !(conferences.length || rounds.length)) return null;
  return (
    <SportsRail title={t("Playoff picture")}>
      {conferences.map((conference) => (
        <section key={conference.abbr} className="sh-playoff-card">
          <h3>
            NFL · {conference.abbr}
            <small>{t("Seeds today")}</small>
          </h3>
          {conference.inToday.map((team) => (
            <SeedRow key={team.id} team={team} />
          ))}
          {conference.hunting.length > 0 && (
            <>
              <h4>{t("In the hunt")}</h4>
              <span className="sh-playoff-hunt">
                {conference.hunting.map((team) => (
                  <span key={team.id} title={`${team.name} · ${team.record}`}>
                    <EventLogo side={{ ...team, score: "", winner: false }} sport="football" />
                    <small>{team.record}</small>
                  </span>
                ))}
              </span>
            </>
          )}
        </section>
      ))}
      {rounds.map((round) => (
        <section key={round.name} className="sh-playoff-card">
          <h3>
            {t("College Football Playoff")}
            <small>{t(round.name)}</small>
          </h3>
          {round.games.map(({ game, bowl }) => (
            <BracketGame key={game.id} game={game} bowl={bowl} onOpen={onOpen} />
          ))}
        </section>
      ))}
    </SportsRail>
  );
}

function SeedRow({ team }: { team: PlayoffTeam }) {
  return (
    <TeamProfileLink
      className="sh-playoff-seed"
      team={{ id: team.id, name: team.name, logo: team.logo, league: "NFL" }}
    >
      <b>{team.seed}</b>
      <EventLogo side={{ ...team, score: "", winner: false }} sport="football" />
      <strong>{team.name}</strong>
      {team.clinchCode && <i title={team.clinch}>{team.clinchCode}</i>}
      <small>{team.record}</small>
    </TeamProfileLink>
  );
}

function BracketGame({
  game: real,
  bowl,
  onOpen,
}: {
  game: SportsGame;
  bowl: string;
  onOpen: (game: SportsGame) => void;
}) {
  const t = useT();
  const locale = useUiLanguage();
  const { game } = useGameCover(real);
  const known = [game.away, game.home].some((side) => side.name && side.name !== "TBD");
  return (
    <button
      type="button"
      className="sh-playoff-game"
      disabled={!known}
      onClick={() => onOpen(game)}
    >
      <small>
        {game.state === "pre" ? kickoffLabel(game.startMs, locale) : game.detail}
        {bowl && ` · ${bowl}`}
      </small>
      {[game.away, game.home].map((side, i) => (
        <span key={i}>
          {side.name === "TBD" || !side.name ? (
            <em>{t("To be decided")}</em>
          ) : (
            <>
              <EventLogo side={side} sport="football" />
              {side.rank ? <small>#{side.rank}</small> : null}
              <strong>{side.name}</strong>
              {game.state !== "pre" && <b>{side.score}</b>}
            </>
          )}
        </span>
      ))}
    </button>
  );
}
