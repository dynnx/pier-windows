import type {
  MangaChapter,
  MangaProvider,
  MangaSummary,
  MangaTag,
  SearchAllOpts,
} from "@/lib/manga/types";
import { aggregateSubProviders, providerById } from "@/lib/manga/sources";
import type { SourceAnswer } from "@/lib/manga/catalogue-title";
import { failureOf, untilSlow } from "@/lib/manga/source-failure";

const SEP = "::";
const SOURCE_TIMEOUT = 10000;
// The other sources are asked by name; the title's own source gets this long to say it.
const OWN_NAME_MS = 4_000;

const EMPTY_PROVIDER: MangaProvider = {
  id: "",
  name: "",
  popular: async () => [],
  search: async () => [],
  detail: async () => null,
  chapters: async () => [],
  pageUrls: async () => [],
};

function withTimeout<T>(p: Promise<T>, fallback: T, timeout = SOURCE_TIMEOUT): Promise<T> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(fallback), timeout);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      () => {
        clearTimeout(t);
        resolve(fallback);
      },
    );
  });
}

function prefixId(sourceId: string, id: string): string {
  return `${sourceId}${SEP}${id}`;
}

function parseId(id: string): { source: string; orig: string } {
  const i = id.indexOf(SEP);
  if (i === -1) return { source: aggregateSubProviders()[0]?.id ?? "", orig: id };
  return { source: id.slice(0, i), orig: id.slice(i + SEP.length) };
}

function subById(sourceId: string): MangaProvider {
  return providerById(sourceId) ?? EMPTY_PROVIDER;
}

export function routeById(id: string): { provider: MangaProvider; orig: string } | null {
  const i = id.indexOf(SEP);
  if (i === -1) return null;
  const source = id.slice(0, i);
  const orig = id.slice(i + SEP.length);
  const provider = providerById(source);
  return provider ? { provider, orig } : null;
}

async function mergeLists(
  fn: (p: MangaProvider) => Promise<MangaSummary[]>,
  timeout = SOURCE_TIMEOUT,
  groupBySource = false,
): Promise<MangaSummary[]> {
  const lists = await Promise.all(
    aggregateSubProviders().map((p) =>
      withTimeout(
        fn(p).then((l) => l.map((m) => ({ ...m, id: prefixId(p.id, m.id) }))),
        [] as MangaSummary[],
        Math.max(timeout, p.requestTimeoutMs ?? 0),
      ).catch(() => [] as MangaSummary[]),
    ),
  );
  if (groupBySource) return lists.flat();
  const out: MangaSummary[] = [];
  const max = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < max; i++) {
    for (const list of lists) {
      if (list[i]) out.push(list[i]);
    }
  }
  return out;
}

export async function streamAll(
  fn: (p: MangaProvider) => Promise<MangaSummary[]>,
  onChunk: (items: MangaSummary[]) => void,
): Promise<MangaSummary[]> {
  const lists = await Promise.all(
    aggregateSubProviders().map((p) =>
      withTimeout(
        fn(p).then((l) => l.map((m) => ({ ...m, id: prefixId(p.id, m.id) }))),
        [] as MangaSummary[],
        Math.max(SOURCE_TIMEOUT, p.requestTimeoutMs ?? 0),
      )
        .catch(() => [] as MangaSummary[])
        .then((list) => {
          if (list.length) onChunk(list);
          return list;
        }),
    ),
  );
  return lists.flat();
}

export async function streamAggregateChapters(
  id: string,
  onChunk: (chs: MangaChapter[]) => void,
  ownHintId?: string,
  opts?: {
    refresh?: boolean;
    onSource?: (sourceId: string, answer: SourceAnswer) => void;
    /** The title's name as it is known here, for when its own source can't say. */
    title?: string;
    /** Asks this one source again and leaves the others alone. */
    only?: string;
  },
): Promise<void> {
  const tell = (source: string, chapters: MangaChapter[]) =>
    opts?.onSource?.(source, chapters.length ? "found" : "missing");
  const subs = aggregateSubProviders();
  const sepIdx = id.indexOf(SEP);
  const hintReal = !!ownHintId && subs.some((p) => p.id === ownHintId);
  const source =
    sepIdx !== -1 ? id.slice(0, sepIdx) : hintReal ? (ownHintId as string) : (subs[0]?.id ?? "");
  const orig = sepIdx !== -1 ? id.slice(sepIdx + SEP.length) : id;
  const ownP = subById(source);
  const only = opts?.only;
  const askOwn = async () => {
    try {
      const chapters = labelChapters(await ownP.chapters(orig, opts), ownP);
      if (chapters.length) onChunk(chapters);
      tell(ownP.id, chapters);
    } catch (error) {
      opts?.onSource?.(ownP.id, failureOf(error));
    }
  };
  const own =
    !only || only === ownP.id
      ? untilSlow(askOwn(), () => opts?.onSource?.(ownP.id, "slow"))
      : undefined;
  if (only === ownP.id) return own;
  const named = ownP.detail(orig).then(
    (detail) => detail?.title || opts?.title,
    () => opts?.title,
  );
  // A source that is down must not keep the others from being asked.
  const title = opts?.title
    ? await Promise.race([
        named,
        new Promise<string>((resolve) => setTimeout(() => resolve(opts.title!), OWN_NAME_MS)),
      ])
    : await named;
  // Alternate chapters are background discovery, not a request to verify other sources.
  const others = title
    ? aggregateSubProviders(!only).filter((p) => p.id !== ownP.id && (!only || p.id === only))
    : [];
  await Promise.all([
    own,
    ...others.map((p) => {
      const ask = async () => {
        try {
          const hit = pickSameTitle(await p.search(title as string, 0), title as string);
          const labeled = hit ? labelChapters(await p.chapters(hit.id, opts), p) : [];
          if (labeled.length) onChunk(labeled);
          tell(p.id, labeled);
        } catch (error) {
          opts?.onSource?.(p.id, failureOf(error));
        }
      };
      return untilSlow(ask(), () => opts?.onSource?.(p.id, "slow"), SOURCE_TIMEOUT);
    }),
  ]);
}

