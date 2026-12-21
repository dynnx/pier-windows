import "./first-run.css";
import { useEffect, useRef, useState } from "react";
import { loadTitles } from "@/components/onboarding/taste-step";
import type { Meta } from "@/lib/cinemeta";
import { setVote } from "@/lib/feed/preferences";
import {
  filmLanguageOf,
  filmsFor,
  nativeFilmLanguage,
  type FilmLanguage,
} from "@/lib/first-run/films";
import { learningPatch, sublingPair } from "@/lib/first-run/learning";
import { setUiLanguage, useT, useUiLanguage, type UiLanguage } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { chooseSublingLanguages } from "@/lib/subling/host";
import { HomePanel, useConnectedSources } from "./chapter-home";
import { SyncPanel, SyncStage } from "./chapter-sync";
import { ReadyPanel, TastePanel, TasteWall, toggleTaste } from "./chapter-taste";
import { WatchPanel } from "./chapter-watch";
import { FilmPlayer } from "./film-player";
import { Greeting } from "./greeting";
import { MiniHome } from "./mini-home";

const CHAPTERS = ["watch", "sync", "home", "taste", "ready"] as const;
type Chapter = (typeof CHAPTERS)[number];
const LABEL: Record<Chapter, string> = {
  watch: "firstRun.chapter.watch",
  sync: "firstRun.chapter.sync",
  home: "firstRun.chapter.home",
  taste: "firstRun.chapter.taste",
  ready: "firstRun.chapter.ready",
};

/**
 * Pier's first run: a greeting in every language, then five short chapters, each with its panel
 * on the left and something live on the right. Everything chosen is saved to the real settings as
 * it is chosen; finishing (or skipping) only closes it.
 */
