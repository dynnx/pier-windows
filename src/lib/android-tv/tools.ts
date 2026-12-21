// The page's side of android-tv/java/HarborTools.kt. Absent in a browser and on desktop.

import { useSyncExternalStore } from "react";

export type Volume = { path: string; removable: boolean; name: string };
export type SavedFile = { id: string; name: string };
/** The backups in this device's Downloads folder. `can` is false where Pier may not save there. */
export type SavedFiles = { can: boolean; list: SavedFile[] };

type Told =
  | { t: "volumes"; list: Volume[] }
  | { t: "pip"; can: boolean }
  | { t: "files"; can: boolean; list: SavedFile[] }
  | { t: "file-saved"; ok: boolean }
  | { t: "file-read"; text: string }
  | { t: "pip-now"; on: boolean }
  | { t: "pip-failed" };

type Port = {
  postMessage: (message: string) => void;
  onmessage: ((event: { data: string }) => void) | null;
};

const listeners = new Set<() => void>();
let volumes: Volume[] = [];
let canShrink = false;
let files: SavedFiles = { can: false, list: [] };
let saved: ((ok: boolean) => void) | null = null;
let read: ((text: string) => void) | null = null;
let native: Port | null = null;

function start(): Port | null {
  if (native || typeof window === "undefined") return native;
  native = (window as Window & { HarborTools?: Port }).HarborTools ?? null;
  if (!native) return null;
  native.onmessage = (event) => {
    let m: Told;
    try {
      m = JSON.parse(event.data) as Told;
    } catch {
      return;
    }
    if (m.t === "volumes") volumes = m.list;
    else if (m.t === "pip") canShrink = m.can;
    else if (m.t === "files") files = { can: m.can, list: m.list };
    else if (m.t === "file-saved") {
      saved?.(m.ok);
      saved = null;
      return;
    } else if (m.t === "file-read") {
      read?.(m.text);
      read = null;
      return;
    }
    for (const changed of listeners) changed();
  };
  tell({ c: "volumes" });
  tell({ c: "pip" });
  return native;
}

function tell(message: Record<string, unknown>): void {
  start()?.postMessage(JSON.stringify(message));
}

export function onToolsChange(changed: () => void): () => void {
  start();
  listeners.add(changed);
  return () => listeners.delete(changed);
}

export function storageVolumes(): Volume[] {
  start();
  return volumes;
}

/** Where videos can be saved: the device itself first, then any USB stick. */
export function useStorageVolumes(): Volume[] {
  return useSyncExternalStore(onToolsChange, storageVolumes, storageVolumes);
}

const savedFiles = () => files;

/** The backups in Downloads. Call `refreshSavedFiles` when a page that shows them opens. */
export function useSavedFiles(): SavedFiles {
  return useSyncExternalStore(onToolsChange, savedFiles, savedFiles);
}

export function refreshSavedFiles(): void {
  tell({ c: "files" });
}

export function saveToDownloads(name: string, text: string): Promise<boolean> {
  return new Promise((done) => {
    saved = done;
    tell({ c: "file-save", name, text });
  });
}

/** The text of a backup, empty when it is gone. */
export function readSavedFile(id: string): Promise<string> {
  return new Promise((done) => {
    read = done;
    tell({ c: "file-read", id });
  });
}

export function canPictureInPicture(): boolean {
  start();
  return canShrink;
}

/** Whether this TV can keep a video in a small picture over other apps. */
export function usePictureInPicture(): boolean {
  return useSyncExternalStore(onToolsChange, canPictureInPicture, () => false);
}

export function enterPictureInPicture(): void {
  tell({ c: "pip-enter" });
}

/** Whether pressing Home during a video shrinks it. */
export function shrinkOnHome(on: boolean): void {
  tell({ c: "pip-home", on });
}

/** Keeps Pier running while `text` goes on; null when there is nothing left to do. */
export function keepRunning(text: string | null): void {
  tell(text === null ? { c: "letgo" } : { c: "keep", text });
}
