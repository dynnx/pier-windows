import type { Meta, MetaType } from "@/lib/cinemeta";

/**
 * The first-run preview: one film per language, each actually made in that language, and three
 * short lines of dialogue written for the preview (the same three in every language), so the
 * line underneath can always be in the viewer's own.
 *
 * Artwork is never bundled. It is fetched at run time by IMDb id from the image service the rest
 * of Pier uses, and the preview falls back to a calm gradient when that is out of reach.
 */

export type FilmLanguage = "ko" | "ja" | "es" | "fr" | "it" | "de" | "zh" | "pt" | "en";

export type PreviewFilm = {
  lang: FilmLanguage;
  imdb: string;
  type: MetaType;
  title: string;
  year: number;
  minutes: number;
  /** Two colours for the fallback when the still cannot load. */
  tint: [string, string];
};

export const FILMS: Record<FilmLanguage, PreviewFilm> = {
  ko: {
    lang: "ko",
    imdb: "tt6751668",
    type: "movie",
    title: "Parasite",
    year: 2019,
    minutes: 132,
    tint: ["#1f3a2c", "#0d1410"],
  },
  ja: {
    lang: "ja",
    imdb: "tt10233448",
    type: "series",
    title: "Vinland Saga",
    year: 2019,
    minutes: 24,
    tint: ["#30425a", "#10151d"],
  },
  es: {
    lang: "es",
    imdb: "tt0245574",
    type: "movie",
    title: "Y tu mamá también",
    year: 2001,
    minutes: 106,
    tint: ["#5a4122", "#1a130a"],
  },
  fr: {
    lang: "fr",
    imdb: "tt0211915",
    type: "movie",
    title: "Amélie",
    year: 2001,
    minutes: 122,
    tint: ["#5a2a1e", "#1c0d09"],
  },
  it: {
    lang: "it",
    imdb: "tt0095765",
    type: "movie",
    title: "Cinema Paradiso",
    year: 1988,
    minutes: 155,
    tint: ["#58442a", "#1a140c"],
  },
  de: {
    lang: "de",
    imdb: "tt0405094",
    type: "movie",
    title: "The Lives of Others",
    year: 2006,
    minutes: 137,
    tint: ["#3a4040", "#111414"],
  },
  zh: {
    lang: "zh",
    imdb: "tt0118694",
    type: "movie",
    title: "In the Mood for Love",
    year: 2000,
    minutes: 98,
    tint: ["#5a1c1c", "#1a0808"],
  },
  pt: {
    lang: "pt",
    imdb: "tt14961016",
    type: "movie",
    title: "I'm Still Here",
    year: 2024,
    minutes: 137,
    tint: ["#2d4250", "#0e1418"],
  },
  en: {
    lang: "en",
    imdb: "tt0335266",
    type: "movie",
    title: "Lost in Translation",
    year: 2003,
    minutes: 102,
    tint: ["#4a3a52", "#141018"],
  },
};

export const FILM_ORDER: FilmLanguage[] = ["ja", "ko", "es", "fr", "it", "de", "zh", "pt", "en"];

export const isFilmLanguage = (code: string): code is FilmLanguage => code in FILMS;

/** The viewer's own language for subtitles: Pier's language when a script exists in it. */
export const nativeFilmLanguage = (ui: string): FilmLanguage => (isFilmLanguage(ui) ? ui : "en");

/** The films to try, in the picker's order, without the viewer's own language. */
export const filmsFor = (native: FilmLanguage): FilmLanguage[] =>
  FILM_ORDER.filter((lang) => lang !== native);

export const stillUrl = (imdb: string) =>
  `https://images.metahub.space/background/medium/${imdb}/img`;
export const posterUrl = (imdb: string) => `https://images.metahub.space/poster/small/${imdb}/img`;

/** `"text=meaning=reading" | ...`; "_" is a space, `{kanji|kana}` is furigana, no "=" is punctuation. */
const LINES: Record<
  FilmLanguage,
  { cjk?: boolean; ruby?: boolean; lines: [string, string, string] }
