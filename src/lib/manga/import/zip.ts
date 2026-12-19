import { gunzipSync, strFromU8, unzipSync } from "fflate";
import { ImportError, MAX_UNPACKED } from "./types";

export const isZip = (bytes: Uint8Array): boolean =>
  bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4;

export const isGzip = (bytes: Uint8Array): boolean => bytes[0] === 0x1f && bytes[1] === 0x8b;

/** The files of a zip that are asked for, by their name without folders. */
export function unzip(
  bytes: Uint8Array,
  wanted: (name: string) => boolean,
): Map<string, Uint8Array> {
  let total = 0;
  const bare = (name: string) => name.slice(name.lastIndexOf("/") + 1);
  try {
    const files = unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        if (!bare(name) || name.startsWith("__MACOSX/") || !wanted(bare(name))) return false;
        total += originalSize;
        if (total > MAX_UNPACKED) throw new ImportError("too-big");
        return true;
      },
    });
    return new Map(Object.entries(files).map(([name, data]) => [bare(name), data]));
  } catch (error) {
    throw error instanceof ImportError ? error : new ImportError("damaged");
  }
}

export function gunzip(bytes: Uint8Array): Uint8Array {
  // The last four bytes say how long the content is.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 18) throw new ImportError("damaged");
  if (view.getUint32(bytes.length - 4, true) > MAX_UNPACKED) throw new ImportError("too-big");
  try {
    return gunzipSync(bytes);
  } catch {
    throw new ImportError("damaged");
  }
}

export function json(bytes: Uint8Array | undefined): unknown {
  if (!bytes) return undefined;
  try {
    return JSON.parse(strFromU8(bytes).replace(/^\uFEFF/, ""));
  } catch {
    throw new ImportError("damaged");
  }
}

export type Row = Record<string, unknown>;

export function row(value: unknown): Row {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Row) : {};
}

export function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.map(row) : [];
}

export function grouped(list: Row[], key: (one: Row) => string): Map<string, Row[]> {
  const out = new Map<string, Row[]>();
  for (const one of list) {
    const name = key(one);
    const held = out.get(name);
    if (held) held.push(one);
    else out.set(name, [one]);
  }
  return out;
}

/** A name for a map, whether the file wrote the id as text or as a number. */
export const idOf = (value: unknown): string =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";
