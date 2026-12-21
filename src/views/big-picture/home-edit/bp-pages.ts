import { useMemo } from "react";
import { useSettings } from "@/lib/settings";
import { bpBarStyle } from "../bp-bar-style";
import { bpMenuIsLeft } from "../bp-menu-side";
import {
  useBpBarMenu,
  useBpNavGroups,
  useBpStudioMenu,
  type BpNavEntry,
} from "../bp-studio-nav";
import { bpNavId, type BpNavKind } from "../bp-studio-places";
import { useBpTabGate } from "../bp-top-bar";

const FIXED = new Set<BpNavKind>(["home", "search", "more", "settings"]);
const NONE: readonly string[] = [];

/** The gate of the menu with nothing taken out of it, only what this profile may not open. */
function useOpenGate() {
  const gate = useBpTabGate();
  return useMemo(() => ({ ...gate, navHidden: NONE }), [gate]);
}

/** Every page a tile can open, by the name all Piers share. Hidden ones open too. */
export function useBpTilePages(): ReadonlyMap<string, BpNavEntry> {
  const menu = useBpStudioMenu(useOpenGate());
  return useMemo(() => {
    const all = [...menu.pinned, ...menu.groups.flatMap((group) => group.entries), ...menu.foot];
    return new Map(
      all
        .filter(({ kind }) => kind !== "home" && kind !== "more" && kind !== "more-kids")
        .map((entry) => [bpNavId(entry.kind), entry]),
    );
  }, [menu]);
}

export type BpMenuPart = { id: string; label: string | null; entries: BpNavEntry[] };

/** The pages of the menu that is on now, hidden ones too, in the groups it draws them in. */
export function useBpMenuParts(): BpMenuPart[] {
  const { settings } = useSettings();
  const gate = useOpenGate();
  const column = useBpNavGroups(gate);
  const panel = useBpStudioMenu(gate);
  const bar = useBpBarMenu(panel, gate);
  const left = bpMenuIsLeft(settings.theme.menuPosition);
  const wide = left ? settings.studioMenuStyle !== "floating" : bpBarStyle(settings) === "full";
  return useMemo(() => {
    const parts: BpMenuPart[] = wide
      ? column
      : left
        ? [{ id: "pinned", label: null, entries: panel.pinned }, ...panel.groups]
        : [
            { id: "rooms", label: null, entries: bar.rooms },
            { id: "more", label: "More", entries: bar.more },
          ];
    return parts
      .map(({ id, label, entries }) => ({
        id,
        label,
        entries: entries.filter((entry) => !FIXED.has(entry.kind)),
      }))
      .filter((part) => part.entries.length > 0);
  }, [wide, left, column, panel, bar]);
}
