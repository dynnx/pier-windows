/** The pages of the Subling section, at their addresses under public/subling. */
export const SUBLING_PAGES = [
  { id: "home", label: "Home", path: "home/home.html" },
  { id: "cards", label: "Cards", path: "cards/cards.html" },
  { id: "words", label: "Words", path: "library/library.html#words" },
  { id: "bookmarks", label: "Bookmarks", path: "library/library.html#bookmarks" },
  { id: "history", label: "History", path: "library/library.html#history" },
  { id: "reader", label: "Reader", path: "reader/reader.html" },
] as const;

export type SublingPageId = (typeof SUBLING_PAGES)[number]["id"];

/** Opens the Subling section (App.tsx listens), at the page last asked for. */
export const OPEN_SUBLING_EVENT = "harbor:open-subling";

/** Subling's own settings page, shown in Settings, under Subtitles. */
export const SUBLING_SETTINGS = "options/options.html";
/** Opens it there (App.tsx listens). */
export const OPEN_SUBLING_SETTINGS_EVENT = "harbor:open-subling-settings";

export const isSublingSettings = (path: string): boolean => path.split("#")[0] === SUBLING_SETTINGS;

let asked: string | null = null;
let askedSettings: string | null = null;

export function openSublingPage(path: string): void {
  if (isSublingSettings(path)) {
    askedSettings = path;
    window.dispatchEvent(new Event(OPEN_SUBLING_SETTINGS_EVENT));
    return;
  }
  asked = path;
  window.dispatchEvent(new Event(OPEN_SUBLING_EVENT));
}

/** The page asked for since the last time, if any. */
export function takeAskedPage(): string | null {
  const path = asked;
  asked = null;
  return path;
}

/** The same, for a place in Subling's settings. */
export function takeAskedSettings(): string | null {
  const path = askedSettings;
  askedSettings = null;
  return path;
}

/** Which tab an address under public/subling belongs to. */
export function pageOf(path: string): SublingPageId {
  const [file, hash = ""] = path.split("#");
  const tab = hash.split("/")[0];
  const same = SUBLING_PAGES.filter((page) => page.path.split("#")[0] === file);
  return (same.find((page) => page.path.endsWith(`#${tab}`)) ?? same[0] ?? SUBLING_PAGES[0]).id;
}
