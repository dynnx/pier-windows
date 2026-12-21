import { useEffect, useId } from "react";

/** Text stays readable over the blend: the quietest grey keeps 4.5:1 on anything this dark. */
export const MAX_LUMINANCE = 0.025;

const linear = (value: number) => {
  const s = value / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const encoded = (value: number) =>
  Math.round(255 * (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055));

export function luminance([r, g, b]: readonly number[]): number {
  return linear(r) * 0.2126 + linear(g) * 0.7152 + linear(b) * 0.0722;
}

/** The same hue, dark enough to sit behind a page. Already dark colors are lifted a little. */
export function backgroundTone(color: string, target = MAX_LUMINANCE): string | null {
  const rgb = color
    .match(/[\d.]+/g)
    ?.slice(0, 3)
    .map(Number);
  if (!rgb || rgb.length < 3) return null;
  const light = luminance(rgb);
  if (light <= 0) return null;
  const scale = Math.min(target / light, 3);
  // Rounded down, so the limit is never passed.
  // A third of the way to grey, which keeps the brightness: a page of pure red is too loud.
  const toned = rgb.map((value) =>
    Math.max(0, encoded((linear(value) * 0.68 + light * 0.32) * scale * 0.97)),
  );
  return `rgb(${toned.join(" ")})`;
}

/** The image a card shows, when the pointer or the keyboard is on one. */
export function cardArt(target: EventTarget | null): string | undefined {
  if (!(target instanceof Element)) return;
  const card = target.closest("[data-media-card],button,a,[role='button']");
  if (!card) return;
  for (const image of card.querySelectorAll("img")) {
    if (image.clientHeight >= 90 && image.clientWidth >= 60) return image.currentSrc || undefined;
  }
}

const pages = new Map<string, string>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/** The artwork of the page in front: the one that came forward last. */
export const pageArt = (): string | undefined => [...pages.values()].at(-1);

export function subscribePageArt(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Lend a page's main artwork to the background while the page is in front. */
export function useLivingArt(src: string | undefined, shown: boolean): void {
  const id = useId();
  useEffect(() => {
    if (!src || !shown) return;
    pages.set(id, src);
    emit();
    return () => {
      pages.delete(id);
      emit();
    };
  }, [id, src, shown]);
}
