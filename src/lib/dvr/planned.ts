import { useSyncExternalStore } from "react";
import type { DvrPlan } from "./types";

// Only which shows will be recorded, for the guide. Its hundreds of blocks must
// not draw again each time a running recording reports its size.

const listeners = new Set<() => void>();
let ids: ReadonlySet<string> = new Set();

export function publishPlans(plans: readonly DvrPlan[]): void {
  const next = plans.filter((plan) => !plan.missed).map((plan) => plan.id);
  if (next.length === ids.size && next.every((id) => ids.has(id))) return;
  ids = new Set(next);
  for (const changed of listeners) changed();
}

const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => listeners.delete(changed);
};

export function usePlanned(id: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => ids.has(id),
    () => false,
  );
}
