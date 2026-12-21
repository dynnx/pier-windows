import { Pause, Play, Volume2 } from "lucide-react";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import {
  clock,
  FILMS,
  lineAt,
  lineTokens,
  playhead,
  spaceBefore,
  startingState,
  type FilmLanguage,
  type LineToken,
  type RubyPart,
  type WordState,
} from "@/lib/first-run/films";
import { useT } from "@/lib/i18n";
import { Still, useLanguageName } from "./still";

/** Subling's own colours (public/subling/content/styles.js and the TV's bp-subling-line). */
export const SUBLING_BLUE = "#0a84ff";
const STATE_COLOR: Record<WordState, string> = {
  new: "#4ea1ff",
  learning: "#ffb02e",
  known: "transparent",
};
export const SUBLING_ICON = "/subling/icons/icon-96.png";

const TICK_MS = 100;

function useBox(ref: RefObject<HTMLElement | null>) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return box;
}

function Ruby({ parts }: { parts: RubyPart[] }) {
  return (
    <>
      {parts.map((part, i) =>
        part.rt ? (
          <ruby key={i}>
            {part.text}
            <rt className="select-none text-[0.48em] font-medium text-white/85">{part.rt}</rt>
          </ruby>
        ) : (
          <Fragment key={i}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

type OpenWord = { line: number; index: number; left: number; bottom: number };

/**
 * The first run's film: a still with a soft glow of its colours around it, and three subtitle
 * lines timed to the progress bar. With learning off it is ordinary subtitles in the viewer's own
 * language. With learning on it is Subling: the film's language over the viewer's, on dark
 * backing, readings over Japanese and Chinese, coloured underlines for new and learning words, and
 * a word card that pauses the film.
 */
export function FilmPlayer({
  film: filmLang,
  native,
  learning,
  interactive = true,
}: {
  film: FilmLanguage;
  native: FilmLanguage;
  learning: boolean;
  /** False where the preview only plays (the TV's side panel). */
  interactive?: boolean;
}) {
  const t = useT();
  const nameOf = useLanguageName();
  const film = FILMS[filmLang];
  const stage = useRef<HTMLDivElement | null>(null);
  const screen = useRef<HTMLDivElement | null>(null);
  const box = useBox(stage);
  const [time, setTime] = useState(0);
  const [hover, setHover] = useState(false);
  const [open, setOpen] = useState<OpenWord | null>(null);
  const [states, setStates] = useState<Record<string, WordState>>({});
  const [saved, setSaved] = useState<Set<string>>(() => new Set());
  const [chip, setChip] = useState(false);

  const playing = !open && !(learning && hover);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setTime((v) => v + TICK_MS / 1000), TICK_MS);
    return () => window.clearInterval(id);
  }, [playing]);

  useEffect(() => {
    setTime(0);
    setOpen(null);
  }, [filmLang]);
  useEffect(() => {
    setOpen(null);
    if (!learning) return setChip(false);
    setChip(true);
    const id = window.setTimeout(() => setChip(false), 2600);
    return () => window.clearTimeout(id);
  }, [learning, filmLang]);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(null);
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [open]);

  const slot = open ? open.line : lineAt(time);
  const { at, total } = playhead(film, time);

  // Fit a 16:9 screen in the stage, with room for the glow around it.
  const pad = Math.min(48, box.w * 0.06);
  const width = Math.max(0, Math.min(box.w - pad, ((box.h - pad) * 16) / 9));
  const height = Math.max(0, Math.min(box.h - pad, Math.max((width * 9) / 16, box.h * 0.74)));
  const fs = Math.min(30, Math.max(15, width * 0.033));

  const key = (word: string) => `${filmLang}:${word}`;
  const stateOf = (word: string, wi: number) => states[key(word)] ?? startingState(wi);

  const openWord = (line: number, index: number, el: HTMLElement) => {
    const frame = screen.current?.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    if (!frame) return;
    const cardW = 270;
    setOpen({
      line,
      index,
      left: Math.min(
        Math.max(rect.left - frame.left + rect.width / 2 - cardW / 2, 12),
        frame.width - cardW - 12,
      ),
      bottom: Math.min(frame.bottom - rect.top + 8, frame.height - 12),
    });
  };

  const ownLine = slot >= 0 ? lineTokens(native, slot) : [];
  const filmLine = slot >= 0 ? lineTokens(filmLang, slot) : [];

  return (
    <div
      ref={stage}
      data-first-run-player=""
      className="relative h-full w-full overflow-hidden bg-[#050606]"
    >
      <Still
        key={`glow-${filmLang}`}
        film={film}
        className="absolute inset-[-12%] opacity-40 [filter:blur(70px)_saturate(1.4)]"
      />
      <div
        ref={screen}
        className="absolute left-1/2 top-1/2 overflow-hidden rounded-[12px] bg-black shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,255,255,0.06)]"
        style={{ width, height, transform: "translate(-50%, -50%)" }}
      >
        <Still key={filmLang} film={film} drift className="fr-swap absolute inset-[-3%]" />
        <div className="fr-sys absolute inset-0 text-white">
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgba(0,0,0,0.55)_0%,transparent_32%),linear-gradient(180deg,rgba(0,0,0,0.45),transparent_22%)]" />
          <div className="absolute start-[22px] top-[18px] flex flex-col [text-shadow:0_1px_8px_rgba(0,0,0,0.5)]">
            <b className="text-[15px] font-semibold">{film.title}</b>
            <span className="text-[12px] text-white/70">
              {film.year} · {nameOf(filmLang)}
            </span>
          </div>
          {learning && (
            <div
              title="Subling"
              className="fr-swap absolute end-[14px] top-[14px] flex h-[34px] w-[34px] items-center justify-center rounded-full border border-white/10 bg-[rgba(28,28,30,0.74)]"
            >
              <img src={SUBLING_ICON} alt="" className="h-[18px] w-[18px] rounded-[4px]" />
            </div>
          )}
          <div
            aria-hidden={!chip}
            className={`pointer-events-none absolute left-1/2 top-4 flex max-w-[min(440px,80%)] flex-col items-center gap-0.5 rounded-[14px] bg-[rgba(28,28,30,0.9)] px-4 pb-[9px] pt-2 text-center text-[13px] leading-[1.35] text-[#f2f2f7] transition-[opacity,transform] duration-200 ${
              chip ? "-translate-x-1/2 opacity-100" : "-translate-x-1/2 -translate-y-1 opacity-0"
            }`}
          >
            <b className="text-[15px] font-semibold">{nameOf(filmLang)}</b>
            <span className="text-[#aeaeb2]">
              {t("firstRun.player.modeChip", { language: nameOf(native) })}
            </span>
          </div>

          <div
            data-first-run-subs=""
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
            className={`absolute bottom-[13%] left-1/2 flex w-max max-w-[88%] -translate-x-1/2 flex-col items-center gap-[0.26em] text-center leading-[1.36] ${slot < 0 ? "invisible" : ""}`}
            style={{ fontSize: fs }}
          >
            {slot >= 0 && !learning && (
              <div
                lang={native}
                className="font-semibold [text-shadow:0_0_2px_#000,0_0_4px_rgba(0,0,0,0.9),0_1px_2px_#000,0_0_10px_rgba(0,0,0,0.5)]"
              >
                <Line lang={native} tokens={ownLine} />
              </div>
            )}
            {slot >= 0 && learning && (
              <>
                <div
                  lang={filmLang}
                  className="rounded-[0.28em] bg-[rgba(12,12,14,0.74)] px-[0.48em] pb-[0.12em] pt-[0.1em] font-semibold tracking-[0.003em] [box-decoration-break:clone] [text-shadow:0_1px_2px_rgba(0,0,0,0.55)] [-webkit-box-decoration-break:clone] has-[rt]:leading-[1.95]"
                >
                  <Line
                    lang={filmLang}
                    tokens={filmLine}
                    word={(token, index, wi) => {
                      const state = stateOf(token.plain, wi);
                      const on = open?.line === slot && open.index === index;
                      return (
                        <button
                          type="button"
                          tabIndex={interactive ? 0 : -1}
                          data-first-run-word={state}
                          aria-label={t("firstRun.player.lookUp", { word: token.plain })}
                          onClick={(e) => interactive && openWord(slot, index, e.currentTarget)}
                          className={`rounded-[0.18em] font-[inherit] transition-colors duration-100 hover:bg-white/20 focus-visible:bg-white/20 focus-visible:outline-none ${on ? "bg-white/20" : ""}`}
                          style={{
                            textDecorationLine: state === "known" ? "none" : "underline",
                            textDecorationColor: STATE_COLOR[state],
                            textDecorationThickness: "0.09em",
                            textUnderlineOffset: "0.2em",
                          }}
                        >
                          <Ruby parts={token.parts} />
                        </button>
                      );
                    }}
                  />
                </div>
                <div
                  lang={native}
                  className="rounded-[0.3em] bg-[rgba(12,12,14,0.67)] px-[0.55em] pb-[0.12em] pt-[0.1em] font-medium text-[#e5e5ea] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]"
                  style={{ fontSize: Math.max(12.5, fs * 0.72) }}
                >
                  <Line lang={native} tokens={ownLine} />
                </div>
              </>
            )}
          </div>

          <div className="pointer-events-none absolute inset-x-[22px] bottom-4 flex items-center gap-3 text-[11.5px] font-medium tabular-nums text-white/75">
            <span data-first-run-playing={playing ? "yes" : "no"}>
              {playing ? (
                <Pause size={15} fill="#fff" strokeWidth={0} />
              ) : (
                <Play size={15} fill="#fff" strokeWidth={0} />
              )}
            </span>
            <span>{clock(at)}</span>
            <div className="relative h-[3px] flex-1 rounded-[2px] bg-white/20">
              <i
                data-first-run-progress=""
                className="absolute inset-y-0 start-0 rounded-[2px] bg-white"
                style={{ width: `${(at / total) * 100}%` }}
              />
            </div>
            <span>{clock(total)}</span>
          </div>

          {open && slot >= 0 && (
            <WordCard
              lang={filmLang}
              tokens={filmLine}
              index={open.index}
              state={stateOf(filmLine[open.index].plain, wordIndex(filmLine, open.index))}
              saved={saved.has(key(filmLine[open.index].plain))}
              left={open.left}
              bottom={open.bottom}
              onState={(s) => setStates((m) => ({ ...m, [key(filmLine[open.index].plain)]: s }))}
              onSave={() => {
                const word = filmLine[open.index].plain;
                setSaved((s) => new Set(s).add(key(word)));
                if (stateOf(word, wordIndex(filmLine, open.index)) === "new")
                  setStates((m) => ({ ...m, [key(word)]: "learning" }));
              }}
              onClose={() => setOpen(null)}
            />
          )}
        </div>
      </div>
    </div>
  );
}

