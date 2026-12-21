// Files in Pier in a browser. A web page can't keep a folder of the computer open, so the files the
// user picks are copied into the browser's own private storage (OPFS), where they stay between
// visits. Paths there start with "opfs:/", and local.ts reads them through this file instead of
// the desktop app's file access.

export const OPFS_PREFIX = "opfs:/";
export const OPFS_MANGA_ROOT = `${OPFS_PREFIX}manga`;

const READABLE = /\.(jpe?g|png|webp|gif|avif|bmp|cbz|zip)$/i;

export type BrowserDirEntry = { name: string; isDirectory: boolean; isFile: boolean };

export function isBrowserPath(path: string): boolean {
  return path.startsWith(OPFS_PREFIX);
}

export function browserFilesWork(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.storage?.getDirectory === "function";
}

function partsOf(path: string): string[] {
  return path.slice(OPFS_PREFIX.length).split("/").filter(Boolean);
}

async function dirAt(parts: string[], create = false): Promise<FileSystemDirectoryHandle> {
  let dir = await navigator.storage.getDirectory();
  for (const part of parts) dir = await dir.getDirectoryHandle(part, { create });
  return dir;
}

async function fileAt(path: string): Promise<File> {
  const parts = partsOf(path);
  const name = parts.pop();
  if (!name) throw new Error(`Not a file: ${path}`);
  const dir = await dirAt(parts);
  return (await dir.getFileHandle(name)).getFile();
}

export async function readBrowserDir(path: string): Promise<BrowserDirEntry[]> {
  const dir = await dirAt(partsOf(path));
  const out: BrowserDirEntry[] = [];
  // entries() is in every browser with OPFS; the DOM types in use don't list it yet.
  const entries = (
    dir as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }
  ).entries();
  for await (const [name, handle] of entries)
    out.push({ name, isDirectory: handle.kind === "directory", isFile: handle.kind === "file" });
  return out;
}

export async function readBrowserFile(path: string): Promise<Uint8Array> {
  return new Uint8Array(await (await fileAt(path)).arrayBuffer());
}

const urls = new Map<string, string>();

/** A URL an <img> can show, for a file in the browser's storage. */
export async function browserFileUrl(path: string): Promise<string> {
  const known = urls.get(path);
  if (known) return known;
  const url = URL.createObjectURL(await fileAt(path));
  urls.set(path, url);
  return url;
}

function chooseFolder(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.setAttribute("webkitdirectory", "");
    input.style.display = "none";
    input.addEventListener("change", () => {
      resolve([...(input.files ?? [])]);
      input.remove();
    });
    input.addEventListener("cancel", () => {
      resolve([]);
      input.remove();
    });
    document.body.append(input);
    input.click();
  });
}

/**
 * Asks for a manga folder and copies its pictures and CBZ files into the browser. A folder of
 * series keeps its series; a folder that holds chapters is one series. Returns the library root, or
 * null when nothing was picked.
 */
export async function copyMangaFolderIntoBrowser(): Promise<string | null> {
  const picked = (await chooseFolder()).filter((file) => READABLE.test(file.name));
  if (picked.length === 0) return null;
  const paths = picked.map((file) =>
    (file.webkitRelativePath || file.name).split("/").filter(Boolean),
  );
  // [top folder, series?, chapter?, file]. Files right under the top folder make it one series.
  const isSeries = paths.some((parts) => parts.length <= 2);
  const root = partsOf(OPFS_MANGA_ROOT);
  for (const [index, file] of picked.entries()) {
    const parts = paths[index];
    const inside = isSeries ? parts : parts.slice(1);
    const name = inside.pop();
    if (!name) continue;
    const dir = await dirAt([...root, ...inside], true);
    const handle = await dir.getFileHandle(name, { create: true });
    const writer = await handle.createWritable();
    await writer.write(file);
    await writer.close();
  }
  return OPFS_MANGA_ROOT;
}
