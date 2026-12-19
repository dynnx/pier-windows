import { ImportError } from "./types";

const utf8 = new TextDecoder();

/** The fields of one protobuf message, read without knowing what it describes. */
export class Message {
  private readonly fields = new Map<number, (number | Uint8Array)[]>();

  constructor(bytes: Uint8Array) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let at = 0;
    const varint = (): number => {
      const [value, next] = readVarint(bytes, at);
      at = next;
      return value;
    };
    while (at < bytes.length) {
      const tag = varint();
      const field = Math.floor(tag / 8);
      const wire = tag % 8;
      if (field === 0) throw new ImportError("damaged");
      let value: number | Uint8Array;
      if (wire === 0) value = varint();
      else if (wire === 1 || wire === 5) {
        const size = wire === 1 ? 8 : 4;
        if (at + size > bytes.length) throw new ImportError("damaged");
        value = wire === 1 ? view.getFloat64(at, true) : view.getFloat32(at, true);
        at += size;
      } else if (wire === 2) {
        const size = varint();
        if (size < 0 || at + size > bytes.length) throw new ImportError("damaged");
        value = bytes.subarray(at, at + size);
        at += size;
      } else throw new ImportError("damaged");
      const held = this.fields.get(field);
      if (held) held.push(value);
      else this.fields.set(field, [value]);
    }
  }

  /** The last value counts, as protobuf has it. */
  number(field: number): number | undefined {
    const value = this.fields.get(field)?.at(-1);
    return typeof value === "number" ? value : undefined;
  }

  text(field: number): string {
    const value = this.fields.get(field)?.at(-1);
    return value instanceof Uint8Array ? utf8.decode(value) : "";
  }

  texts(field: number): string[] {
    return this.blocks(field).map((value) => utf8.decode(value));
  }

  messages(field: number): Message[] {
    return this.blocks(field).map((value) => new Message(value));
  }

  /** Whole numbers, whether written one by one or packed together. */
  numbers(field: number): number[] {
    return (this.fields.get(field) ?? []).flatMap((value) => {
      if (typeof value === "number") return [value];
      const out: number[] = [];
      for (let at = 0; at < value.length;) {
        const [n, next] = readVarint(value, at);
        out.push(n);
        at = next;
      }
      return out;
    });
  }

  private blocks(field: number): Uint8Array[] {
    return (this.fields.get(field) ?? []).filter((value) => value instanceof Uint8Array);
  }
}

function readVarint(bytes: Uint8Array, start: number): [value: number, next: number] {
  let value = 0;
  let scale = 1;
  for (let at = start; at < start + 10; at++) {
    if (at >= bytes.length) break;
    const byte = bytes[at];
    value += (byte & 127) * scale;
    if (byte < 128) return [value, at + 1];
    scale *= 128;
  }
  throw new ImportError("damaged");
}
