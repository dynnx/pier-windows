import { installSeanime, lookUpSeanime } from "@/lib/manga/seanime/install";
import { loadSites, sitesSync } from "@/lib/video-sites/store";
import { installExtension, knownExtension, loadedExtensions } from "./extension-store";
import type { SharedExtension } from "./extension-lines";
import { cleanText } from "./types";

// What an iPhone sends when its owner asks for the extensions to be here too.

export type SentExtension = { url: string; format: string; id: string; name: string };

export type SentExtensions = { urls: string[]; addons: SentExtension[] };

/** An iPhone sends twelve of each kind at a time. */
const AT_ONCE = 12;

/** Grayjay's video sites, which every device asks its own viewer about before adding one. */
const SITES = "grayjay";

export function readSentExtensions(body: Record<string, unknown>): SentExtensions {
  const list = (raw: unknown) => (Array.isArray(raw) ? raw.slice(0, AT_ONCE) : []);
  return {
    urls: list(body.urls).flatMap((url) => cleanText(url, 1000) ?? []),
    addons: list(body.addons).flatMap((raw) => {
      if (!raw || typeof raw !== "object") return [];
      const { url, format, id, name } = raw as Record<string, unknown>;
      const kind = cleanText(format, 40);
      if (typeof url !== "string" || !url || url.length > 4000) return [];
      if (typeof id !== "string" || !id || id.length > 400 || !kind) return [];
      return [{ url, format: kind, id, name: cleanText(name, 120) ?? id }];
    }),
  };
}

/**
 * How the iPhone and the Apple TV name an extension that isn't one of Seanime's for manga: the
 * `key` of ForeignFormats.swift. FNV-1a keeps apart two ids that read the same once cleaned.
 */
export function phoneExtensionId({ format, id }: { format: string; id: string }): string {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(`${format}\n${id}`))
    hash = ((hash ^ BigInt(byte)) * 0x100000001b3n) & 0xffffffffffffffffn;
  const word = id
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 24);
  return `fx-${format}-${word}-${hash.toString(36)}`;
}

/** Everything that is installed here, under the names the phone lists it by. */
export function namesForPhone(
  extensions: Pick<SharedExtension, "format" | "id">[],
  sites: string[] = [],
): string[] {
  return [
    ...extensions.map((e) =>
      e.format === "seanime-manga" ? e.id.toLowerCase() : phoneExtensionId(e),
    ),
    ...sites,
  ];
}

export const installedForPhone = (): string[] =>
  namesForPhone(
    loadedExtensions(),
    sitesSync().map((site) => site.id),
  );

export type InstallAnswer = {
  added: string[];
  /** Those this device has to be asked about first. The phone takes a missing list for an old app. */
  waiting: string[];
  failed: Array<{ url: string; id?: string; message: string }>;
  extensions: string[];
};

type Installers = {
  seanime: (url: string) => Promise<string>;
  other: (extension: SharedExtension) => Promise<void>;
  knows: (format: string) => boolean;
  installed: () => string[];
};

const own: Installers = {
  seanime: async (url) => {
    const found = await lookUpSeanime(url);
    if (found.length !== 1) throw new Error("That link is a list, not one extension.");
    return (await installSeanime(found[0])).name;
  },
  other: installExtension,
  knows: knownExtension,
  installed: installedForPhone,
};

export async function installFromPhone(
  { urls, addons }: SentExtensions,
  place: string,
  installers: Installers = own,
): Promise<InstallAnswer> {
  const added: string[] = [];
  const failed: InstallAnswer["failed"] = [];
  const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
  for (const url of urls) {
    try {
      if (!url.startsWith("https://")) throw new Error("That isn't a web address.");
      added.push(await installers.seanime(url));
    } catch (error) {
      failed.push({ url, message: message(error) });
    }
  }
  for (const { url, format, id, name } of addons) {
    try {
      if (format === SITES) throw new Error(`Add the video site ${name} on the ${place} itself.`);
      if (!installers.knows(format))
        throw new Error(`The ${place} can't run ${name}, which is made for ${format}.`);
      if (!url.startsWith("https://")) throw new Error("That isn't a web address.");
      await installers.other({ format, id, url });
      added.push(name);
    } catch (error) {
      failed.push({ url, id, message: message(error) });
    }
  }
  return { added, waiting: [], failed, extensions: installers.installed() };
}

/** Read from disk once, so the first answer to the phone names them all. */
export const loadForPhone = (): Promise<unknown> => loadSites().catch(() => []);
