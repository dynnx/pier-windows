import { useEffect, useRef, useSyncExternalStore } from "react";
import { startCloudRunner, type CloudRunner } from "@/lib/cloud/runner";
import { cloudState, subscribeCloud } from "@/lib/cloud/session";
import { canReachGitHub } from "@/lib/cloud/send";
import { useProfiles } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";
import { followAskWho } from "@/lib/settings/ask-who";
import { linkEnabled, subscribeLinkDevices } from "@/lib/tv-link/devices";
import { linkAvailable, linkOnServer } from "@/lib/tv-link/port";
import { useLinkSync, type LinkSync } from "./use-link-sync";
import { useMangaShelf, type WatchedShelf } from "./use-manga-shelf";

type Shared = { sync: LinkSync; shelf: WatchedShelf };
let shared: Shared | null = null;
let runner: CloudRunner | null = null;
const watchers = new Set<() => void>();

function share(next: Shared | null): void {
  shared = next;
  watchers.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  watchers.add(notify);
  return () => void watchers.delete(notify);
};
const current = () => shared?.sync ?? null;
const currentShelf = () => shared?.shelf ?? null;

/** The one book of choices, for the iPhone link and for GitHub alike. Null until it is there. */
export function useSharedLinkSync(): LinkSync | null {
  return useSyncExternalStore(subscribe, current, current);
}

/** The one look at the manga library, so that nothing taken off it goes unnoticed. */
export function useSharedMangaShelf(): WatchedShelf | null {
  return useSyncExternalStore(subscribe, currentShelf, currentShelf);
}

export async function syncWithGitHubNow(): Promise<void> {
  await runner?.now();
}

const signedInto = (): string | null => {
  const { user, paused } = cloudState();
  return paused ? null : (user?.login ?? null);
};

/** Mount once, in front of everything that talks to other devices. Draws nothing. */
export function SyncHost() {
  const login = useSyncExternalStore(subscribeCloud, signedInto, signedInto);
  const linked = useSyncExternalStore(subscribeLinkDevices, linkEnabled, linkEnabled);
  const cloud = login !== null && canReachGitHub();
  return cloud || ((linkAvailable() || linkOnServer()) && linked) ? (
    <OpenSyncHost login={cloud ? login : null} />
  ) : null;
}

function OpenSyncHost({ login }: { login: string | null }) {
  const { activeId, activeProfile, pickerOpen } = useProfiles();
  const open = activeId != null && !pickerOpen && !activeProfile?.kid;
  const sync = useLinkSync(open);
  const shelf = useMangaShelf();
  const opened = useRef(activeId);
  opened.current = activeId;
  const { settings, update } = useSettings();
  const follow = useRef<(on: boolean) => void>(() => {});
  follow.current = (on) => followAskWho(settings, update, on);

  useEffect(() => {
    share({ sync, shelf });
    return () => share(null);
  }, [sync, shelf]);

  useEffect(() => {
    if (!login) return;
    const mine = startCloudRunner(() => ({
      profile: { ...sync.cloud, library: () => shelf },
      activeId: () => opened.current,
      newId: () => crypto.randomUUID(),
      onAskWho: (on) => follow.current(on),
    }));
    runner = mine;
    mine.soon();
    const stops = [sync.cloud.subscribe(mine.changed), shelf.subscribe(mine.later)];
    return () => {
      stops.forEach((stop) => stop());
      mine.stop();
      if (runner === mine) runner = null;
    };
  }, [login, sync, shelf]);

  useEffect(() => {
    if (login) runner?.soon();
  }, [login, activeId, open]);

  return null;
}
