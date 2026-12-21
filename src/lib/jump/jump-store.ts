import { useSyncExternalStore } from "react";

/** Whether the jump bar is open. Kept out of React context so a key or a menu row can open it. */
let open = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (open === next) return;
  open = next;
  for (const listener of listeners) listener();
}

export const openJump = () => set(true);
export const closeJump = () => set(false);

export function useJumpOpen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => open,
    () => false,
  );
}