> = {
  en: {
    lines: [
      "I=the speaker | didn't_think=did not expect | you'd=you would | come_back=return | .",
      "Stay=don't go | a_little_longer=for a bit more time | . | It's=it is | still=even now | early=not late | .",
      "This_time=now, unlike before | , | tell_me=say to me | the_truth=what really happened | .",
    ],
  },
  es: {
    lines: [
      "No=not | pensé=I thought | que=that | volverías=you would come back | .",
      "Quédate=stay | un_poco_más=a little longer | . | Todavía=still | es=it is | temprano=early | .",
      "Esta_vez=this time | , | dime=tell me | la=the | verdad=truth | .",
    ],
  },
  fr: {
    lines: [
      "Je=I | ne_pensais_pas=didn't think | que=that | tu=you | reviendrais=would come back | .",
      "Reste=stay | encore_un_peu=a little longer | . | Il_est=it is | encore=still | tôt=early | .",
      "Cette_fois=this time | , | dis-moi=tell me | la=the | vérité=truth | .",
    ],
  },
  de: {
    lines: [
      "Ich=I | dachte=thought | nicht=not | , | dass=that | du=you | zurückkommst=come back | .",
      "Bleib=stay | noch_ein_bisschen=a little longer | . | Es_ist=it is | noch=still | früh=early | .",
      "Diesmal=this time | sag=tell | mir=me | die=the | Wahrheit=truth | .",
    ],
  },
  it: {
    lines: [
      "Non=not | pensavo=I thought | che=that | saresti_tornato=you would come back | .",
      "Resta=stay | ancora_un_po'=a little longer | . | È=it is | ancora=still | presto=early | .",
      "Questa_volta=this time | , | dimmi=tell me | la=the | verità=truth | .",
    ],
  },
  pt: {
    lines: [
      "Não=not | achei=I thought | que=that | você=you | voltaria=would come back | .",
      "Fica=stay | mais_um_pouco=a little longer | . | Ainda=still | é=it is | cedo=early | .",
      "Desta_vez=this time | , | me_diz=tell me | a=the | verdade=truth | .",
    ],
  },
  ja: {
    cjk: true,
    lines: [
      "{戻|もど}ってくる=to come back=もどってくる | とは=(quotes a thought) | {思|おも}わなかった=didn't think=おもわなかった | 。",
      "もう{少|すこ}し=a little more=もうすこし | いて=stay | 。 | まだ=still | {早|はや}い=early=はやい | よ=(you know) | 。",
      "{今度|こんど}こそ=this time, for sure=こんどこそ | {本当|ほんとう}の=true=ほんとうの | こと=thing | を=(marks the object) | {言|い}って=tell me=いって | 。",
    ],
  },
  ko: {
    lines: [
      "네가=you=nega | 돌아올_줄=that you'd come back=doraol jul | 몰랐어=I didn't know=mollasseo | .",
      "조금만_더=just a little more=jogeumman deo | 있어=stay=isseo | . | 아직=still=ajik | 이르잖아=it's early, you know=ireujana | .",
      "이번엔=this time=ibeonen | 진실을=the truth=jinsireul | 말해_줘=tell me=malhae jwo | .",
    ],
  },
  zh: {
    cjk: true,
    ruby: true,
    lines: [
      "我=I=wǒ | 没想到=didn't expect=méi xiǎngdào | 你=you=nǐ | 会=would=huì | 回来=come back=huílái | 。",
      "再=a bit more=zài | 待=stay=dāi | 一会儿=a moment=yíhuìr | 吧=(soft suggestion)=ba | 。 | 还=still=hái | 早=early=zǎo | 呢=(softener)=ne | 。",
      "这次=this time=zhè cì | ， | 告诉=tell=gàosu | 我=me=wǒ | 真相=the truth=zhēnxiàng | 。",
    ],
  },
};

export const LINE_COUNT = 3;

/** A piece of furigana-aware text: plain text, or a base with its reading drawn over it. */
export type RubyPart = { text: string; rt?: string };

export type LineToken = {
  /** The text as read, without readings. */
  plain: string;
  /** The text with its readings, for drawing. */
  parts: RubyPart[];
  /** What it means, in English. Null for punctuation, which cannot be looked up. */
  gloss: string | null;
  /** How it is said, shown in the word card. */
  reading: string | null;
};

