import { useSyncExternalStore } from "react";
import { harborServer } from "@/lib/server/info";
import { svgFiltersWork } from "./html5/picture";

const PICTURE_DIALS = [
  { key: "brightness", label: "Brightness", min: -100, max: 100, step: 1 },
  { key: "contrast", label: "Contrast", min: -100, max: 100, step: 1 },
  { key: "saturation", label: "Saturation", min: -100, max: 100, step: 1 },
  { key: "gamma", label: "Gamma", min: -100, max: 100, step: 1 },
];
const SHARPEN = { key: "sharpen", label: "Sharpen", min: 0, max: 2, step: 0.05 };

/** Gamma and sharpness need a filter that Safari doesn't draw on a video. */
export function pictureDialWorks(key: string): boolean {
  return !harborServer() || svgFiltersWork() || (key !== "gamma" && key !== "sharpen");
}

export function pictureDials() {
  return harborServer() ? [...PICTURE_DIALS, SHARPEN].filter((dial) => pictureDialWorks(dial.key)) : PICTURE_DIALS;
}

let barOpen = false;
const listeners = new Set<() => void>();

export function openPictureBar(): void {
  if (barOpen) return;
  barOpen = true;
  listeners.forEach((l) => l());
}

export function closePictureBar(): void {
  if (!barOpen) return;
  barOpen = false;
  listeners.forEach((l) => l());
}

export function togglePictureBar(): void {
  barOpen = !barOpen;
  listeners.forEach((l) => l());
}

export function usePictureBarOpen(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => barOpen,
    () => false,
  );
}
