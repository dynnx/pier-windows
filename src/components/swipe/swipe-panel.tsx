import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useContinueWatching } from "@/lib/continue-watching";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import {
  answered,
  matchedCard,
  nextCard,
  noMatch,
  ROUND,
  turnOf,
  type Person,
  type SwipeCard,
  type SwipeGame,
} from "@/lib/swipe/deck";
import {
  beginSwipe,
  closeSwipe,
  resetSwipe,
  swipeUndo,
  swipeVote,
  swipeWithoutPhone,
  useSwipe,
} from "@/lib/swipe/swipe-store";
import {
  loadSwipeDeck,
  SWIPE_GENRES,
  type SwipeAllowed,
  type SwipeSource,
} from "@/lib/swipe/titles";
import { SWIPE_MAIN, SWIPE_QUIET, SWIPE_TITLE, SwipeCards, SwipeMatch } from "./swipe-cards";
import { SwipeInvite } from "./swipe-invite";

const IN_APP = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export function SwipePanel({ allowed }: { allowed: SwipeAllowed }) {
  const t = useT();
  const { game, phone, joined, playAsked } = useSwipe();
  const recents = useContinueWatching(undefined, 60);
  const root = useRef<HTMLDivElement>(null);
  const match = game ? matchedCard(game) : null;
  const step = !game ? "setup" : match ? "match" : phone && !joined ? "invite" : "cards";

  const play = useCallback(
    (card: SwipeCard) => {
      const seen = recents.find((r) => r.id === card.id);
      const at =
        card.type === "series" ? { season: seen?.season ?? 1, episode: seen?.episode ?? 1 } : {};
      closeSwipe();
      // The same way in as Play on a phone remote, so files on this computer come first too.
      window.dispatchEvent(
        new CustomEvent("harbor:remote-open", {
          detail: {
            action: "playMeta",
            metaId: card.id,
            metaType: card.type,
            name: card.name,
            poster: card.poster,
            resume: true,
            ...at,
          },
        }),
      );
    },
    [recents],
  );
  useEffect(() => {
    if (playAsked && match) play(match);
  }, [match, play, playAsked]);

  // Each step begins on its main button, or on the panel itself where the arrow keys answer.
  useEffect(() => {
    const main = root.current?.querySelector<HTMLElement>("[data-swipe-main]");
    (step === "match" && main ? main : root.current)?.focus();
  }, [step]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeSwipe();
      return;
    }
    if (e.key !== "Tab" || !root.current) return;
    const stops = [...root.current.querySelectorAll<HTMLElement>("button, input")].filter(
      (el) => !el.matches(":disabled") && (!el.matches("[type=radio]") || el.matches(":checked")),
    );
    const at = stops.indexOf(document.activeElement as HTMLElement);
    const leaving = e.shiftKey ? at <= 0 : at === stops.length - 1;
    if (!leaving) return;
    e.preventDefault();
    stops.at(e.shiftKey ? -1 : 0)?.focus();
  };

  return createPortal(
    <div
      ref={root}
      tabIndex={-1}
      data-swipe
      data-tv-focus-scope="true"
      // Arrow keys answer here instead of moving the focus.
      data-harbor-context-layer
      role="dialog"
      aria-modal="true"
      aria-label={t("Swipe to choose")}
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-[230] flex animate-scrim-in flex-col bg-canvas text-ink outline-none"
    >
      <div data-tauri-drag-region className="flex h-14 shrink-0 items-center justify-end px-4">
        <button
          type="button"
          data-tv-modal-close
          aria-label={t("common.close")}
          onClick={closeSwipe}
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-ink/10 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/60"
        >
          <X size={18} strokeWidth={1.9} aria-hidden />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-8 pb-10">
        {step === "setup" && <Setup allowed={allowed} />}
        {step === "invite" && (
          <SwipeInvite>
            <button type="button" onClick={swipeWithoutPhone} className={SWIPE_QUIET}>
              {t("Take turns on this screen instead")}
            </button>
          </SwipeInvite>
        )}
        {step === "cards" && game && <Round key={game.id} game={game} phone={phone} />}
        {match && (
          <SwipeMatch card={match} onPlay={() => play(match)}>
            <button type="button" onClick={resetSwipe} className={`${SWIPE_QUIET} shrink-0`}>
              {t("Choose again")}
            </button>
          </SwipeMatch>
        )}
      </div>
    </div>,
    document.body,
  );
}

