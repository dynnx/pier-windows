// The names a manga title and its chapters go by between Pier on different devices.

/** The iPhone and the Apple TV write an extension's own ids as base64url. */
function encoded(id: string): string {
  let bytes = "";
  for (const byte of new TextEncoder().encode(id)) bytes += String.fromCharCode(byte);
  return btoa(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The id inside, or null for one that was written plainly, as earlier versions here did. */
function decoded(id: string): string | null {
  if (!/^[\w-]{2,}$/.test(id) || id.length % 4 === 1) return null;
  try {
    const bytes = Uint8Array.from(atob(id.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
      c.charCodeAt(0),
    );
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return !/[\p{Cc}\p{Cn}\p{Co}]/u.test(text) && encoded(text) === id ? text : null;
  } catch {
    return null;
  }
}

const plain = (id: string): string => decoded(id) ?? id;
const coded = (id: string): string => (decoded(id) === null ? encoded(id) : id);

/** The built-in comics go by plain names everywhere: "free-comics~Title~Issue 1". */
const FREE_SHARED = "free-comics~";
const FREE_LOCAL = "free-comics::";

/** "sx:comix~YWJj" on the iPhone is "sx-comix::abc" here. */
export function toLocalId(shared: string): string | null {
  if (shared.startsWith(FREE_SHARED)) {
    const title = shared.slice(FREE_SHARED.length);
    return title && !title.includes("~") ? FREE_LOCAL + title : null;
  }
  const match = /^sx:([^~]+)~([\s\S]+)$/.exec(shared);
  return match ? `sx-${match[1].toLowerCase()}::${plain(match[2])}` : null;
}

export function toSharedId(local: string): string | null {
  if (local.startsWith(FREE_LOCAL)) {
    const title = local.slice(FREE_LOCAL.length);
    return title && !title.includes("~") ? FREE_SHARED + title : null;
  }
  const match = /^sx-([^:]+)::([\s\S]+)$/.exec(local);
  return match ? `sx:${match[1]}~${coded(match[2])}` : null;
}

/** "sx:comix~YWJj~Y2gx", the title's id with the chapter's behind it, is "sx-comix::ch1" here. */
export function toLocalChapter(shared: string): string | null {
  if (shared.startsWith(FREE_SHARED)) {
    const chapter = shared.slice(FREE_SHARED.length);
    return /^[^~]+~[\s\S]/.test(chapter) ? FREE_LOCAL + chapter : null;
  }
  const match = /^sx:([^~]+)~[^~]+~([\s\S]+)$/.exec(shared);
  return match ? `sx-${match[1].toLowerCase()}::${plain(match[2])}` : null;
}

export function toSharedChapter(title: string, chapter: string): string | null {
  if (title.startsWith(FREE_LOCAL)) {
    const own = chapter.startsWith(FREE_LOCAL) ? chapter.slice(FREE_LOCAL.length) : chapter;
    return own.startsWith(`${title.slice(FREE_LOCAL.length)}~`) ? FREE_SHARED + own : null;
  }
  const shared = toSharedId(title);
  const source = title.slice(0, title.indexOf("::") + 2);
  // A chapter another source has says nothing about this title's.
  const own = chapter.startsWith(source)
    ? chapter.slice(source.length)
    : chapter.includes("::")
      ? ""
      : chapter;
  return shared && own ? `${shared}~${coded(own)}` : null;
}

/** A removal remembered under an id written plainly counts for the same title. */
export function removalName(key: string): string {
  const local = toLocalId(key.slice(2));
  return local ? `${key.slice(0, 2)}${toSharedId(local)}` : key;
}
