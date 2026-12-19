import { useEffect, useMemo, useSyncExternalStore } from "react";
import { idbCacheGet, idbCacheSet } from "@/lib/idb-cache";
import { assertSafeUrl } from "@/lib/manga/plugins/host-http";
import { safeFetch } from "@/lib/safe-fetch";
import {
  COMMUNITY_LISTS,
  mergeCommunity,
  readCommunityList,
  type CommunityAddon,
  type CommunityKind,
  type CommunityListInfo,
} from "./community-lists";
import { runsCloudStream } from "./works-with";

const DAY = 86_400_000;
/** The number goes up when the rows are read in another way. */
const cacheKey = (id: string) => `community-list:v1:${id}`;

type Held = {
  rows: CommunityAddon[];
  /** When it was read. 0 is "not yet". */
  at: number;
  loading: boolean;
  failed: boolean;
};

const EMPTY: Held = { rows: [], at: 0, loading: false, failed: false };
const held = new Map<string, Held>();
const listeners = new Set<() => void>();
let version = 0;

function put(id: string, next: Partial<Held>): void {
  held.set(id, { ...(held.get(id) ?? EMPTY), ...next });
  version += 1;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

async function get(url: string): Promise<string> {
  const answer = await safeFetch(assertSafeUrl(url), { signal: AbortSignal.timeout(20_000) });
  if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
  return answer.text();
}

const listsFor = (kinds: readonly CommunityKind[] | null): CommunityListInfo[] =>
  COMMUNITY_LISTS.filter(
    (list) =>
      (list.family !== "CloudStream" || runsCloudStream()) &&
      (!kinds?.length || list.kinds.some((kind) => kinds.includes(kind))),
  );

async function load(list: CommunityListInfo, again: boolean): Promise<void> {
  const now = held.get(list.id) ?? EMPTY;
  if (now.loading || (now.failed && !again) || Date.now() - now.at < DAY) return;
  put(list.id, { loading: true, failed: false });
  const kept = now.at ? null : await idbCacheGet(cacheKey(list.id)).catch(() => null);
  if (kept && Array.isArray(kept.data)) {
    const fresh = Date.now() - kept.at < DAY;
    put(list.id, { rows: kept.data as CommunityAddon[], at: kept.at, loading: !fresh });
    if (fresh) return;
  }
  try {
    const rows = await readCommunityList(list, get);
    const at = Date.now();
    put(list.id, { rows, at, loading: false });
    void idbCacheSet(cacheKey(list.id), { at, data: rows }).catch(() => {});
  } catch {
    // Yesterday's list is still worth showing.
    put(list.id, { loading: false, failed: true });
  }
}

export type CommunityState = {
  /** Every add-on in the lists that have answered, each once. */
  rows: CommunityAddon[];
  loading: boolean;
  /** The lists that didn't answer, by name. */
  failed: string[];
  retry: () => void;
};

/** The community lists that can hold these kinds, read when the page that shows them opens. */
export function useCommunityLists(kinds: readonly CommunityKind[] | null): CommunityState {
  const stamp = useSyncExternalStore(subscribe, () => version);
  const wanted = kinds?.join(",") ?? "";
  const lists = useMemo(
    () => listsFor(wanted ? (wanted.split(",") as CommunityKind[]) : null),
    [wanted],
  );
  useEffect(() => {
    for (const list of lists) void load(list, false);
  }, [lists]);
  return useMemo(() => {
    void stamp;
    const states = lists.map((list) => ({ list, state: held.get(list.id) ?? EMPTY }));
    return {
      rows: mergeCommunity(states.map(({ state }) => state.rows)),
      loading: states.some(({ state }) => state.loading || (!state.at && !state.failed)),
      failed: states.flatMap(({ list, state }) => (state.failed ? [list.name] : [])),
      retry: () => {
        for (const { list, state } of states) if (state.failed) void load(list, true);
      },
    };
  }, [lists, stamp]);
}