function Setup({ allowed }: { allowed: SwipeAllowed }) {
  const t = useT();
  const { settings, update } = useSettings();
  const [source, setSource] = useState<SwipeSource>("popular");
  const [withPhone, setWithPhone] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "empty">("idle");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const serving = settings.serveWebUi || settings.remoteControlEnabled;

  const start = async () => {
    setState("loading");
    const cards = await loadSwipeDeck(source, allowed, settings.tmdbKey).catch(() => []);
    if (!alive.current) return;
    if (cards.length === 0) setState("empty");
    else beginSwipe(cards, withPhone);
  };

  return (
    <div className="my-auto flex w-full max-w-[520px] flex-col gap-8">
      <div>
        <h2 className={`${SWIPE_TITLE} text-[32px]`}>{t("Swipe to choose")}</h2>
        <p className="mt-1.5 text-[14.5px] text-ink-muted">
          {t("Two people, the same titles. The first one you both like wins.")}
        </p>
      </div>
      <Choice
        name="swipe-source"
        label={t("Titles")}
        value={source}
        onChange={(value) => {
          setSource(value);
          setState("idle");
        }}
        options={[
          ["popular", t("Popular")],
          ["watchlist", t("Watchlist")],
          ...SWIPE_GENRES.map((genre): [string, string] => [genre, t(genre)]),
        ]}
      />
      {IN_APP && (
        <div>
          <Choice
            name="swipe-person"
            label={t("Second person")}
            value={withPhone ? "phone" : "here"}
            onChange={(value) => setWithPhone(value === "phone")}
            options={[
              ["here", t("Takes turns here")],
              ["phone", t("Uses a phone")],
            ]}
          />
          {withPhone && (
            <p className="mt-3 text-[13px] text-ink-subtle">
              {t(
                "The phone has to be on this Wi-Fi. It can also control Pier, like the phone remote.",
              )}
            </p>
          )}
        </div>
      )}
      <div className="flex items-center gap-4">
        <button
          type="button"
          data-swipe-main
          aria-busy={state === "loading" || undefined}
          disabled={state === "loading"}
          onClick={() => {
            if (withPhone && !serving) update({ serveWebUi: true, remoteControlEnabled: true });
            void start();
          }}
          className={SWIPE_MAIN}
        >
          {withPhone && !serving ? t("Turn on the phone remote and start") : t("Start")}
        </button>
        <p role="status" className="text-[13.5px] text-ink-muted">
          {state === "empty" && t("No titles found. Try another one.")}
        </p>
      </div>
    </div>
  );
}

function Choice({
  name,
  label,
  value,
  options,
  onChange,
}: {
  name: string;
  label: string;
  value: string;
  options: [string, string][];
  onChange: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] text-ink-subtle">{label}</legend>
      <div className="flex flex-wrap gap-x-6">
        {options.map(([id, text]) => (
          <label key={id} className="relative cursor-pointer">
            <input
              type="radio"
              name={name}
              value={id}
              checked={value === id}
              onChange={() => onChange(id)}
              className="peer absolute inset-0 cursor-pointer appearance-none opacity-0"
            />
            <span className="flex h-9 items-center rounded text-[14.5px] text-ink-muted decoration-2 underline-offset-[7px] transition-colors hover:text-ink peer-checked:text-ink peer-checked:underline peer-focus-visible:ring-2 peer-focus-visible:ring-ink/60 peer-focus-visible:ring-offset-4 peer-focus-visible:ring-offset-canvas">
              {text}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Round({ game, phone }: { game: SwipeGame; phone: boolean }) {
  const t = useT();
  const turn: Person = phone ? 0 : turnOf(game);
  const [ready, setReady] = useState<Person>(0);
  const readyButton = useRef<HTMLButtonElement>(null);
  const handover = !phone && turn !== ready;
  const card = nextCard(game, turn);
  const over = noMatch(game);

  useEffect(() => {
    if (!handover) readyButton.current?.closest<HTMLElement>("[data-swipe]")?.focus();
    else readyButton.current?.focus();
  }, [handover]);

  if (over)
    return (
      <Message title={t("No match this time")}>
        <button type="button" autoFocus onClick={resetSwipe} className={SWIPE_MAIN}>
          {t("Choose again")}
        </button>
      </Message>
    );
  if (!card) return <Message title={t("Waiting for the phone")} />;
  if (handover)
    return (
      <Message title={t(turn === 0 ? "First person’s turn" : "Second person’s turn")}>
        <button
          ref={readyButton}
          type="button"
          onClick={() => setReady(turn)}
          className={SWIPE_MAIN}
        >
          {t("Ready")}
        </button>
      </Message>
    );

  const done = answered(game, turn);
  // In turns, an earlier round is over: going back would hand the screen over again.
  const canUndo = phone ? done > 0 : done % ROUND > 0;
  const after = game.cards[done + 1];
  return (
    <SwipeCards
      card={card}
      next={!phone && (done + 1) % ROUND === 0 ? null : (after ?? null)}
      keys
      onAnswer={(id, like) => swipeVote(turn, id, like)}
    >
      <div className="relative flex h-9 w-full max-w-[360px] shrink-0 items-center justify-center text-[13px] text-ink-subtle">
        <span>
          {!phone && `${t(turn === 0 ? "First person" : "Second person")} · `}
          {t("{n} of {total}", { n: done + 1, total: game.cards.length })}
        </span>
        <button
          type="button"
          disabled={!canUndo}
          onClick={() => swipeUndo(turn)}
          className={`${SWIPE_QUIET} absolute inset-y-0 end-0 disabled:invisible`}
        >
          {t("Undo")}
        </button>
      </div>
    </SwipeCards>
  );
}

function Message({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="my-auto flex flex-col items-center gap-7 text-center" role="status">
      <h2 className={`${SWIPE_TITLE} text-[32px]`}>{title}</h2>
      {children}
    </div>
  );
}
