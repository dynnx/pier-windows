/** The pages of the sheet an element runs over, with how much of it stands on each. */
export function partsOf(
  el: HTMLElement,
  child: Element | Range,
): { page: number; height: number }[] {
  const step = el.clientWidth + (parseFloat(getComputedStyle(el).columnGap) || 0);
  const left = el.getBoundingClientRect().left - el.scrollLeft;
  return Array.from(child.getClientRects(), (box) => ({
    page: Math.max(0, Math.round((box.left - left) / step)),
    height: box.height,
  }));
}

/** The same for the words inside a line too, which start anywhere on their page. */
export function pagesOf(el: HTMLElement, child: Element | Range): number[] {
  const step = el.clientWidth + (parseFloat(getComputedStyle(el).columnGap) || 0);
  const left = el.getBoundingClientRect().left - el.scrollLeft;
  return Array.from(child.getClientRects(), (box) =>
    Math.max(0, Math.floor((box.left - left + 1) / step)),
  );
}

/** How many letters of `child` stand before this page. */
export function firstOnPage(el: HTMLElement, child: Element, page: number): number {
  const walker = document.createTreeWalker(child, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  const total = texts.reduce((sum, one) => sum + one.length, 0);
  const pageAt = (offset: number): number => {
    let left = offset;
    for (const one of texts) {
      if (left >= one.length) {
        left -= one.length;
        continue;
      }
      const range = document.createRange();
      range.setStart(one, left);
      range.setEnd(one, left + 1);
      return pagesOf(el, range)[0] ?? -1;
    }
    return Number.MAX_SAFE_INTEGER;
  };
  let low = 0;
  let high = total;
  while (low < high) {
    const middle = (low + high) >>> 1;
    // The space a line breaks at has no box of its own. It goes with the letter before.
    let at = pageAt(middle);
    for (let back = middle; at < 0 && back > 0; ) at = pageAt((back -= 1));
    if (at < page) low = middle + 1;
    else high = middle;
  }
  return low;
}