function labelChapters(chs: MangaChapter[], p: MangaProvider): MangaChapter[] {
  return chs.map((c) => ({
    ...c,
    id: prefixId(p.id, c.id),
    // The scanlator group stands alone: the server name was previously
    // prepended here ("My Server · Webtoon"), which is noise on the details
    // page. Server identity is retained in the prefixed chapter id.
    group: c.group,
  }));
}

function normTitle(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

function pickSameTitle(hits: MangaSummary[], title: string): MangaSummary | null {
  const key = normTitle(title);
  if (!key) return null;
  return (
    hits.find(
      (h) => normTitle(h.title) === key || (h.altTitle != null && normTitle(h.altTitle) === key),
    ) ?? null
  );
}

async function mergeSearchLists(query: string, opts?: SearchAllOpts): Promise<MangaSummary[]> {
  const providers = aggregateSubProviders();
  if (!providers.length) return [];

  const lists = new Map<number, MangaSummary[]>();
  let releaseExact: () => void = () => {};
  const exact = new Promise<void>((resolve) => {
    releaseExact = resolve;
  });
  let best = providers.length;
  let prefix = 0;

  const requests = providers.map((provider, index) =>
    withTimeout(
      (provider.searchAll?.(query, opts) ?? provider.search(query, 0)).then((items) =>
        items.map((item) => ({ ...item, id: prefixId(provider.id, item.id) })),
      ),
      [] as MangaSummary[],
      Math.max(30_000, provider.requestTimeoutMs ?? 0),
    ).then((items) => {
      lists.set(index, items);
      if (!opts?.exhaustive && pickSameTitle(items, query)) best = Math.min(best, index);
      while (lists.has(prefix)) prefix++;
      if (best < prefix) releaseExact();
    }),
  );

  const all = Promise.all(requests).then(() => undefined);
  await Promise.race([all, exact]);
  return [...lists.entries()].sort(([a], [b]) => a - b).flatMap(([, items]) => items);
}

async function mergeTags(): Promise<MangaTag[]> {
  const lists = await Promise.all(
    aggregateSubProviders().map((p) =>
      withTimeout(
        p.tags?.() ?? Promise.resolve([]),
        [] as MangaTag[],
        Math.max(SOURCE_TIMEOUT, p.requestTimeoutMs ?? 0),
      ).then((tags) =>
        tags.map((tag) =>
          tag.group === "Categories" && tag.id.startsWith("category:")
            ? { ...tag, id: prefixId(p.id, tag.id) }
            : tag,
        ),
      ),
    ),
  );
  const seen = new Set<string>();
  return lists.flat().filter((tg) => (seen.has(tg.id) ? false : (seen.add(tg.id), true)));
}

/** Server categories belong to one provider, even in the combined browse view. */
export function withProviderTag<T>(
  provider: MangaProvider,
  tagId: string | undefined,
  run: (tagId: string | undefined) => Promise<T[]>,
): Promise<T[]> {
  const split = tagId?.indexOf(SEP) ?? -1;
  if (split < 0 || provider.id === "all") return run(tagId);
  if (tagId!.slice(0, split) !== provider.id) return Promise.resolve([]);
  return run(tagId!.slice(split + SEP.length));
}

export const aggregateProvider: MangaProvider = {
  id: "all",
  name: "All Sources",
  get requestTimeoutMs() {
    return Math.max(0, ...aggregateSubProviders().map((p) => p.requestTimeoutMs ?? 0));
  },
  popular: (offset, tagId) =>
    mergeLists((p) => withProviderTag(p, tagId, (tag) => p.popular(offset, tag))),
  search: (query, offset, tagId) =>
    mergeLists(
      (p) => withProviderTag(p, tagId, (tag) => p.search(query, offset, tag)),
      SOURCE_TIMEOUT,
      true,
    ),
  searchAll: mergeSearchLists,
  detail: async (id) => {
    const { source, orig } = parseId(id);
    const d = await subById(source)
      .detail(orig)
      .catch(() => null);
    return d ? { ...d, id } : null;
  },
  chapters: async (id) => {
    const { source, orig } = parseId(id);
    const ownP = subById(source);
    const detail = await ownP.detail(orig).catch(() => null);
    const ownChs = labelChapters(await ownP.chapters(orig).catch(() => []), ownP);
    const title = detail?.title;
    if (!title) return ownChs;
    const others = aggregateSubProviders(true).filter((p) => p.id !== source);
    const extra = await Promise.all(
      others.map((p) =>
        withTimeout(
          (async () => {
            const hit = pickSameTitle(await p.search(title, 0).catch(() => []), title);
            if (!hit) return [] as MangaChapter[];
            const chs = await p.chapters(hit.id).catch(() => []);
            return labelChapters(chs, p);
          })(),
          [] as MangaChapter[],
        ),
      ),
    );
    return [...ownChs, ...extra.flat()];
  },
  pageUrls: async (chapterId) => {
    const { source, orig } = parseId(chapterId);
    return subById(source)
      .pageUrls(orig)
      .catch(() => []);
  },
  setLibrary: async (id, inLibrary) => {
    const { source, orig } = parseId(id);
    await subById(source).setLibrary?.(orig, inLibrary);
  },
  tags: mergeTags,
};