const wordIndex = (tokens: LineToken[], index: number) =>
  tokens.slice(0, index).filter((tk) => tk.gloss).length;

function Line({
  lang,
  tokens,
  word,
}: {
  lang: FilmLanguage;
  tokens: LineToken[];
  word?: (token: LineToken, index: number, wordIndex: number) => React.ReactNode;
}) {
  let wi = 0;
  return (
    <>
      {tokens.map((token, i) => (
        <Fragment key={i}>
          {spaceBefore(lang, tokens, i) ? " " : ""}
          {word && token.gloss ? word(token, i, wi++) : <Ruby parts={token.parts} />}
        </Fragment>
      ))}
    </>
  );
}

function WordCard({
  lang,
  tokens,
  index,
  state,
  saved,
  left,
  bottom,
  onState,
  onSave,
  onClose,
}: {
  lang: FilmLanguage;
  tokens: LineToken[];
  index: number;
  state: WordState;
  saved: boolean;
  left: number;
  bottom: number;
  onState: (state: WordState) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const token = tokens[index];
  const card = useRef<HTMLDivElement | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    opener.current = document.activeElement as HTMLElement | null;
    card.current?.querySelector<HTMLElement>("[data-first-run-card-first]")?.focus();
    const back = opener.current;
    return () => {
      if (back?.isConnected) back.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const away = (e: PointerEvent) => {
      if (!card.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [onClose]);

  const say = () => {
    const speech = globalThis.speechSynthesis;
    if (!speech || typeof SpeechSynthesisUtterance === "undefined") return;
    const u = new SpeechSynthesisUtterance(token.plain);
    u.lang = lang === "zh" ? "zh-CN" : lang;
    speech.cancel();
    speech.speak(u);
  };

  return (
    <div
      ref={card}
      role="dialog"
      aria-label={token.plain}
      data-first-run-card=""
      className="fr-word-card fr-sys absolute z-[5] flex w-[270px] flex-col overflow-hidden rounded-[14px] border border-white/10 bg-[#1c1c1e] text-[14px] leading-[1.45] text-[#f2f2f7] shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
      style={{ left, bottom }}
    >
      <div className="flex items-center gap-2 border-b border-white/[0.08] px-3.5 pb-2 pt-2.5">
        <div>
          <div lang={lang} className="text-[22px] font-bold leading-[1.25] tracking-[-0.01em]">
            {token.plain}
          </div>
          {token.reading && token.reading !== token.plain && (
            <div className="text-[14px] text-[#aeaeb2]">{token.reading}</div>
          )}
        </div>
        <button
          type="button"
          data-first-run-card-first=""
          aria-label={t("firstRun.card.listen")}
          onClick={say}
          className="ms-auto grid h-7 w-7 place-items-center rounded-[6px] hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          style={{ color: SUBLING_BLUE }}
        >
          <Volume2 size={18} />
        </button>
      </div>
      <div className="px-3.5 pb-2.5 pt-2">
        <div className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#8e8e93]">
          {t("firstRun.card.translation")}
        </div>
        <div className="mt-0.5 text-[15px]">{token.gloss}</div>
        <div lang={lang} className="mt-2 text-[12.5px] text-[#aeaeb2]">
          {tokens.map((tk, i) => (
            <Fragment key={i}>
              {spaceBefore(lang, tokens, i) ? " " : ""}
              {i === index ? <b className="font-semibold text-[#f2f2f7]">{tk.plain}</b> : tk.plain}
            </Fragment>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1.5 border-t border-white/[0.08] px-2.5 pb-2.5 pt-1.5">
        <div className="flex gap-0.5 rounded-[8px] bg-[#2c2c2e] p-0.5">
          {(["new", "learning", "known"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={state === s}
              onClick={() => onState(s)}
              className={`h-[26px] flex-1 rounded-[6px] text-[12px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                state === s ? "bg-[#55555c] text-white" : "text-[#aeaeb2]"
              }`}
              style={
                state === s
                  ? {
                      boxShadow: `inset 0 -2px 0 ${s === "known" ? "#30d158" : STATE_COLOR[s]}`,
                    }
                  : undefined
              }
            >
              {t(`firstRun.card.${s}`)}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onSave}
          className={`h-[30px] rounded-[8px] text-[12.5px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
            saved ? "bg-[rgba(48,209,88,0.16)] text-[#30d158]" : "text-white"
          }`}
          style={saved ? undefined : { background: SUBLING_BLUE }}
        >
          {saved ? t("firstRun.card.saved") : t("firstRun.card.add")}
        </button>
      </div>
    </div>
  );
}