const FURIGANA = /\{([^|}]+)\|([^}]+)\}/g;

function rubyParts(text: string): RubyPart[] {
  const parts: RubyPart[] = [];
  let at = 0;
  for (const match of text.matchAll(FURIGANA)) {
    if (match.index > at) parts.push({ text: text.slice(at, match.index) });
    parts.push({ text: match[1], rt: match[2] });
    at = match.index + match[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

export function lineTokens(lang: FilmLanguage, index: number): LineToken[] {
  const script = LINES[lang];
  return script.lines[index % LINE_COUNT].split(" | ").map((raw) => {
    const [t, gloss, reading] = raw.split("=");
    const text = t.replace(/_/g, " ");
    const plain = text.replace(FURIGANA, "$1");
    const parts = script.ruby && reading ? [{ text: plain, rt: reading }] : rubyParts(text);
    return { plain, parts, gloss: gloss || null, reading: reading || null };
  });
}

/** Whether a space goes before token `i`, as the language writes it. */
export function spaceBefore(lang: FilmLanguage, tokens: LineToken[], i: number): boolean {
  if (i === 0 || LINES[lang].cjk) return false;
  const token = tokens[i];
  if (!token.gloss && /^[.,!?;:]$/.test(token.plain)) return false;
  return !/^[¿¡]$/.test(tokens[i - 1].plain);
}

export function lineText(lang: FilmLanguage, index: number): string {
  const tokens = lineTokens(lang, index);
  return tokens.map((tk, i) => (spaceBefore(lang, tokens, i) ? " " : "") + tk.plain).join("");
}

/** Seconds each line stays up, and the gap after it. Three lines make one loop. */
export const LINE_ON = 4.4;
export const LINE_GAP = 0.7;
export const LOOP = (LINE_ON + LINE_GAP) * LINE_COUNT;

/** Which line shows at `t` seconds into the loop, or -1 between lines. */
export function lineAt(t: number): number {
  const at = ((t % LOOP) + LOOP) % LOOP;
  const slot = Math.floor(at / (LINE_ON + LINE_GAP));
  return at - slot * (LINE_ON + LINE_GAP) < LINE_ON ? slot : -1;
}

/** Where the preview's progress bar stands: 38% into the film, plus the loop. */
export function playhead(film: PreviewFilm, t: number): { at: number; total: number } {
  const total = film.minutes * 60;
  return { at: total * 0.38 + (((t % LOOP) + LOOP) % LOOP), total };
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mm = String(Math.floor(s / 60) % 60).padStart(2, "0");
  return `${Math.floor(s / 3600)}:${mm}:${String(s % 60).padStart(2, "0")}`;
}

/** Subling's starting colours for a preview: a spread of new, known and learning words. */
const START = ["new", "known", "learning", "known", "new"] as const;
export type WordState = "new" | "learning" | "known";
export const startingState = (wordIndex: number): WordState => START[wordIndex % START.length];

/** Subling's own code for a language: Chinese is written as simplified Chinese there. */
export const sublingCode = (lang: FilmLanguage): string => (lang === "zh" ? "zh-CN" : lang);

/** The film language a Subling language code stands for ("zh-CN" is Chinese), if Pier has one. */
export function filmLanguageOf(code: string | null | undefined): FilmLanguage | null {
  const base = (code ?? "").toLowerCase().split(/[-_]/)[0];
  return isFilmLanguage(base) ? base : null;
}

/**
 * "Watch and learn": a film in each language, the one being learned first, never one in the
 * viewer's own language.
 */
export function watchAndLearn(learning: string | null | undefined, native: string): Meta[] {
  const first = filmLanguageOf(learning);
  const own = filmLanguageOf(native);
  const order = first ? [first, ...FILM_ORDER.filter((l) => l !== first)] : FILM_ORDER;
  return order
    .filter((l) => l !== own)
    .map((l) => {
      const film = FILMS[l];
      return {
        id: film.imdb,
        imdb_id: film.imdb,
        type: film.type,
        name: film.title,
        poster: posterUrl(film.imdb),
        background: stillUrl(film.imdb),
        releaseInfo: String(film.year),
        originalLanguage: l,
      };
    });
}
