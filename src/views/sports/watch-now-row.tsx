import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Grid2x2 } from "lucide-react";
import { useT } from "@/lib/i18n";
import { useView } from "@/lib/view";
import type { SportsGame } from "@/lib/sports/espn";
import { isLiveNow } from "@/lib/sports/front-page";
import { queueForMultiview } from "@/lib/multiview/store";
import { requestLiveMode, supportsMultiview } from "@/views/live/view-mode-toggle";
import { findWatchableGames, gamesToWatch, type WatchableGame } from "@/lib/sports/watch-now";
import { GameList } from "./front-page";
import { useAttachments } from "./source-store";
import { fixtureLabelOf, useChannelPlayer, useWatchGame } from "./watch-flow";
import { useSportsChannelIndex } from "./watch-sources";

/** How many games one multiview can hold. */
const MULTIVIEW_MAX = 4;

type Props = {
  games: SportsGame[];
  active: boolean;
  /** Where the "Watch 3 at once" button goes: the heading of the list of live games. */
  multiviewTarget?: HTMLElement | null;
  /** Only that button, without the list. */
  onlyMultiview?: boolean;
};

/** Live and about-to-start games the viewer's own Live TV channels should be showing. */
export function WatchNowRow({ games, active, ...rest }: Props) {
  const [minute, setMinute] = useState(0);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setMinute((n) => n + 1), 60_000);
    return () => clearInterval(timer);
  }, [active]);
  const due = useMemo(() => gamesToWatch(games), [games, minute]);
  // The channel index reads every playlist, so it is only built when a game could use it.
  return active && due.length ? <MatchedGames games={due} {...rest} /> : null;
}

function MatchedGames({
  games,
  multiviewTarget,
  onlyMultiview,
}: Pick<Props, "games" | "multiviewTarget" | "onlyMultiview">) {
  const t = useT();
  const { setView } = useView();
  const index = useSportsChannelIndex();
  const attachments = useAttachments();
  const watchGame = useWatchGame(index);
  const playChannel = useChannelPlayer();
  const [found, setFound] = useState<WatchableGame[]>([]);
  useEffect(() => {
    if (!index.channels.length) return;
    const controller = new AbortController();
    findWatchableGames(games, index, attachments.channels, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setFound(next);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [games, index, attachments.channels]);
  // Read from the board, so a score that moved or was covered since the match is right.
  const current = found.flatMap((item) => {
    const game = games.find((entry) => entry.id === item.game.id);
    return game ? [{ ...item, game }] : [];
  });
  if (!current.length) return null;
  const together = multiviewChannels(current);
  const button = together.length > 1 && supportsMultiview() && (
    <button
      type="button"
      className="sh-button"
      onClick={() => {
        for (const { match } of together)
          queueForMultiview({ name: match.channel.name, url: match.channel.url });
        requestLiveMode("multiview");
        setView("live");
      }}
    >
      <Grid2x2 size={16} aria-hidden="true" />
      {t("Watch {n} at once", { n: together.length })}
    </button>
  );
  if (onlyMultiview) return button ? <div className="sfp-multiview">{button}</div> : null;
  const matchOf = (game: SportsGame) => current.find((item) => item.game === game)?.match;
  return (
    <>
      {button && multiviewTarget && createPortal(button, multiviewTarget)}
      <GameList
        title={t("Watch now")}
        games={current.map((item) => item.game)}
        onOpen={(game) => {
          const match = matchOf(game);
          if (!watchGame(game) && match) playChannel(match.channel, fixtureLabelOf(game));
        }}
        labelFor={(game) => {
          const match = matchOf(game);
          return `${t("Watch")} · ${fixtureLabelOf(game)} · ${match?.label ?? ""}`;
        }}
        metaFor={(game) => {
          const match = matchOf(game);
          if (!match) return null;
          const sure = match.tier === "exact" || match.reasons.some((r) => r.kind === "listing");
          return `${sure ? "" : `${t("Maybe")} · `}${match.label || match.channel.name}`;
        }}
      />
    </>
  );
}

/** The channels of the games being played, one each, as many as multiview holds. */
export function multiviewChannels(games: WatchableGame[]): WatchableGame[] {
  const seen = new Set<string>();
  return games
    .filter(({ game, match }) => {
      if (!isLiveNow(game) || !match.channel.url || seen.has(match.channel.id)) return false;
      seen.add(match.channel.id);
      return true;
    })
    .slice(0, MULTIVIEW_MAX);
}
