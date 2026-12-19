import { ImportError } from "./types";

const DEPTH = 64;
/** Apple counts seconds from 2001. */
export const APPLE_EPOCH_S = 978_307_200;

export const isBplist = (bytes: Uint8Array): boolean =>
  new TextDecoder("latin1").decode(bytes.subarray(0, 8)) === "bplist00";

/** Apple's binary property list. Dates come out in seconds since 1970, like in JSON. */
export function readBplist(bytes: Uint8Array): unknown {
  const bad = () => new ImportError("damaged");
  if (!isBplist(bytes) || bytes.length < 40) throw bad();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const uint = (at: number, size: number): number => {
    if (at < 0 || at + size > bytes.length) throw bad();
    let n = 0;
    for (let i = 0; i < size; i++) n = n * 256 + bytes[at + i];
    return n;
  };
  const trailer = bytes.length - 32;
  const offsetSize = bytes[trailer + 6];
  const refSize = bytes[trailer + 7];
  const count = uint(trailer + 8, 8);
  const top = uint(trailer + 16, 8);
  const table = uint(trailer + 24, 8);
  if (!offsetSize || !refSize || count > bytes.length) throw bad();

  const done = new Map<number, unknown>();
  const read = (ref: number, depth: number): unknown => {
    if (ref >= count || depth > DEPTH) throw bad();
    if (done.has(ref)) return done.get(ref);
    const value = readAt(uint(table + ref * offsetSize, offsetSize), depth);
    done.set(ref, value);
    return value;
  };
  const readAt = (at: number, depth: number): unknown => {
    const marker = uint(at, 1);
    const kind = marker >> 4;
    let size = marker & 15;
    let start = at + 1;
    if (kind === 0) return size === 9 ? true : size === 8 ? false : null;
    if (kind === 1) {
      // Eight bytes and more are signed.
      if (size === 3) return Number(view.getBigInt64(start));
      return uint(size === 4 ? start + 8 : start, size === 4 ? 8 : 2 ** size);
    }
    if (kind === 2) return size === 2 ? view.getFloat32(start) : view.getFloat64(start);
    if (kind === 3) return view.getFloat64(start) + APPLE_EPOCH_S;
    if (size === 15) {
      const bytesOfSize = 2 ** (uint(start, 1) & 15);
      size = uint(start + 1, bytesOfSize);
      start += 1 + bytesOfSize;
    }
    const width = kind === 6 ? 2 : kind === 10 ? refSize : kind === 13 ? refSize * 2 : 1;
    if (start + size * width > bytes.length) throw bad();
    const ref = (index: number) => uint(start + index * refSize, refSize);
    switch (kind) {
      case 4:
        return null;
      case 5:
        return new TextDecoder("latin1").decode(bytes.subarray(start, start + size));
      case 6:
        return new TextDecoder("utf-16be").decode(bytes.subarray(start, start + size * 2));
      case 10:
        return Array.from({ length: size }, (_, i) => read(ref(i), depth + 1));
      case 13: {
        const out: Record<string, unknown> = Object.create(null);
        for (let i = 0; i < size; i++)
          out[String(read(ref(i), depth + 1))] = read(ref(size + i), depth + 1);
        return out;
      }
      default:
        throw bad();
    }
  };
  try {
    return read(top, 0);
  } catch (error) {
    throw error instanceof ImportError ? error : bad();
  }
}
