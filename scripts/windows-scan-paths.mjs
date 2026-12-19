// Fails when a built file still names a folder of the computer that built it.
//   node scripts/windows-scan-paths.mjs --forbid <folder> [--forbid <folder>...] <file or folder>...
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const forbid = [];
const places = [];
for (let i = 2; i < process.argv.length; i += 1) {
  if (process.argv[i] === "--forbid") forbid.push(process.argv[(i += 1)]);
  else places.push(process.argv[i]);
}
if (!forbid.length || !places.length || forbid.some((name) => !name || name.length < 4)) {
  console.error("Use --forbid <folder> and at least one file or folder to look in.");
  process.exit(2);
}

const files = (path) =>
  statSync(path).isDirectory()
    ? readdirSync(path).flatMap((name) => files(join(path, name)))
    : [path];

// Each folder with \, / and doubled \, as UTF-8 and as Windows' own UTF-16, in any letter case.
const needles = forbid.flatMap((folder) => {
  const plain =
    folder
      .replace(/[\\/]+$/, "")
      .replaceAll("/", "\\")
      .toLowerCase() + "\\";
  return [plain, plain.replaceAll("\\", "/"), plain.replaceAll("\\", "\\\\")].flatMap((text) => [
    Buffer.from(text, "utf8").toString("latin1"),
    Buffer.from(text, "utf16le").toString("latin1"),
  ]);
});

let found = 0;
for (const file of places.flatMap(files)) {
  const bytes = readFileSync(file);
  // latin1 keeps one character per byte. Only A-Z is lowered, so nothing changes length.
  const step = 64 * 1024 * 1024;
  const hit = new Set();
  for (let at = 0; at < bytes.length; at += step) {
    const text = bytes
      .toString("latin1", at, Math.min(bytes.length, at + step + 2048))
      .replace(/[A-Z]+/g, (letters) => letters.toLowerCase());
    for (const needle of needles) {
      const index = text.indexOf(needle);
      if (index >= 0) {
        hit.add(
          text
            .slice(index, index + 160)
            .replace(/[^\x20-\x7e]/g, "")
            .slice(0, 120),
        );
      }
    }
  }
  if (hit.size) {
    found += 1;
    console.error(`${file}\n  ${[...hit].join("\n  ")}`);
  }
}
if (found) {
  console.error(`${found} file(s) still name this computer's folders.`);
  process.exit(1);
}
console.log("No folder names of this computer in the built files.");
