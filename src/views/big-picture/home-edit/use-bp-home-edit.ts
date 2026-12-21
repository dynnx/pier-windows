import { useCallback, useEffect, useMemo, useRef } from "react";
import { readHomeCarry, saveHomeCarry } from "@/lib/cloud/home-layout";
import type { HomeRowCustomization } from "@/lib/home-customization";
import { useProfiles } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";
import type { HomeRow } from "@/views/home/home-types";
import { useBpChristmas } from "../bp-feast-row";
import { CHRISTMAS_ROW } from "../bp-home-mix";
import { BP_OWN_ROWS, safeHomeRows } from "../bp-home-rows";
import { useBpT } from "../bp-i18n";
import { useBpCatalog } from "../use-bp-catalog";
import { useBpMangaAllowed } from "../use-bp-own-rows";

export type BpHomeEdit = {
  custom: HomeRowCustomization;
  /** Every catalog row of this TV, hidden ones too. */
  all: HomeRow[];
  rows: ReadonlyMap<string, HomeRow>;
  loading: boolean;
  christmas: boolean;
  /** Pier's own rows this profile can have. */
  own: string[];
  nameOf: (key: string) => string;
  /** The name a row came with. */
  ownName: (key: string) => string;
  save: (patch: Partial<HomeRowCustomization>) => void;
  /** Rows shown as normal ones although Home would number them by itself. */
  plain: string[];
  savePlain: (plain: string[]) => void;
};

/** The saved Home of this profile, with what it takes to change it and to name its rows. */
export function useBpHomeEdit(): BpHomeEdit {
  const t = useBpT();
  const { settings, update } = useSettings();
  const { activeId } = useProfiles();
  const pid = activeId ?? "default";
  const { all, loading } = useBpCatalog();
  const manga = useBpMangaAllowed();
  const christmas = useBpChristmas();
  const custom = useMemo(() => safeHomeRows(settings.homeRows), [settings.homeRows]);
  const rows = useMemo(() => new Map(all.map((row) => [row.key, row])), [all]);
  const own = useMemo(() => BP_OWN_ROWS.filter((key) => manga || key !== "home-manga"), [manga]);

  // Two edits can come before the settings are handed back.
  const held = useRef(custom);
  useEffect(() => {
    held.current = custom;
  }, [custom]);
  const save = useCallback(
    (patch: Partial<HomeRowCustomization>) => {
      held.current = { ...held.current, ...patch };
      update({ homeRows: held.current });
    },
    [update],
  );

  const ownName = (key: string): string => {
    if (key === "home-manga") return t("Continue Reading");
    if (key === "new-episodes") return t("New Releases");
    if (key === "coming-up") return t("Coming Up");
    if (key === CHRISTMAS_ROW) return t("Christmas Picks");
    const row = rows.get(key);
    return row ? t(row.name) : t("Not available right now");
  };

  return {
    custom,
    all,
    rows,
    loading,
    christmas,
    own,
    ownName,
    nameOf: (key) => custom.renamed[key] ?? ownName(key),
    save,
    plain: readHomeCarry(pid).plain,
    savePlain: (plain) => saveHomeCarry(pid, { ...readHomeCarry(pid), plain }),
  };
}
