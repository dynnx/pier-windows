import {
  activeProfileId,
  primaryProfileId,
  profilesForSessionAdoption,
} from "@/lib/active-profile-id";

/**
 * Whose words the main Subling store holds. Until the Pier account is joined with Subling all
 * profiles of this device share it. From then on it belongs to one profile, and every other one has
 * a store of its own, so nobody else's words go to that person's GitHub.
 */
const KEY = "harbor.subling.link.v1";

type Link = {
  profile: string;
  /** The two accounts someone chose to keep apart, so they are not asked again. */
  apart?: string;
};

function read(): Link | null {
  try {
    const held = JSON.parse(localStorage.getItem(KEY) ?? "null") as Link | null;
    return held && typeof held.profile === "string" && held.profile ? held : null;
  } catch {
    return null;
  }
}

const write = (link: Link) => localStorage.setItem(KEY, JSON.stringify(link));

export const sublingOwned = (): boolean => read() !== null;

/** The profile with the main store: who joined it, or the main profile. */
export function sublingOwner(): string {
  const held = read()?.profile;
  return held && profilesForSessionAdoption().includes(held) ? held : primaryProfileId();
}

/** May the profile in use join its Subling with the Pier account? */
export const ownsSubling = (): boolean => [sublingOwner(), "default"].includes(activeProfileId());

/** The store of the profile in use. Null for the main one. */
export function sublingSlot(): string | null {
  const active = activeProfileId();
  if (!sublingOwned() || active === "default" || active === sublingOwner()) return null;
  return active;
}

export const otherProfiles = (): string[] =>
  profilesForSessionAdoption().filter((id) => id !== sublingOwner() && id !== "default");

export const ownSubling = (): void => write({ ...read(), profile: sublingOwner() });

const pair = (a: string, b: string) =>
  [a, b]
    .map((x) => x.toLowerCase())
    .sort()
    .join("|");
export const keptApart = (a: string, b: string): boolean => read()?.apart === pair(a, b);
export const keepApart = (a: string, b: string): void =>
  write({ ...(read() ?? { profile: sublingOwner() }), apart: pair(a, b) });
