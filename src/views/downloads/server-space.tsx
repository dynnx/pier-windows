import { useSyncExternalStore } from "react";
import { useT } from "@/lib/i18n";
import { savedSpace, subscribeSaved } from "@/lib/server/saved";
import { fmtBytes } from "./downloads-format";

/** How full Pier Server is. The folder itself is chosen where the server runs. */
export function ServerSpace() {
  const t = useT();
  const { limitBytes, usedBytes, freeBytes } = useSyncExternalStore(subscribeSaved, savedSpace);
  const left = limitBytes > 0 ? Math.min(freeBytes, Math.max(0, limitBytes - usedBytes)) : freeBytes;
  return (
    <span className="text-[12.5px] tabular-nums text-ink-muted">
      {t("{used} used on the server, {free} free", {
        used: fmtBytes(usedBytes),
        free: fmtBytes(left),
      })}
    </span>
  );
}
