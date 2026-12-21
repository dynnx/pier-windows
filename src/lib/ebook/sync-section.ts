// The "ebook" profile-sync section: which free-book sources this household has added,
// plus each book's Continue Reading position. Sources are install-global (one list for
// the whole device) but travel per profile like every other layout section; local-folder
// entries stay out because a folder path means nothing on another machine.
import { markSectionDirty } from "@/lib/profile-sync/scheduler";
import { registerSection } from "@/lib/profile-sync/sections";
import type { SectionAdapter } from "@/lib/profile-sync/types";
import {
  applyEBookResume,
  listEBookResumes,
  loadEBookResume,
  type EBookResumeEntry,
} from "./reader-state";
import {
  applyEBookSources,
  listEBookSources,
  sanitizeEBookSources,
  subscribeEBookSources,
  type EBookSource,
} from "./sources";

type EbookSyncValue = { v: 1; sources: EBookSource[]; resumes: EBookResumeEntry[] };

function parse(value: unknown): EbookSyncValue | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Partial<EbookSyncValue>;
  if (!Array.isArray(raw.sources) || !Array.isArray(raw.resumes)) return null;
  const resumes = raw.resumes.filter(
    (entry): entry is EBookResumeEntry =>
      !!entry &&
      typeof entry === "object" &&
      typeof entry.bookId === "string" &&
      !!entry.resume &&
      typeof entry.resume === "object" &&
      typeof (entry.resume as EBookResumeEntry["resume"]).chapterId === "string" &&
      typeof (entry.resume as EBookResumeEntry["resume"]).updatedAt === "number",
  );
  return { v: 1, sources: sanitizeEBookSources(raw.sources), resumes };
}

function read(profileId: string): unknown {
  const sources = listEBookSources().filter((source) => source.kind !== "local");
  const resumes = listEBookResumes(profileId);
  if (sources.length === 0 && resumes.length === 0) return null;
  return { v: 1, sources, resumes } satisfies EbookSyncValue;
}

function write(profileId: string, value: unknown): boolean {
  const parsed = parse(value);
  if (!parsed) return false;
  // Remote sources replace the remote half of the list; local folders are kept as-is.
  const locals = listEBookSources().filter((source) => source.kind === "local");
  applyEBookSources([...locals, ...parsed.sources]);
  for (const entry of parsed.resumes) {
    const current = loadEBookResume(profileId, entry.bookId);
    if (!current || entry.resume.updatedAt > current.updatedAt)
      applyEBookResume(profileId, entry);
  }
  return true;
}

/** Two devices adding different sources never collide; positions resolve by timestamp. */
function merge(local: unknown, incoming: unknown): EbookSyncValue {
  const mine = parse(local);
  const theirs = parse(incoming);
  if (!mine) return theirs ?? { v: 1, sources: [], resumes: [] };
  if (!theirs) return mine;
  const byId = new Map<string, EBookSource>();
  for (const source of [...theirs.sources, ...mine.sources]) byId.set(source.id, source);
  const books = new Map<string, EBookResumeEntry>();
  for (const entry of [...theirs.resumes, ...mine.resumes]) {
    const current = books.get(entry.bookId);
    if (!current || entry.resume.updatedAt > current.resume.updatedAt)
      books.set(entry.bookId, entry);
  }
  return { v: 1, sources: [...byId.values()], resumes: [...books.values()] };
}

export function registerEBookSyncSection(): void {
  const adapter: SectionAdapter = { read, write, merge };
  registerSection("ebook", adapter);
  // Dirty hooks. Both fire during sync's own apply path too; the engine's sent-hash
  // suppresses the re-push because the value it reads back matches what just landed.
  subscribeEBookSources(() => markSectionDirty("ebook"));
  // Registered when sync-runner is imported, which code without a window (tests) can reach too.
  if (typeof window !== "undefined") {
    window.addEventListener("harbor:ebook-resume", () => markSectionDirty("ebook"));
  }
}