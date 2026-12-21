import { useState } from "react";
import { useT } from "@/lib/i18n";
import { useTeamSchedule } from "@/lib/sports/favourites";
import { useCoveredScores } from "@/lib/sports/hide-scores";
import type { TeamIdentity } from "@/lib/sports/team-profile";
import { useView } from "@/lib/view";
import { GameList } from "./front-page";
import "./hub.css";

/** A team's coming games, then its results, newest first. A game opens its own page. */
export function TeamSchedule({
  leagueKey,
  team,
  onClose,
}: {
  leagueKey: string;
  team: TeamIdentity;
  onClose: () => void;
}) {
  const t = useT();
  const { openMatchDetail } = useView();
  const { games: published, loading } = useTeamSchedule({ leagueKey, id: team.id });
  const games = useCoveredScores(published);
  const [now] = useState(() => Date.now());
  const played = games.filter((game) => game.state === "post").reverse();
  const coming = games.filter(
    (game) => game.state === "in" || (game.state === "pre" && game.startMs > now - 86_400_000),
  );
  const open = (game: (typeof games)[number]) => {
    onClose();
    openMatchDetail(game);
  };
  if (!played.length && !coming.length)
    return (
      <p className="sh-team-profile-empty" role="status">
        {t(loading ? "Loading team details…" : "No fixtures scheduled")}
      </p>
    );
  return (
    <div className="sports-hub sh-team-schedule">
      <GameList title={t("Coming up")} games={coming} onOpen={open} />
      <GameList title={t("Results")} games={played} onOpen={open} limit={10} />
    </div>
  );
}
