import { isComicSource, type MangaSourceWords } from "./is-comic";

/** What a manga source has, as far as its name says or as the reader chose. */
export type Holds = "manga" | "comics" | "both";

export const HOLDS: readonly Holds[] = ["manga", "comics", "both"];
export const FREE_COMICS_ID = "free-comics";

const CHOSEN_KEY = "harbor.manga.sourceholds.v1";
const FREE_OFF_KEY = "harbor.manga.freecomics.off.v1";

const listeners = new Set<() => void>();
let chosen: Record<string, Holds> | null = null;

function read(): Record<string, Holds> {
  if (chosen) return chosen;
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(CHOSEN_KEY) ?? "{}");
    chosen = Object.fromEntries(
      Object.entries(raw && typeof raw === "object" ? raw : {}).filter(
        (entry): entry is [string, Holds] => HOLDS.includes(entry[1] as Holds),
      ),
    );
  } catch {
    chosen = {};
  }
  return chosen;
}

const tell = () => {
  for (const listener of listeners) listener();
};

export function subscribeHolds(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function holdsOf(source: MangaSourceWords & { id: string; kind?: string }): Holds {
  if (source.id === FREE_COMICS_ID) return "comics";
  const own = read()[source.id];
  if (own) return own;
  if (source.kind === "komga" || source.kind === "kavita" || source.kind === "opds") return "both";
  return isComicSource(source) ? "comics" : "manga";
}

export function setHolds(id: string, holds: Holds): void {
  if (read()[id] === holds) return;
  chosen = { ...read(), [id]: holds };
  try {
    localStorage.setItem(CHOSEN_KEY, JSON.stringify(chosen));
  } catch {
    // It still counts until the app closes.
  }
  tell();
}

let freeOff: boolean | null = null;

/** The built-in library is there from the start, until the reader turns it off. */
export function freeComicsOn(): boolean {
  if (freeOff === null) {
    try {
      freeOff = localStorage.getItem(FREE_OFF_KEY) === "1";
    } catch {
      freeOff = false;
    }
  }
  return !freeOff;
}

export function setFreeComicsOn(on: boolean): void {
  freeOff = !on;
  try {
    if (on) localStorage.removeItem(FREE_OFF_KEY);
    else localStorage.setItem(FREE_OFF_KEY, "1");
  } catch {
    // It still counts until the app closes.
  }
  tell();
}
