import { useSyncExternalStore } from "react";
import { gitHubHosts } from "@/lib/cloud/config";
import { GitHub } from "@/lib/cloud/github";
import { sendToGitHub } from "@/lib/cloud/send";
import {
  cloudSession,
  cloudState,
  onGitHubSignIn,
  signedIn,
  signOutOfGitHub,
  subscribeCloud,
} from "@/lib/cloud/session";
import { harborServer } from "@/lib/server/info";
import {
  copySublingWords,
  installSublingHost,
  linkSubling,
  setSublingValues,
  sublingValues,
  watchSublingValues,
} from "./host";
import {
  keepApart,
  keptApart,
  otherProfiles,
  ownsSubling,
  ownSubling,
  sublingOwned,
} from "./owner";
import { startSublingEngine } from "./state";

/**
 * Joins Subling's word sync with the Pier account. Both keep their own file on GitHub and their own
 * sync; what is shared is the sign-in. Subling's part, and the first sync that only adds words, is
 * in public/subling/host/link.js.
 */

export type SublingAccount = {
  /** Subling runs in this Pier and may be joined with the account. */
  here: boolean;
  /** Signing in to Pier turns the words on too. */
  follows: boolean;
  /** The profile in use is the one the words belong to. */
  mine: boolean;
  login: string | null;
  refused: boolean;
  syncedAt: number | null;
  working: boolean;
  failed: boolean;
  /** Signed in with another account than Pier, and nobody has said what to do about it. */
  ask: boolean;
};

type Config = { token?: string; login?: string };
type Progress = { lastSync?: number; signinAgain?: boolean };

const KEYS = ["syncConfig", "syncState"];
/** A copy of the words for another profile goes without the sign-in and its times. */
const SIGN_IN_KEYS = [...KEYS, "syncSettingsTs"];

let token: string | null = null;
let state: SublingAccount = {
  here: false,
  follows: false,
  mine: true,
  login: null,
  refused: false,
  syncedAt: null,
  working: false,
  failed: false,
  ask: false,
};
/** The sign-in last tried by itself, so that one GitHub turns down is not tried on and on. */
let tried = "";
/** Turned off while the sign-in was still on its way. */
let unwanted = false;
const watchers = new Set<() => void>();
/** Subling's words are only read once the account is looked at, or a while after the start. */
const WAKE_MS = 12_000;
let awake = false;
let wake = () => {};

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function tell(next: Partial<SublingAccount>): void {
  state = { ...state, ...next };
  const pier = cloudState().user?.login;
  const { mine, login } = state;
  state.ask = !!(mine && pier && login && !same(pier, login) && !keptApart(pier, login));
  watchers.forEach((notify) => notify());
}

async function refresh(): Promise<void> {
  const { syncConfig, syncState } = (await sublingValues(KEYS)) as {
    syncConfig?: Config;
    syncState?: Progress;
  };
  token = syncConfig?.token || null;
  tell({
    mine: ownsSubling(),
    login: token ? (syncConfig?.login ?? "") : null,
    refused: !!(token && syncState?.signinAgain),
    syncedAt: (token && syncState?.lastSync) || null,
  });
}

/** From here on these words are this profile's, and every other profile goes on with a copy. */
async function claim(): Promise<void> {
  if (sublingOwned()) return;
  await copySublingWords(otherProfiles(), SIGN_IN_KEYS);
  ownSubling();
}

/** Signs Subling in with the Pier account. Nothing changes here or on GitHub when it fails. */
export async function joinSubling(): Promise<void> {
  const session = cloudSession();
  if (!session || state.working || !ownsSubling()) return;
  unwanted = false;
  tell({ working: true, failed: false });
  try {
    await claim();
    startSublingEngine();
    await linkSubling(session.token);
    if (unwanted) await leaveSubling();
  } catch (error) {
    console.warn("[subling] the sign-in could not be shared:", error);
    tell({ failed: true });
  } finally {
    tell({ working: false });
    await refresh();
  }
}

