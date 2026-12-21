import {
  cancelNarration,
  synthesizeNarration,
  type EdgeNarrationVoice,
  type NarrationBoundary,
} from "./narration";
import {
  narrationBudget,
  narrationWindow,
  NARRATION_PIECES_AHEAD,
  type NarrationPosition,
  type NarrationWindow,
} from "./narration-window";

export type ReadAloudStatus = "off" | "loading" | "reading" | "paused" | "failed";

/** The part of an audio element this needs, so a test can stand in for it. */
export type ReadAloudPlayer = {
  src: string;
  currentTime: number;
  playbackRate: number;
  play(): Promise<void>;
  pause(): void;
  onended: (() => void) | null;
  onerror: (() => void) | null;
  ontimeupdate: (() => void) | null;
};

type ReadAloudEvents = {
  status: (status: ReadAloudStatus) => void;
  word: (at: NarrationPosition) => void;
  finished: () => void;
};

type Voice = Pick<EdgeNarrationVoice, "id" | "locale">;
type Made = { url: string; marks: WordMark[] };
type Piece = {
  start: NarrationPosition;
  window: NarrationWindow;
  request: string;
  made: Promise<Made>;
};
type WordMark = { at: number; index: number; offset: number };

const SENTENCE_END = /[.!?؟…۔][.!?؟…۔]*["'”’»)\]]*(?=\s)|[。！？]+[」』”’）]*/g;
// "Mr. Darcy" is one sentence.
const SHORTENED = /(?:^|[\s"'“‘(])(?:[A-Z]|Mr|Mrs|Ms|Dr|St|Mme|Prof|Sr|Jr|vs|etc|No)\.$/;

/** Where the sentence around `offset` starts and ends. */
export function sentenceAt(text: string, offset: number): { from: number; to: number } {
  let from = 0;
  for (const match of text.matchAll(SENTENCE_END)) {
    const end = match.index + match[0].length;
    if (SHORTENED.test(text.slice(Math.max(0, end - 8), end))) continue;
    if (offset < end) return { from, to: end };
    from = end + (/^\s*/.exec(text.slice(end))?.[0].length ?? 0);
    if (offset < from) return { from: Math.min(from, text.length), to: nextEnd(text, from) };
  }
  return { from: Math.min(from, text.length), to: text.length };
}

function nextEnd(text: string, from: number): number {
  return from >= text.length ? text.length : sentenceAt(text, from).to;
}

/** Ties every spoken word to its place in the book. */
export function wordMarks(
  parts: NarrationWindow["parts"],
  start: NarrationPosition,
  boundaries: NarrationBoundary[],
): WordMark[] {
  const marks: WordMark[] = [];
  let part = 0;
  let from = 0;
  for (const { offsetMs, text } of boundaries) {
    const word = text.trim();
    if (!word) continue;
    // A word the voice changed ("&" as "and") is left out, and the last place stands.
    for (let look = part; look < Math.min(parts.length, part + 2); look += 1) {
      const begin = look === part ? from : 0;
      const at = parts[look].text.indexOf(word, begin);
      if (at < 0 || (at - begin > 160 && look === part)) continue;
      part = look;
      from = at + word.length;
      const before = parts[look].index === start.index ? start.offset : 0;
      marks.push({ at: offsetMs / 1_000, index: parts[look].index, offset: before + at });
      break;
    }
  }
  return marks;
}

const MAIN_PLACE: Record<string, string> = {
  en: "en-US",
  pt: "pt-BR",
  ar: "ar-SA",
  zh: "zh-CN",
  ja: "ja-JP",
  ko: "ko-KR",
  hi: "hi-IN",
  vi: "vi-VN",
  he: "he-IL",
  el: "el-GR",
};

/** The voices for a book, in its own language when there are any. The first is the usual one. */
export function voicesFor<V extends EdgeNarrationVoice>(voices: V[], language: string): V[] {
  const code = language.split("-")[0].toLowerCase();
  const own = voices.filter((voice) => voice.locale.split("-")[0].toLowerCase() === code);
  const list = own.length
    ? own
    : voices.filter((voice) => voice.locale.toLowerCase().startsWith("en"));
  const spoken = own.length ? code : "en";
  const main = MAIN_PLACE[spoken] ?? `${spoken}-${spoken.toUpperCase()}`;
  const rank = (voice: V) =>
    voice.id === "en-US-AvaNeural"
      ? 0
      : // "Multilingual" voices are made about as slowly as they are spoken.
        /multilingual/i.test(voice.id)
        ? 3
        : voice.locale === main
          ? 1
          : 2;
  return [...list].sort(
    (a, b) => rank(a) - rank(b) || a.locale.localeCompare(b.locale) || a.id.localeCompare(b.id),
  );
}

export const voiceName = (voice: Pick<EdgeNarrationVoice, "id" | "name">): string =>
  voice.name.replace(/^Microsoft\s+/i, "").replace(/\s+Online.*$/i, "") || voice.id;

const SCRIPTS: Array<[RegExp, string]> = [
  [/[\u3040-\u30ff]/g, "ja"],
  [/[\uac00-\ud7af]/g, "ko"],
  [/[\u4e00-\u9fff]/g, "zh"],
  [/[\u0600-\u06ff]/g, "ar"],
  [/[\u0590-\u05ff]/g, "he"],
  [/[\u0900-\u097f]/g, "hi"],
  [/[\u0370-\u03ff]/g, "el"],
  [/[\u0e00-\u0e7f]/g, "th"],
  [/[\u0400-\u04ff]/g, "ru"],
];
const COMMON: Record<string, string[]> = {
  en: ["the", "and", "of", "was", "that", "with", "his", "her", "you"],
  de: ["der", "die", "und", "das", "nicht", "ist", "ein", "ich", "war"],
  fr: ["le", "les", "et", "des", "est", "une", "dans", "pas", "vous"],
  es: ["el", "los", "y", "que", "una", "con", "por", "las", "su"],
  it: ["il", "che", "di", "non", "una", "gli", "per", "era", "della"],
  pt: ["o", "os", "não", "uma", "com", "ao", "do", "da", "seu"],
  nl: ["het", "een", "van", "niet", "zijn", "dat", "op", "ik", "hij"],
  pl: ["się", "nie", "jest", "na", "że", "jak", "ale", "był", "do"],
  tr: ["ve", "bir", "bu", "için", "ile", "değil", "çok", "gibi", "daha"],
  vi: ["và", "của", "không", "một", "là", "người", "những", "đã", "có"],
  id: ["yang", "dan", "tidak", "itu", "dengan", "untuk", "ini", "dari", "ada"],
};

/** A good guess at the language of a book from a stretch of it, or null. */
export function bookLanguage(text: string): string | null {
  const sample = text.slice(0, 6_000);
  const letters = sample.match(/\p{L}/gu)?.length ?? 0;
  if (letters < 20) return null;
  for (const [script, code] of SCRIPTS)
    if ((sample.match(script)?.length ?? 0) > letters * (code === "ja" ? 0.1 : 0.4)) return code;
  const words = sample.toLowerCase().match(/\p{L}+/gu) ?? [];
  let best: string | null = null;
  let most = 0;
  for (const [code, common] of Object.entries(COMMON)) {
    const hits = words.filter((word) => common.includes(word)).length;
    if (hits > most) [best, most] = [code, hits];
  }
  return most >= words.length * 0.05 ? best : null;
}

/**
 * Reads a chapter aloud, piece by piece. The next pieces are made while one plays. Where the
 * voice is comes out through `onWord`, at most four times a second.
 */
export class ReadAloud {
  status: ReadAloudStatus = "off";
  private player: ReadAloudPlayer | null = null;
  private queue: Piece[] = [];
  private lines: string[] = [];
  private voice: Voice = { id: "en-US-AvaNeural", locale: "en-US" };
  private speed = 1;
  private run = 0;
  private step = 0;
  private playing = "";
  private here: NarrationPosition = { index: 0, offset: 0 };

  private readonly on: ReadAloudEvents;
  private readonly make: typeof synthesizeNarration;
  private readonly newPlayer: () => ReadAloudPlayer;

  constructor(
    on: ReadAloudEvents,
    make: typeof synthesizeNarration = synthesizeNarration,
    newPlayer: () => ReadAloudPlayer = () => new Audio() as ReadAloudPlayer,
  ) {
    this.on = on;
    this.make = make;
    this.newPlayer = newPlayer;
  }

  private set(status: ReadAloudStatus): void {
    if (status === this.status) return;
    this.status = status;
    this.on.status(status);
  }

  start(lines: string[], from: NarrationPosition, voice: Voice, speed: number): void {
    this.clear();
    this.lines = lines;
    this.voice = voice;
    this.speed = speed;
    this.step = 0;
    this.here = from;
    void this.playFrom(from);
  }

  /** Starts again at the word being read, with another voice. */
  useVoice(voice: Voice): void {
    const { status } = this;
    if (voice.id === this.voice.id) return;
    this.voice = voice;
    if (status === "off" || status === "failed") return;
    this.start(this.lines, this.here, voice, this.speed);
  }

  setSpeed(speed: number): void {
    this.speed = speed;
    if (this.player) this.player.playbackRate = speed;
  }

  pause(): void {
    if (this.status !== "reading" && this.status !== "loading") return;
    this.player?.pause();
    this.set("paused");
  }

  resume(): void {
    if (this.status !== "paused") return;
    if (!this.player) {
      // Paused while the voice was still being made.
      this.set("loading");
      return;
    }
    this.set("reading");
    void this.player.play().catch(() => this.fail());
  }

  stop(): void {
    this.clear();
    this.set("off");
  }

  private fail(): void {
    this.clear();
    this.set("failed");
  }

  private clear(): void {
    this.run += 1;
    for (const piece of this.queue) this.drop(piece);
    this.queue = [];
    this.silence();
  }

  private drop(piece: Piece): void {
    void cancelNarration(piece.request).catch(() => undefined);
    piece.made.then(({ url }) => URL.revokeObjectURL(url)).catch(() => undefined);
  }

  private silence(): void {
    if (this.player) {
      this.player.onended = this.player.onerror = this.player.ontimeupdate = null;
      this.player.pause();
      this.player = null;
    }
    if (this.playing) URL.revokeObjectURL(this.playing);
    this.playing = "";
  }

  private piece(start: NarrationPosition, step: number): Piece | null {
    const window = narrationWindow(this.lines, start, narrationBudget(step));
    if (!window.parts.length) return null;
    const request = `read-aloud-${this.run}-${start.index}-${start.offset}`;
    const text = window.parts
      .map((part) => part.text)
      .join("\n\n")
      .trim();
    const ask = () =>
      this.make(request, text, this.voice.id, this.voice.locale, () => undefined);
    const run = this.run;
    const made = ask()
      // One more try before the reading stops.
      .catch((error) => (run === this.run ? ask() : Promise.reject(error)))
      .then(({ blob, boundaries }) => ({
        url: URL.createObjectURL(blob),
        marks: wordMarks(window.parts, start, boundaries),
      }));
    made.catch(() => undefined);
    return { start, window, request, made };
  }

  private fill(): void {
    while (this.queue.length <= NARRATION_PIECES_AHEAD) {
      const last = this.queue[this.queue.length - 1];
      const piece = last.window.next
        ? this.piece(last.window.next, this.step + this.queue.length)
        : null;
      if (!piece) return;
      this.queue.push(piece);
    }
  }

  private async playFrom(from: NarrationPosition): Promise<void> {
    const run = this.run;
    if (!this.queue.length) {
      const first = this.piece(from, this.step);
      if (!first) {
        this.set("off");
        this.on.finished();
        return;
      }
      this.queue.push(first);
    }
    if (this.status !== "paused") this.set("loading");
    const [piece] = this.queue;
    this.fill();
    let made: Made;
    try {
      made = await piece.made;
    } catch {
      if (run === this.run) this.fail();
      return;
    }
    if (run !== this.run) return;
    this.queue.shift();
    this.silence();
    const player = this.newPlayer();
    this.player = player;
    this.playing = made.url;
    const first = piece.window.parts[0].index;
    this.say({ index: first, offset: first === piece.start.index ? piece.start.offset : 0 });
    let mark = -1;
    player.ontimeupdate = () => {
      let next = mark;
      while (next + 1 < made.marks.length && made.marks[next + 1].at <= player.currentTime)
        next += 1;
      if (next === mark) return;
      mark = next;
      this.say({ index: made.marks[next].index, offset: made.marks[next].offset });
    };
    player.onerror = () => this.fail();
    player.onended = () => {
      this.step += 1;
      if (!this.queue.length) {
        this.clear();
        this.set("off");
        this.on.finished();
        return;
      }
      void this.playFrom(this.queue[0].start);
    };
    player.src = made.url;
    player.playbackRate = this.speed;
    if ((this.status as ReadAloudStatus) === "paused") return;
    this.set("reading");
    await player.play().catch(() => {
      if (run === this.run && this.player === player && this.status === "reading") this.fail();
    });
  }

  private say(at: NarrationPosition): void {
    this.here = at;
    this.on.word(at);
  }
}
