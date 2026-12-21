import { focusFirstOf, measureFocusables, type BpDir, type Measured } from "./bp-focus-core";

// A Home made of tiles puts up to three of them side by side in one rail row. Each is a whole
// row of its own in a narrower place, so the remote has to be told two things the rail does not
// know: where Left and Right go at the end of one, and which cells are really in sight, since a
// track that is cut off at its own edge still has cells lying "under" the tile beside it.

export const BP_PANEL = "data-bp-home-panel";
const PANEL = `[${BP_PANEL}]`;

/** The cells whose middle is inside the tile that holds them. */
export function inSightOfPanel(cells: readonly Measured[]): Measured[] {
  const edges = new Map<HTMLElement, DOMRect>();
  return cells.filter(({ el, rect }) => {
    const panel = el.closest<HTMLElement>(PANEL);
    if (!panel) return true;
    let box = edges.get(panel);
    if (!box) {
      box = panel.getBoundingClientRect();
      edges.set(panel, box);
    }
    return rect.cx >= box.left && rect.cx <= box.right;
  });
}

export const hasPanels = (row: HTMLElement): boolean => row.querySelector(PANEL) !== null;

/** Left or Right off the end of a tile: into the tile beside it, at the side the ring comes from. */
export function bpPanelAcross(from: HTMLElement, dir: BpDir, rtl = false): HTMLElement | null {
  if (dir !== "left" && dir !== "right") return null;
  const panel = from.closest<HTMLElement>(PANEL);
  if (!panel) return null;
  const onward = dir === (rtl ? "left" : "right");
  let next = onward ? panel.nextElementSibling : panel.previousElementSibling;
  while (next instanceof HTMLElement) {
    const cells = inSightOfPanel(measureFocusables(next)).sort((a, b) =>
      dir === "right" ? a.rect.cx - b.rect.cx : b.rect.cx - a.rect.cx,
    );
    const landed = focusFirstOf(
      cells.map((cell) => cell.el),
      { dir },
    );
    if (landed) return landed;
    next = onward ? next.nextElementSibling : next.previousElementSibling;
  }
  return null;
}