/** Off for this device. The words stay here and on GitHub. */
export async function leaveSubling(): Promise<void> {
  unwanted = true;
  await setSublingValues({ syncConfig: { off: true }, syncState: {} });
  tell({ failed: false });
}

export function sublingLine(
  account: SublingAccount,
  t: (text: string, values?: Record<string, string>) => string,
): string {
  if (account.working) return t("Syncing…");
  if (account.failed) return t(SUBLING_FAILED);
  if (account.login === null)
    return t("Use this account for Subling too. Your words only get added.");
  if (account.refused) return t("GitHub wants you to sign in again.");
  const pier = cloudState().user?.login;
  if (pier && account.login && !same(pier, account.login))
    return t("Syncs with another account, {name}.", { name: account.login });
  if (!account.syncedAt) return t("Not synced yet.");
  const when = new Date(account.syncedAt);
  return t("Last synced {when}", {
    when: when.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }),
  });
}
export const SUBLING_FAILED = "That didn't work. Check the connection and try again.";

/** The other way round: Pier goes on with the account Subling has. */
export async function usePierWithSubling(): Promise<void> {
  if (!token || state.working) return;
  const mine = token;
  tell({ working: true, failed: false });
  try {
    const user = await new GitHub(sendToGitHub, gitHubHosts()).user(mine);
    await claim();
    signedIn(user, mine);
  } catch {
    tell({ failed: true });
  } finally {
    tell({ working: false });
  }
}

export function leaveApart(): void {
  const pier = cloudState().user?.login;
  if (pier && state.login) keepApart(pier, state.login);
  tell({});
}

/** Signing out of Pier may take Subling along. */
export const sharedWithPier = (account: SublingAccount): boolean => {
  const pier = cloudState().user?.login;
  return !!(account.here && account.mine && pier && account.login && same(pier, account.login));
};

export async function signOutOfBoth(): Promise<void> {
  await leaveSubling();
  signOutOfGitHub();
}

/** Both were signed in already, with one and the same account: they are one from now on. */
async function settle(): Promise<void> {
  if (!awake) return;
  await refresh();
  const session = cloudSession();
  if (!session || cloudState().trouble === "signin" || state.working || !state.mine) return;
  if (!state.login || !same(state.login, session.login)) return;
  await claim();
  if (!state.refused || token === session.token || tried === session.token) return;
  tried = session.token;
  await joinSubling();
}

async function afterSignIn(again: boolean, wanted: boolean): Promise<void> {
  awake = true;
  await refresh();
  // Someone who had turned the words off and only had to sign in again keeps them off.
  if (state.login === null && state.mine && wanted && !again) await joinSubling();
  else await settle();
}

/** Mount once, beside Subling's engine. `wanted` is Subling being on in Settings. */
export function followPierAccount(wanted: boolean): () => void {
  if (harborServer()) return () => {};
  installSublingHost();
  const quietly = (job: Promise<void>) =>
    void job.catch((error) => console.warn("[subling] account:", error));
  tell({ here: true, follows: wanted });
  const look = () => quietly(settle());
  wake = () => {
    if (awake) return;
    awake = true;
    look();
  };
  const timer = setTimeout(wake, WAKE_MS);
  if (awake || watchers.size > 0) {
    awake = true;
    look();
  }
  window.addEventListener("harbor:active-profile-changed", look);
  const stops = [
    () => clearTimeout(timer),
    () => window.removeEventListener("harbor:active-profile-changed", look),
    onGitHubSignIn((again) => quietly(afterSignIn(again, wanted))),
    subscribeCloud(look),
    watchSublingValues((keys) => {
      if (!keys || keys.some((key) => KEYS.includes(key))) look();
    }),
  ];
  return () => {
    stops.forEach((stop) => stop());
    tell({ here: false });
  };
}

const subscribe = (notify: () => void) => {
  watchers.add(notify);
  wake();
  return () => void watchers.delete(notify);
};
export const sublingAccount = (): SublingAccount => state;
export function useSublingAccount(): SublingAccount {
  return useSyncExternalStore(subscribe, sublingAccount, sublingAccount);
}
