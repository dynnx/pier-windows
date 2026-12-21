import { useEffect, useMemo, useRef, useState } from "react";
import { fetchEdgeNarrationVoices, type EdgeNarrationVoice } from "@/lib/ebook/narration";
import type { NarrationPosition } from "@/lib/ebook/narration-window";
import {
  bookLanguage,
  ReadAloud,
  sentenceAt,
  voiceName,
  voicesFor,
  type ReadAloudStatus,
} from "@/lib/ebook/read-aloud";
import { getUiLanguage } from "@/lib/i18n";
import { keepTvAwake } from "@/lib/player/exo-video";
import { BOOK_SPEEDS, type BookPrefs } from "./bp-books-state";

export type BookVoice = EdgeNarrationVoice & { label: string };
export type SpokenSentence = { line: number; from: number; to: number };

export type BpReadAloud = {
  /** False where there is no voice, or nothing but pictures on the page. */
  possible: boolean;
  active: boolean;
  status: ReadAloudStatus;
  sentence: SpokenSentence | null;
  voices: BookVoice[];
  voice: BookVoice | null;
  pick: (id: string) => void;
  start: (line: number, offset: number) => void;
  toggle: () => void;
  stop: () => void;
  /** Goes quiet to move elsewhere. True when the voice was reading and should go on there. */
  leave: () => boolean;
};

function withPlace(voice: EdgeNarrationVoice): BookVoice {
  let place = voice.locale;
  try {
    const region = voice.locale.split("-").pop() ?? "";
    place = new Intl.DisplayNames([getUiLanguage()], { type: "region" }).of(region) ?? place;
  } catch {
    // The short name of the place says enough.
  }
  return { ...voice, label: `${voiceName(voice)} · ${place}` };
}

export function useBpReadAloud({
  lines,
  prefs,
  onPrefs,
  onWord,
  onFinished,
  onFailed,
}: {
  lines: string[];
  prefs: BookPrefs;
  onPrefs: (patch: Partial<BookPrefs>) => void;
  onWord: (at: NarrationPosition) => void;
  onFinished: () => void;
  onFailed: () => void;
}): BpReadAloud {
  const [status, setStatus] = useState<ReadAloudStatus>("off");
  const [sentence, setSentence] = useState<SpokenSentence | null>(null);
  const [all, setAll] = useState<EdgeNarrationVoice[]>([]);
  const possible = lines.length > 0 && "__TAURI_INTERNALS__" in window;
  const language = useMemo(
    () => bookLanguage(lines.slice(0, 40).join(" ")) ?? getUiLanguage(),
    [lines],
  );
  const voices = useMemo(() => voicesFor(all, language).map(withPlace), [all, language]);
  const voice = voices.find((one) => one.id === prefs.voices[language]) ?? voices[0] ?? null;

  const now = useRef({ lines, sentence, onWord, onFinished, onFailed });
  now.current = { lines, sentence, onWord, onFinished, onFailed };
  const reader = useRef<ReadAloud | null>(null);
  const engine = () =>
    (reader.current ??= new ReadAloud({
      status: (next) => {
        setStatus(next);
        if (next === "off" || next === "failed") setSentence(null);
        if (next === "failed") now.current.onFailed();
      },
      word: (at) => {
        const line = now.current.lines[at.index];
        if (line === undefined) return;
        const { from, to } = sentenceAt(line, at.offset);
        setSentence((old) =>
          old && old.line === at.index && old.from === from ? old : { line: at.index, from, to },
        );
        now.current.onWord(at);
      },
      finished: () => now.current.onFinished(),
    }));

  const active = status === "loading" || status === "reading" || status === "paused";
  const speaking = status === "loading" || status === "reading";
  useEffect(() => {
    if (!speaking) return;
    keepTvAwake(true);
    return () => keepTvAwake(false);
  }, [speaking]);

  useEffect(() => {
    // The Home button leaves the app open behind the launcher, where a voice has no place.
    const onHide = () => document.hidden && reader.current?.pause();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      reader.current?.stop();
    };
  }, []);

  // The list is only asked for once the reader is open on a book with words.
  useEffect(() => {
    if (!possible || all.length) return;
    let gone = false;
    fetchEdgeNarrationVoices()
      .then((found) => !gone && setAll(found))
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [possible, all.length]);

  const speed = BOOK_SPEEDS[prefs.speed];
  useEffect(() => reader.current?.setSpeed(speed), [speed]);

  const asked = useRef(0);
  const begin = (line: number, offset: number, with_: BookVoice) =>
    engine().start(now.current.lines, { index: line, offset }, with_, speed);

  return {
    possible,
    active,
    status,
    sentence,
    voices,
    voice,
    pick: (id) => {
      const next = voices.find((one) => one.id === id);
      if (!next) return;
      onPrefs({ voices: { ...prefs.voices, [language]: id } });
      reader.current?.useVoice(next);
    },
    start: (line, offset) => {
      if (voice) return begin(line, offset, voice);
      const ask = ++asked.current;
      setStatus("loading");
      fetchEdgeNarrationVoices()
        .then((found) => {
          if (ask !== asked.current) return;
          setAll(found);
          const list = voicesFor(found, language).map(withPlace);
          const chosen = list.find((one) => one.id === prefs.voices[language]) ?? list[0];
          if (!chosen) throw new Error("no voices");
          begin(line, offset, chosen);
        })
        .catch(() => {
          if (ask !== asked.current) return;
          setStatus("failed");
          now.current.onFailed();
        });
    },
    toggle: () => {
      const one = engine();
      if (one.status === "paused") one.resume();
      else one.pause();
    },
    stop: () => {
      asked.current += 1;
      setStatus("off");
      engine().stop();
    },
    leave: () => {
      if (!speaking) {
        if (status === "paused") engine().stop();
        return false;
      }
      asked.current += 1;
      engine().stop();
      setStatus("off");
      return true;
    },
  };
}