export function FirstRun({ onDone }: { onDone: () => void }) {
  const t = useT();
  const ui = useUiLanguage();
  const { settings, update } = useSettings();
  const [at, setAt] = useState(0); // 0 is the greeting
  const [seen, setSeen] = useState(0);
  const [leavingGreeting, setLeavingGreeting] = useState(false);
  const [native, setNative] = useState<FilmLanguage>(() => nativeFilmLanguage(ui));
  // An install that already learns a language with Subling starts from that.
  const [film, setFilm] = useState<FilmLanguage>(() => {
    const was = settings.sublingTv.on ? filmLanguageOf(settings.sublingTv.learning) : null;
    const own = nativeFilmLanguage(ui);
    return was && was !== own ? was : filmsFor(own)[0];
  });
  const [learning, setLearning] = useState(() => settings.sublingTv.on);
  const [picks, setPicks] = useState<Meta[]>([]);
  const [titles, setTitles] = useState<Meta[] | null>(null);
  const [closing, setClosing] = useState(false);
  const sources = useConnectedSources();
  const panel = useRef<HTMLDivElement | null>(null);
  const root = useRef<HTMLDivElement | null>(null);

  // The app focuses its own chrome while it starts; focus that lands outside setup comes back in.
  useEffect(() => {
    const keep = (e: FocusEvent) => {
      const el = root.current;
      const target = e.target as Node | null;
      if (!el || !target || el.contains(target)) return;
      // Pop-ups this setup opens (sign-in, connect) sit outside it and keep their focus.
      if ((target as Element).closest?.("[role='dialog'], [role='alertdialog']")) return;
      firstControl(el)?.focus({ preventScroll: true });
    };
    // Focus can also fall to the page itself; the first key then lands inside setup.
    const lost = (e: KeyboardEvent) => {
      const el = root.current;
      const active = document.activeElement;
      if (!el || (active && active !== document.body && active !== document.documentElement))
        return;
      e.preventDefault();
      e.stopPropagation();
      firstControl(el)?.focus({ preventScroll: true });
    };
    // Starting up can take focus a moment after the first frame, so look again shortly after.
    const timers = [250, 900].map((ms) =>
      window.setTimeout(() => {
        const el = root.current;
        const active = document.activeElement;
        if (el && (!active || active === document.body))
          firstControl(el)?.focus({ preventScroll: true });
      }, ms),
    );
    document.addEventListener("focusin", keep);
    document.addEventListener("keydown", lost, true);
    return () => {
      document.removeEventListener("focusin", keep);
      document.removeEventListener("keydown", lost, true);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    let off = false;
    void loadTitles(settings.tmdbKey).then((list) => !off && setTitles(list));
    return () => {
      off = true;
    };
  }, [settings.tmdbKey]);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  // A new chapter starts at the top with its first control focused, so a remote never gets lost.
  useEffect(() => {
    if (at === 0) return;
    const el = panel.current;
    if (!el) return;
    el.scrollTop = 0;
    const id = window.setTimeout(() => {
      firstControl(el)?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(id);
  }, [at]);

  const saveLearning = () => {
    const choice = { native, film, learning };
    update(learningPatch(settings, choice));
    const pair = sublingPair(choice);
    if (pair) void chooseSublingLanguages(pair);
  };

  const go = (n: number) => {
    if (at === 1 && n > 1) saveLearning();
    if (at === 4 && n > 4)
      for (const m of picks) setVote(m.id, "up", { name: m.name, type: m.type });
    const next = Math.max(1, Math.min(n, CHAPTERS.length));
    setAt(next);
    setSeen((s) => Math.max(s, next));
  };

  const pickLanguage = (code: UiLanguage) => {
    setUiLanguage(code);
    update({ uiLanguage: code });
    const own = nativeFilmLanguage(code);
    setNative(own);
    if (film === own) setFilm(filmsFor(own)[0]);
    setLeavingGreeting(true);
    window.setTimeout(() => {
      setLeavingGreeting(false);
      go(1);
    }, 420);
  };

  const finish = () => {
    if (closing) return;
    if (at === 4) for (const m of picks) setVote(m.id, "up", { name: m.name, type: m.type });
    setClosing(true);
    window.setTimeout(onDone, 600);
  };

  const chapter: Chapter | null = at === 0 ? null : CHAPTERS[at - 1];
  const label = chapter ? t(LABEL[chapter]) : "";

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={t("Pier setup")}
      data-first-run={chapter ?? "greeting"}
      className={`fr-sys fixed inset-0 z-[110] bg-canvas text-ink ${closing ? "fr-out" : ""}`}
    >
      {at === 0 && <Greeting onPick={pickLanguage} onSkip={finish} leaving={leavingGreeting} />}
      {chapter && (
        <div className="grid h-full grid-cols-1 grid-rows-[auto_38vh_1fr] min-[900px]:grid-cols-[minmax(380px,460px)_1fr] min-[900px]:grid-rows-[auto_1fr]">
          <nav
            aria-label={t("firstRun.chapters")}
            className="flex items-center min-[900px]:col-span-2 gap-3 border-b border-edge-soft px-7 py-3"
          >
            <ol className="flex flex-1 gap-2">
              {CHAPTERS.map((c, i) => {
                const n = i + 1;
                const now = n === at;
                const reachable = n <= seen && !now;
                return (
                  <li key={c} className="flex-1">
                    <button
                      type="button"
                      disabled={!reachable}
                      aria-current={now ? "step" : undefined}
                      onClick={() => go(n)}
                      className="group flex w-full flex-col gap-1.5 rounded-[8px] px-1 py-1.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/70 disabled:cursor-default"
                    >
                      <span className="h-[3px] w-full overflow-hidden rounded-full bg-raised">
                        <i
                          className={`block h-full rounded-full transition-[width] duration-500 ${n < at || (n <= seen && !now) ? "w-full bg-ink-subtle" : now ? "w-full bg-ink" : "w-0"}`}
                        />
                      </span>
                      <span
                        className={`flex gap-1.5 text-[11.5px] ${now ? "text-ink" : reachable ? "text-ink-muted group-hover:text-ink" : "text-ink-subtle"}`}
                      >
                        <em className="not-italic tabular-nums opacity-60">0{n}</em>
                        {t(LABEL[c])}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <button
              type="button"
              onClick={finish}
              className="h-10 rounded-full px-3.5 text-[13px] font-medium text-ink-subtle transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/70"
            >
              {t("Skip setup")}
            </button>
          </nav>
          <section
            ref={panel}
            aria-live="polite"
            className="min-h-0 overflow-y-auto overscroll-contain px-10 py-10 max-[899px]:row-start-3"
          >
            <div key={chapter} className="fr-rise flex min-h-full flex-col justify-center gap-7">
              {chapter === "watch" && (
                <WatchPanel
                  native={native}
                  film={film}
                  learning={learning}
                  onFilm={setFilm}
                  onLearning={setLearning}
                  onNext={() => go(2)}
                  onBack={() => setAt(0)}
                  label={label}
                />
              )}
              {chapter === "sync" && (
                <SyncPanel
                  learning={learning}
                  label={label}
                  onNext={() => go(3)}
                  onBack={() => go(1)}
                />
              )}
              {chapter === "home" && (
                <HomePanel label={label} onNext={() => go(4)} onBack={() => go(2)} />
              )}
              {chapter === "taste" && (
                <TastePanel picks={picks} label={label} onNext={() => go(5)} onBack={() => go(3)} />
              )}
              {chapter === "ready" && (
                <ReadyPanel
                  native={native}
                  film={film}
                  learning={learning}
                  sources={sources}
                  picks={picks.length}
                  label={label}
                  onFinish={finish}
                  onBack={() => go(4)}
                />
              )}
            </div>
          </section>
          <section
            aria-hidden={chapter === "ready" || chapter === "home" || chapter === "sync"}
            className="relative min-h-0 overflow-hidden border-s border-edge-soft max-[899px]:row-start-2"
          >
            <div key={chapter} className="fr-layer absolute inset-0">
              {chapter === "watch" && (
                <FilmPlayer film={film} native={native} learning={learning} />
              )}
              {chapter === "sync" && <SyncStage film={film} learning={learning} />}
              {(chapter === "home" || chapter === "ready") && (
                <MiniHome
                  film={film}
                  native={native}
                  learning={learning}
                  sources={sources}
                  loved={picks}
                  titles={titles ?? []}
                />
              )}
              {chapter === "taste" && (
                <TasteWall
                  titles={titles}
                  picks={picks}
                  onToggle={(m) => setPicks((p) => toggleTaste(p, m))}
                />
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

/** The control a remote should land on: the current choice, else the way forward. */
function firstControl(el: HTMLElement): HTMLElement | null {
  for (const sel of [
    "[aria-checked='true']",
    "[data-first-run-greet]",
    "[data-first-run-next]",
    "button:not([disabled])",
  ]) {
    const hit = el.querySelector<HTMLElement>(sel);
    if (hit) return hit;
  }
  return null;
}
