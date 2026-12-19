import { isAidoku, readAidoku } from "./aidoku";
import { isBplist, readBplist } from "./bplist";
import { KOTATSU_FILES, readKotatsu } from "./kotatsu";
import { isMangayomi, readMangayomi } from "./mangayomi";
import { readMihon } from "./mihon";
import { isPaperbackFile, readPaperback } from "./paperback";
import { readTachimanga } from "./tachimanga";
import { ImportError, MAX_UNPACKED, type ImportedLibrary } from "./types";
import { gunzip, isGzip, isZip, json, unzip } from "./zip";

/** Reads a backup by what is in it, since people rename files. */
export function readLibrary(bytes: Uint8Array): ImportedLibrary {
  if (bytes.length > MAX_UNPACKED) throw new ImportError("too-big");
  if (isGzip(bytes)) return readMihon(gunzip(bytes));
  if (isZip(bytes)) return readZip(bytes);
  if (isBplist(bytes)) return readObject(readBplist(bytes));
  if (bytes[0] === 0x7b || bytes[0] === 0xef) return readObject(json(bytes));
  // Mihon's first field, a list of titles.
  if (bytes[0] === 0x0a) return readMihon(bytes);
  throw new ImportError("unknown");
}

function readZip(bytes: Uint8Array): ImportedLibrary {
  const files = unzip(
    bytes,
    (name) =>
      name === "contents.zip" ||
      KOTATSU_FILES.includes(name) ||
      isPaperbackFile(name) ||
      name.endsWith(".db"),
  );
  const inner = files.get("contents.zip");
  if (inner) return readTachimanga(inner);
  if (files.has("favourites") || files.has("history")) return readKotatsu(files);
  if ([...files.keys()].some(isPaperbackFile)) return readPaperback(files);
  const database = [...files].find(([name]) => name.endsWith(".db"))?.[1];
  if (!database) throw new ImportError("unknown");
  // Mangayomi can lock its backups with a password, and then this isn't JSON.
  if (database[0] !== 0x7b) throw new ImportError("locked");
  return readObject(json(database));
}

function readObject(value: unknown): ImportedLibrary {
  if (isAidoku(value)) return readAidoku(value);
  if (isMangayomi(value)) return readMangayomi(value);
  throw new ImportError("unknown");
}
