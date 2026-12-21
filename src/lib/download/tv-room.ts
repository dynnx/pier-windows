import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Volume } from "@/lib/android-tv/tools";
import { isAndroidTv } from "@/lib/platform";

/** What Rust's tv_disk.rs says about a place. `usable` leaves the reserve out. */
export type Room = {
  free: number;
  total: number;
  usable: number;
  removable: boolean;
  largest: number | null;
};

/** Null when the place is gone, such as a USB stick that was pulled out. */
export async function roomAt(path: string): Promise<Room | null> {
  if (!isTauri() || !isAndroidTv()) return null;
  return invoke<Room | null>("storage_room", { path }).catch(() => null);
}

/** Whether a little more may be saved inside the TV. Anywhere but on a TV the answer is yes. */
export async function roomInside(): Promise<boolean> {
  if (!isTauri() || !isAndroidTv()) return true;
  const { appDataDir } = await import("@tauri-apps/api/path");
  const room = await roomAt(await appDataDir());
  return !room || room.usable > 0;
}

export type Place = {
  /** The storage in use; null when the chosen one is not there. */
  volume: Volume | null;
  missing: boolean;
};

/** The storage a saved folder stands for. No folder is the device itself. */
export function placeOf(dir: string, volumes: readonly Volume[]): Place {
  const inside = volumes.find((one) => !one.removable) ?? null;
  if (!dir) return { volume: inside, missing: false };
  const held = volumes.find((one) => dir === one.path || dir.startsWith(`${one.path}/`)) ?? null;
  return { volume: held, missing: held === null && volumes.length > 0 };
}

/** The folder a storage stands for, the other way round. */
export function folderOn(volume: Volume): string {
  return volume.removable ? `${volume.path}/Downloads` : "";
}

/** Where recordings go when videos go to a USB stick; null for the device itself. */
export function recordingsOn(place: Place): string | null {
  return place.volume?.removable ? `${place.volume.path}/Recordings` : null;
}
