import { useMemo } from "react";
import { useSidebarNavigation } from "@/chrome/context-page-navigation";
import type { NavItem } from "@/chrome/nav-items";
import { visibleNavigation } from "@/chrome/navigation-policy";
import type { HomeRowCustomization } from "@/lib/home-customization";
import { MIX_BANNER, PICKS_BANNER, type HomeTile } from "@/lib/home-tiles";
import { useT } from "@/lib/i18n";
import { displayRowTitle } from "../customizable-rows";
import type { HomeRow } from "../home-types";

export type Translate = ReturnType<typeof useT>;

/** Pages a tile can open: every one the menu could show, also the ones hidden from it. */
export function useTilePages(): NavItem[] {
  const { items, policy } = useSidebarNavigation();
  const key = `${items.map((item) => item.id).join()}|${JSON.stringify(policy)}`;
  return useMemo(
    () =>
      visibleNavigation(items, policy).filter(
        (item) => item.view !== "home" && item.view !== "kids" && !(item.pinGated && policy.locked),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
}

/** A row under the name the user gave it on the normal Home, or its own. */
export function rowName(row: HomeRow, custom: HomeRowCustomization, t: Translate): string {
  return custom.renamed[row.key] ?? displayRowTitle(row, false, t);
}

/** A tile in words: what it shows, and what kind of tile that is. */
export function describeTile(
  tile: HomeTile,
  rows: ReadonlyMap<string, HomeRow>,
  pages: readonly NavItem[],
  custom: HomeRowCustomization,
  t: Translate,
): { name: string; kind: string; missing: boolean } {
  const missing = { name: t("Not available right now"), missing: true };
  const row = tile.source ? rows.get(tile.source) : undefined;
  switch (tile.kind) {
    case "continue":
      return { name: t("Continue Watching"), kind: t("Row"), missing: false };
    case "streaming":
      return { name: t("Streaming services"), kind: t("Row"), missing: false };
    case "collections":
      return { name: t("Collections"), kind: t("Row"), missing: false };
    case "banner": {
      const kind = t("Banner");
      if (tile.source === MIX_BANNER)
        return { name: t("What you're watching, then picks"), kind, missing: false };
      if (tile.source === PICKS_BANNER) return { name: t("Featured picks"), kind, missing: false };
      return row ? { name: rowName(row, custom, t), kind, missing: false } : { kind, ...missing };
    }
    case "page": {
      const kind = t("Page");
      const page = pages.find((item) => item.id === tile.source);
      if (!page) return { kind, ...missing };
      return { name: tile.name ?? t(page.label), kind, missing: false };
    }
    case "row": {
      const kind = tile.look === "top10" ? t("Top 10") : t("Row");
      if (!row) return { kind, ...missing };
      return { name: tile.name ?? rowName(row, custom, t), kind, missing: false };
    }
  }
}
