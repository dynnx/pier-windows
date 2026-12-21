import { resetHomeRows, type HomeRowCustomization } from "@/lib/home-customization";
import { CHRISTMAS_ROW } from "./bp-home-mix";

/** Harbor's own rows under Continue Watching, in their first order. The same keys on every device. */
export const BP_OWN_ROWS = ["home-manga", "new-episodes", "coming-up"] as const;
export type BpOwnRowKey = (typeof BP_OWN_ROWS)[number];

const isOwn = (key: string): key is BpOwnRowKey => (BP_OWN_ROWS as readonly string[]).includes(key);

const texts = (value: unknown): string[] =>
  Array.isArray(value) ? [...new Set(value.filter((v) => typeof v === "string"))] : [];

/**
 * The saved Home layout with every part the shape the code expects. A layout synced from
 * another device is stored as it came, and one bad field must not leave a TV without a Home.
 */
export function safeHomeRows(raw: unknown): HomeRowCustomization {
  const base = resetHomeRows();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const saved = raw as Partial<HomeRowCustomization>;
  const renamed: unknown = saved.renamed;
  return {
    ...base,
    ...saved,
    order: texts(saved.order),
    hidden: texts(saved.hidden),
    shown: texts(saved.shown),
    numerals: texts(saved.numerals),
    listRows: texts(saved.listRows),
    customSources: Array.isArray(saved.customSources) ? saved.customSources : [],
    renamed:
      renamed && typeof renamed === "object" && !Array.isArray(renamed)
        ? Object.fromEntries(Object.entries(renamed).filter(([, name]) => typeof name === "string"))
        : {},
  };
}

/**
 * Every row in the order Home shows it, rows this TV does not have included. Christmas Picks
 * stands under Streaming until somebody moves it, so right above the first catalog row.
 */
function fullOrder(
  custom: HomeRowCustomization,
  catalog: readonly string[],
  christmas = false,
): string[] {
  const placed = new Set(custom.order);
  const keys = [
    ...BP_OWN_ROWS.filter((key) => !placed.has(key)),
    ...custom.order,
    ...catalog.filter((key) => !placed.has(key)),
  ];
  if (christmas && !placed.has(CHRISTMAS_ROW)) {
    const at = keys.findIndex((key) => !isOwn(key));
    keys.splice(at < 0 ? keys.length : at, 0, CHRISTMAS_ROW);
  }
  return keys;
}

export type BpOwnRowSlot = {
  key: BpOwnRowKey;
  /** The catalog row it stands under, or null right under Continue Watching. */
  after: string | null;
};

export type BpHomeSlot = { key: BpOwnRowKey | typeof CHRISTMAS_ROW; after: string | null };

/** Where Harbor's own rows and Christmas Picks go among the catalog rows, from top to bottom. */
export function bpHomeSlots(
  custom: HomeRowCustomization,
  catalog: readonly string[],
  christmas: boolean,
): BpHomeSlot[] {
  const shown = new Set(catalog);
  const slots: BpHomeSlot[] = [];
  let after: string | null = null;
  for (const key of fullOrder(custom, catalog, christmas)) {
    if (key === CHRISTMAS_ROW) {
      if (christmas) slots.push({ key, after });
    } else if (isOwn(key)) slots.push({ key, after });
    else if (shown.has(key)) after = key;
  }
  return slots;
}

/** Where Harbor's own rows go among the catalog rows on screen, from top to bottom. */
export function bpOwnRowSlots(
  custom: HomeRowCustomization,
  catalog: readonly string[],
): BpOwnRowSlot[] {
  return bpHomeSlots(custom, catalog, false) as BpOwnRowSlot[];
}

/**
 * One step up or down for one of Harbor's own rows, past the next row this TV lists. Rows only
 * other devices have keep their place, and catalog rows below the own ones stay unplaced.
 * (Settings → Home rows, bp-home-rows-group.tsx.)
 */
export function moveBpOwnRow(
  custom: HomeRowCustomization,
  catalog: readonly string[],
  key: BpOwnRowKey,
  delta: -1 | 1,
): HomeRowCustomization {
  const order = fullOrder(custom, catalog);
  const listed = new Set<string>([...BP_OWN_ROWS, ...catalog]);
  const from = order.indexOf(key);
  let to = from + delta;
  while (to >= 0 && to < order.length && !listed.has(order[to])) to += delta;
  if (to < 0 || to >= order.length) return custom;
  order.splice(from, 1);
  order.splice(to, 0, key);
  const placed = new Set(custom.order);
  let end = order.length;
  while (end > 0 && !isOwn(order[end - 1]) && !placed.has(order[end - 1])) end -= 1;
  return { ...custom, order: order.slice(0, end) };
}

/** Every row "Customize home" lists, hidden ones too, in the order Home has them. */
export function bpListedRows(
  custom: HomeRowCustomization,
  catalog: readonly string[],
  christmas: boolean,
): string[] {
  const listed = new Set<string>([...BP_OWN_ROWS, ...catalog]);
  if (christmas) listed.add(CHRISTMAS_ROW);
  return [...new Set(fullOrder(custom, catalog, christmas))].filter((key) => listed.has(key));
}

/**
 * Puts a row at a place in the list "Customize home" shows. Rows only other devices have keep
 * their place, and the catalog rows under the last one somebody placed stay unplaced, so a new
 * row still comes in where it belongs.
 */
export function placeBpHomeRow(
  custom: HomeRowCustomization,
  catalog: readonly string[],
  christmas: boolean,
  key: string,
  to: number,
): HomeRowCustomization {
  const listed = bpListedRows(custom, catalog, christmas);
  const from = listed.indexOf(key);
  if (from < 0 || to < 0 || to >= listed.length || to === from) return custom;
  const neighbour = listed[to];
  const order = fullOrder(custom, catalog, christmas);
  order.splice(order.indexOf(key), 1);
  order.splice(order.indexOf(neighbour) + (to > from ? 1 : 0), 0, key);
  const placed = new Set(custom.order);
  const loose = (row: string) =>
    row !== key && row !== CHRISTMAS_ROW && !isOwn(row) && !placed.has(row);
  let end = order.length;
  while (end > 0 && loose(order[end - 1])) end -= 1;
  return { ...custom, order: order.slice(0, end) };
}

/** One step up or down for a row, past the next row this TV lists. */
export function moveBpHomeRow(
  custom: HomeRowCustomization,
  catalog: readonly string[],
  christmas: boolean,
  key: string,
  delta: -1 | 1,
): HomeRowCustomization {
  const from = bpListedRows(custom, catalog, christmas).indexOf(key);
  return from < 0 ? custom : placeBpHomeRow(custom, catalog, christmas, key, from + delta);
}
