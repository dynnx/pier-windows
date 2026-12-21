import { getSecret, setSecret, subscribeSecretsReady } from "@/lib/secret-store";
import type { CloudTrouble, GitHubUser } from "./github";
import { forgetAskOrder } from "./ask-everywhere";
import { forgetRosterBook } from "./roster-shelf";

const KEY = "harbor.github.session.v1";
const SYNCED_KEY = "harbor.github.synced.v1";
const PAUSED_KEY = "harbor.github.paused.v1";
/** The key the sync passphrase gives, never the passphrase itself. It goes with the sign-in. */
export const SEAL_KEY = "harbor.github.seal.v1";

export type CloudSession = GitHubUser & { token: string; gist: string | null };

export type CloudState = {
  user: GitHubUser | null;
  working: boolean;
  /** Null while all is well. Being offline is not worth a word. */
  trouble: Exclude<CloudTrouble, "offline"> | null;
  syncedAt: number | null;
  /** Signed in, but this device keeps to itself for now. */
  paused: boolean;
};

let session: CloudSession | null | undefined;
let state: CloudState = {
  user: null,
  working: false,
  trouble: null,
  syncedAt: null,
  paused: false,
};
const watchers = new Set<() => void>();
type SignInListener = (again: boolean) => void;
const signInListeners = new Set<SignInListener>();

/** Told when someone has just signed in here, and whether it is the same person again. */
export function onGitHubSignIn(listener: SignInListener): () => void {
  signInListeners.add(listener);
  return () => void signInListeners.delete(listener);
}

function readPaused(): boolean {
  try {
    return localStorage.getItem(PAUSED_KEY) === "1";
  } catch {
    return false;
  }
}

function keepPaused(paused: boolean): void {
  try {
    if (paused) localStorage.setItem(PAUSED_KEY, "1");
    else localStorage.removeItem(PAUSED_KEY);
  } catch {
    void 0;
  }
}

/** Pier's own sync off or on for this device. The sign-in stays. */
export function pauseCloud(paused: boolean): void {
  if (!cloudSession()) return;
  keepPaused(paused);
  tell({ paused, working: false });
}

function parse(raw: string | null): CloudSession | null {
  try {
    const held = JSON.parse(raw ?? "") as Partial<CloudSession>;
    if (typeof held.token !== "string" || !held.token || typeof held.login !== "string")
      return null;
    const text = (value: unknown) => (typeof value === "string" && value ? value : null);
    return {
      token: held.token,
      login: held.login,
      name: text(held.name),
      picture: text(held.picture),
      gist: text(held.gist),
    };
  } catch {
    return null;
  }
}

function readSynced(): number | null {
  try {
    return Number(localStorage.getItem(SYNCED_KEY)) || null;
  } catch {
    return null;
  }
}

const userOf = (held: CloudSession | null): GitHubUser | null =>
  held && { login: held.login, name: held.name, picture: held.picture };

function tell(next: Partial<CloudState>): void {
  state = { ...state, ...next };
  watchers.forEach((notify) => notify());
}

function reload(): void {
  session = parse(getSecret(KEY));
  tell({ user: userOf(session), syncedAt: session ? readSynced() : null, paused: readPaused() });
}

export function cloudSession(): CloudSession | null {
  if (session === undefined) {
    session = parse(getSecret(KEY));
    const syncedAt = session ? readSynced() : null;
    state = { ...state, user: userOf(session), syncedAt, paused: readPaused() };
  }
  return session;
}

export function cloudState(): CloudState {
  cloudSession();
  return state;
}

/** The stored sign-in is read a moment after the app has started. */
let listening = false;
export function subscribeCloud(notify: () => void): () => void {
  watchers.add(notify);
  if (!listening) {
    listening = true;
    subscribeSecretsReady(reload);
  }
  return () => void watchers.delete(notify);
}

export function signedIn(user: GitHubUser, token: string): void {
  const before = cloudSession();
  // The same person signing in again goes on where they were.
  const same = before?.login === user.login;
  if (before && !same) {
    forgetRosterBook();
    forgetAskOrder();
  }
  if (!same) setSecret(SEAL_KEY, null);
  session = { ...user, token, gist: same ? before.gist : null };
  setSecret(KEY, JSON.stringify(session));
  keepPaused(same && state.paused);
  tell({
    user: userOf(session),
    trouble: null,
    syncedAt: same ? state.syncedAt : null,
    paused: same && state.paused,
  });
  signInListeners.forEach((listener) => listener(same));
}

export function rememberGist(gist: string | null): void {
  const held = cloudSession();
  if (!held || held.gist === gist) return;
  session = { ...held, gist };
  setSecret(KEY, JSON.stringify(session));
}

/** Everything on this device stays as it is. */
export function signOutOfGitHub(): void {
  session = null;
  setSecret(KEY, null);
  setSecret(SEAL_KEY, null);
  forgetRosterBook();
  forgetAskOrder();
  try {
    localStorage.removeItem(SYNCED_KEY);
  } catch {
    void 0;
  }
  keepPaused(false);
  tell({ user: null, working: false, trouble: null, syncedAt: null, paused: false });
}

export function noteCloudWork(next: Partial<Omit<CloudState, "user">>): void {
  if (!cloudSession()) return;
  if (next.syncedAt) {
    try {
      localStorage.setItem(SYNCED_KEY, String(next.syncedAt));
    } catch {
      void 0;
    }
  }
  tell(next);
}
