import { invoke } from "@tauri-apps/api/core";
import { isDurableKey } from "@/lib/durable-store";

/**
 * The first start on Windows copies the official Harbor's data (src-tauri/src/official_import.rs).
 * If Harbor was open, a later start tries again, and that replaces Pier's own web data. So this
 * watches whether the user has made or changed anything here, and tells the native side.
 */
const BASELINE_KEY = "harbor.official-import.v1";
/** What the app writes by itself right after it opens is not the user's. */
const SETTLE_MS = 15_000;
const CHECK_MS = 3_000;

/** Signing in writes these. Later renewals of the same sign-in do not count. */
const SIGN_IN = /^harbor\..*(session|token|auth|key)\b(?!.*migrated)(?!.*repaired)/;
/** Databases that hold what the user added, not caches. */
const OWN_DATABASES = new Set([
  "harbor-custom-artwork",
  "harbor-ebook-plugins",
  "harbor-fonts",
  "harbor-local-library",
  "harbor-music-gifs",
  "harbor-reader-backgrounds",
  "harbor-theme",
]);

type Status = { watch: boolean; seen: boolean; notice: "profiles" | "rest" | null };
type Baseline = Record<string, string>;

function hash(text: string): string {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  }
  return `${text.length}.${(value >>> 0).toString(36)}`;
}

function isOwnKey(key: string): boolean {
  if (key === "harbor.onboarding" || key.startsWith("harbor.manualwatched.fromremote")) {
    return false;
  }
  return (
    isDurableKey(key) ||
    key === "harbor.settings" ||
    key.startsWith("harbor.settings.") ||
    SIGN_IN.test(key)
  );
}

/** The part of a stored value that only the user changes. */
function ownPart(key: string, value: string): string {
  if (key === "harbor.profiles.v1") {
    // Opening another profile is not a change to it.
    try {
      return JSON.stringify((JSON.parse(value) as { profiles?: unknown }).profiles ?? []);
    } catch {
      return value;
    }
  }
  if (key.startsWith("harbor.installed-addons")) {
    // Their descriptions are fetched again now and then.
    try {
      const list = JSON.parse(value) as Array<{ transportUrl?: string }>;
      return JSON.stringify(list.map((addon) => addon.transportUrl));
    } catch {
      return value;
    }
  }
  if (key === "harbor.auth" || key.startsWith("harbor.auth.")) {
    try {
      return (JSON.parse(value) as { authKey?: string }).authKey ?? "";
    } catch {
      return "";
    }
  }
  return SIGN_IN.test(key) ? "" : value;
}

const hashed = new Map<string, { value: string; hash: string }>();

export function ownData(): Baseline {
  const out: Baseline = {};
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (!key || !isOwnKey(key)) continue;
    const value = localStorage.getItem(key);
    if (!value || value === "null") continue;
    let known = hashed.get(key);
    if (known?.value !== value) {
      known = { value, hash: hash(ownPart(key, value)) };
      hashed.set(key, known);
    }
    out[key] = known.hash;
  }
  return out;
}

export function sameData(a: Baseline, b: Baseline): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

function readBaseline(): Baseline | null {
  try {
    return JSON.parse(localStorage.getItem(BASELINE_KEY) ?? "null") as Baseline | null;
  } catch {
    return null;
  }
}

function watch(seen: boolean): void {
  const stored = readBaseline();
  let ended = false;
  let used = false;
  const report = (untouched: boolean) =>
    invoke("official_import_report", { untouched }).catch(() => {});

  const put = IDBObjectStore.prototype.put;
  const add = IDBObjectStore.prototype.add;
  const end = () => {
    if (ended) return;
    ended = true;
    window.clearInterval(timer);
    window.removeEventListener("pointerdown", onInput, true);
    window.removeEventListener("keydown", onInput, true);
    window.removeEventListener("pagehide", check);
    IDBObjectStore.prototype.put = put;
    IDBObjectStore.prototype.add = add;
    localStorage.removeItem(BASELINE_KEY);
    hashed.clear();
    void report(false);
  };
  const keep = () => {
    baseline = ownData();
    try {
      localStorage.setItem(BASELINE_KEY, JSON.stringify(baseline));
    } catch {
      end();
    }
  };
  const check = () => {
    if (ended || sameData(baseline, ownData())) return;
    if (used) end();
    else keep();
  };
  const onInput = () => {
    check();
    used = true;
  };
  const guarded = <T extends typeof put>(write: T) =>
    function (this: IDBObjectStore, ...args: Parameters<T>) {
      if (used && OWN_DATABASES.has(this.transaction.db.name)) end();
      return write.apply(this, args);
    } as T;

  let baseline = stored ?? {};
  const timer = window.setInterval(check, CHECK_MS);
  // Changed since the last start, or a baseline that has gone: never guess that it was not the user.
  if (stored ? !sameData(stored, ownData()) : seen) {
    end();
    return;
  }
  IDBObjectStore.prototype.put = guarded(put);
  IDBObjectStore.prototype.add = guarded(add);
  window.addEventListener("pointerdown", onInput, true);
  window.addEventListener("keydown", onInput, true);
  window.addEventListener("pagehide", check);
  window.setTimeout(() => {
    check();
    used = true;
  }, SETTLE_MS);
  keep();
  if (!ended) void report(true);
}

async function tell(which: "profiles" | "rest"): Promise<void> {
  const [{ t }, { emitListToast }, { recordNotice }] = await Promise.all([
    import("@/lib/i18n"),
    import("@/components/lists/list-toast"),
    import("@/lib/notice-center/notice-store"),
  ]);
  const text =
    which === "profiles"
      ? t("Close Harbor and reopen Pier to bring over your profiles and sign-ins.")
      : t("Close Harbor and reopen Pier to bring over the rest of your sign-ins and settings.");
  // Also in the bell, for anyone who looked away.
  recordNotice({ kind: "alert", title: text });
  emitListToast(text, "error", undefined, 12_000);
  await invoke("official_import_told");
}

/** Main window on Windows only, after user-data.json is restored and before the first render. */
export async function followOfficialImport(): Promise<void> {
  const status = await invoke<Status | null>("official_import_status").catch(() => null);
  if (!status) return;
  if (status.watch) watch(status.seen);
  const { notice } = status;
  if (notice) window.setTimeout(() => void tell(notice).catch(() => {}), 5_000);
}
