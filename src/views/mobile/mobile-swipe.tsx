import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { SwipeCards, SwipeMatch } from "@/components/swipe/swipe-cards";
import { useT } from "@/lib/i18n";
import type { SwipeShared } from "@/lib/swipe/swipe-store";
import { useMobileRemote } from "./mobile-remote";

/** Swipe to choose on a connected phone. Opens when the computer starts a game, and ends with it. */
export function MobileSwipe() {
  const { snapshot } = useMobileRemote();
  const [left, setLeft] = useState<string | null>(null);
  const game = snapshot.swipe;
  if (!game || game.id === left) return null;
  return <Game key={game.id} game={game} onLeave={() => setLeft(game.id)} />;
}

function Game({ game, onLeave }: { game: SwipeShared; onLeave: () => void }) {
  const t = useT();
  const { connected, sendCommand } = useMobileRemote();
  // Answers given here, so the next title shows at once and a dropped connection loses none.
  const [mine, setMine] = useState<Record<string, boolean>>({});
  const done = new Set([...game.answered, ...Object.keys(mine)]);
  const open = game.cards.filter((card) => !done.has(card.id));
  const match = game.cards.find((card) => card.id === game.match);

  useEffect(() => {
    if (!connected) return;
    sendCommand({ action: "swipeJoin", game: game.id });
    for (const [id, like] of Object.entries(mine))
      if (!game.answered.includes(id))
        sendCommand({ action: "swipeVote", game: game.id, id, like });
    // Only when the connection comes back. The computer keeps the first answer for a title.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

  const answer = useCallback(
    (id: string, like: boolean) => {
      setMine((was) => ({ ...was, [id]: like }));
      sendCommand({ action: "swipeVote", game: game.id, id, like });
    },
    [game.id, sendCommand],
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("Swipe to choose")}
      className="absolute inset-0 z-40 flex flex-col overflow-hidden bg-canvas px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(8px,env(safe-area-inset-top))]"
    >
      <div className="flex h-12 shrink-0 items-center text-[13px] text-ink-subtle">
        {!match && open.length > 0 && (
          <span>
            {t("{n} of {total}", {
              n: game.cards.length - open.length + 1,
              total: game.cards.length,
            })}
          </span>
        )}
        <button
          type="button"
          aria-label={t("common.close")}
          onClick={onLeave}
          className="-me-3 ms-auto flex h-11 w-11 items-center justify-center rounded-full text-ink-muted"
        >
          <X size={20} strokeWidth={1.9} aria-hidden />
        </button>
      </div>
      {match ? (
        <SwipeMatch
          card={match}
          onPlay={() => sendCommand({ action: "swipePlay", game: game.id })}
        />
      ) : open.length > 0 ? (
        <SwipeCards card={open[0]} next={open[1] ?? null} onAnswer={answer} />
      ) : (
        <p role="status" className="m-auto text-[20px] font-semibold text-ink">
          {t("Waiting for the other person")}
        </p>
      )}
    </div>
  );
}
