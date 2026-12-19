import { ImportError } from "./types";
import type { Row } from "./zip";

const utf8 = new TextDecoder();

/** Just enough of SQLite to read whole tables out of a backup. */
export function openSqlite(bytes: Uint8Array): (table: string) => Row[] {
  const bad = () => new ImportError("damaged");
  if (bytes.length < 512 || utf8.decode(bytes.subarray(0, 15)) !== "SQLite format 3") throw bad();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const pageSize = view.getUint16(16) === 1 ? 65536 : view.getUint16(16);
  const usable = pageSize - bytes[20];
  if (pageSize < 512 || usable < 480) throw bad();
  const text = new TextDecoder(
    ["utf-8", "utf-8", "utf-16le", "utf-16be"][view.getUint32(56)] ?? "utf-8",
  );

  const varint = (data: Uint8Array, at: number): [number, number] => {
    let value = 0;
    for (let i = 0; i < 9; i++) {
      const byte = data[at + i];
      if (byte === undefined) throw bad();
      if (i === 8) return [value * 256 + byte, at + 9];
      value = value * 128 + (byte & 127);
      if (byte < 128) return [value, at + i + 1];
    }
    throw bad();
  };

  const content = (at: number, size: number): Uint8Array => {
    const most = usable - 35;
    if (size > bytes.length) throw bad();
    if (size <= most) return bytes.subarray(at, at + size);
    const least = Math.floor(((usable - 12) * 32) / 255) - 23;
    const fit = least + ((size - least) % (usable - 4));
    const local = fit <= most ? fit : least;
    const out = new Uint8Array(size);
    out.set(bytes.subarray(at, at + local));
    let next = view.getUint32(at + local);
    for (let filled = local; filled < size;) {
      const start = (next - 1) * pageSize;
      if (next === 0 || start + pageSize > bytes.length) throw bad();
      const part = bytes.subarray(start + 4, start + 4 + Math.min(usable - 4, size - filled));
      out.set(part, filled);
      filled += part.length;
      next = view.getUint32(start);
    }
    return out;
  };

  const record = (data: Uint8Array): unknown[] => {
    const inside = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const [headEnd, first] = varint(data, 0);
    const out: unknown[] = [];
    let body = headEnd;
    for (let at = first; at < headEnd;) {
      const [type, next] = varint(data, at);
      at = next;
      if (type >= 12) {
        const size = Math.floor((type - 12) / 2);
        const part = data.subarray(body, body + size);
        out.push(type % 2 ? text.decode(part) : part);
        body += size;
      } else if (type === 7) {
        out.push(inside.getFloat64(body));
        body += 8;
      } else if (type >= 1 && type <= 6) {
        const size = [1, 2, 3, 4, 6, 8][type - 1];
        let value = inside.getInt8(body);
        for (let i = 1; i < size; i++) value = value * 256 + data[body + i];
        out.push(value);
        body += size;
      } else out.push(type === 8 ? 0 : type === 9 ? 1 : null);
    }
    return out;
  };

  const walk = (root: number): { id: number; values: unknown[] }[] => {
    const out: { id: number; values: unknown[] }[] = [];
    const seen = new Set<number>();
    const waiting = [root];
    for (let page = waiting.pop(); page !== undefined; page = waiting.pop()) {
      const start = (page - 1) * pageSize;
      if (page < 1 || start + pageSize > bytes.length || seen.has(page)) throw bad();
      seen.add(page);
      const head = start + (page === 1 ? 100 : 0);
      const kind = bytes[head];
      if (kind !== 5 && kind !== 13) throw bad();
      const cells = view.getUint16(head + 3);
      const list = head + (kind === 5 ? 12 : 8);
      if (kind === 5) waiting.push(view.getUint32(head + 8));
      for (let i = 0; i < cells; i++) {
        const cell = start + view.getUint16(list + i * 2);
        if (kind === 5) {
          waiting.push(view.getUint32(cell));
          continue;
        }
        const [size, afterSize] = varint(bytes, cell);
        const [id, at] = varint(bytes, afterSize);
        out.push({ id, values: record(content(at, size)) });
      }
    }
    return out;
  };

  const guarded = <T>(run: () => T): T => {
    try {
      return run();
    } catch (error) {
      throw error instanceof ImportError ? error : bad();
    }
  };
  const tables = guarded(() =>
    walk(1).flatMap(({ values: [type, name, , root, sql] }) =>
      type === "table"
        ? [{ name: String(name).toLowerCase(), root: Number(root), sql: String(sql) }]
        : [],
    ),
  );
  return (name) =>
    guarded(() => {
      const table = tables.find((one) => one.name === name.toLowerCase());
      if (!table) return [];
      const columns = columnsOf(table.sql);
      return walk(table.root).map(({ id, values }) =>
        Object.fromEntries(
          // The row's own number stands in for a whole-number primary key, kept as nothing.
          columns.map((column, i) => [column.name, values[i] ?? (column.isId ? id : null)]),
        ),
      );
    });
}

function columnsOf(sql: string): { name: string; isId: boolean }[] {
  const inside = sql.slice(sql.indexOf("(") + 1, sql.lastIndexOf(")"));
  const parts: string[] = [];
  let depth = 0;
  let quote = "";
  let part = "";
  for (const char of inside) {
    if (quote) quote = char === quote ? "" : quote;
    else if (char === "'" || char === '"' || char === "`") quote = char;
    else if (char === "(") depth++;
    else if (char === ")") depth--;
    if (char === "," && depth === 0 && !quote) {
      parts.push(part);
      part = "";
    } else part += char;
  }
  parts.push(part);
  return parts.flatMap((one) => {
    const name = /^\s*(?:"([^"]+)"|`([^`]+)`|\[([^\]]+)\]|([^\s(]+))/.exec(one);
    const found = name?.[1] ?? name?.[2] ?? name?.[3] ?? name?.[4];
    if (!found || (name?.[4] && /^(constraint|primary|unique|check|foreign)$/i.test(name[4])))
      return [];
    return [{ name: found.toLowerCase(), isId: /\binteger\b.*\bprimary\s+key\b/is.test(one) }];
  });
}
