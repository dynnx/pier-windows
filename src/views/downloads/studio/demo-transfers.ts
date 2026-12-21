import { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import type { LibraryEntry } from "@/lib/debrid/types";
import type { DownloadItem } from "@/lib/download/downloads-store";
import type { PeerCount } from "./use-torrent-peers";

/**
 * Sample transfers for looking at the Downloads page in a browser, where no torrent client or
 * debrid service runs. Development builds only, and only after
 * `localStorage.setItem("pier.dev.downloadsDemo", "1")`.
 */
export const DOWNLOADS_DEMO: boolean =
  import.meta.env.DEV &&
  typeof localStorage !== "undefined" &&
  localStorage.getItem("pier.dev.downloadsDemo") === "1";

export type DemoCaps = {
  pause: boolean;
  resume: boolean;
  cancel: boolean;
  retry: boolean;
  play: boolean;
  reveal: boolean;
};

export type DemoControls = {
  caps: (d: DownloadItem) => DemoCaps;
  run: (id: string, action: string) => void;
};

export const DemoControlsContext = createContext<DemoControls | null>(null);

export function useDemoControls(): DemoControls | null {
  return useContext(DemoControlsContext);
}

const GB = 1024 ** 3;
const MB = 1024 ** 2;
const poster = (imdb: string) => `https://images.metahub.space/poster/medium/${imdb}/img`;

function item(partial: Partial<DownloadItem> & Pick<DownloadItem, "id" | "metaId" | "title">) {
  return {
    subtitle: null,
    poster: poster(partial.metaId),
    season: null,
    episode: null,
    streamLabel: null,
    url: "",
    path: "",
    status: "done",
    receivedBytes: 0,
    totalBytes: null,
    ratio: 0,
    bytesPerSec: 0,
    error: null,
    startedAt: Date.now(),
    kind: "video",
    canPause: true,
    ...partial,
  } satisfies DownloadItem;
}

const FOLDER = "/Users/me/Movies/Pier";
const now = Date.now();

function seed(): DownloadItem[] {
  const frieren = (ep: number, done: boolean) =>
    item({
      id: `demo-frieren-${ep}`,
      metaId: "tt22248376",
      title: "Frieren: Beyond Journey's End",
      subtitle: `S1 · E${String(ep).padStart(2, "0")}`,
      season: 1,
      episode: ep,
      via: "tb",
      streamLabel: "1080p WEB-DL",
      path: `${FOLDER}/Frieren/Frieren.S01E${String(ep).padStart(2, "0")}.1080p.WEB-DL.mkv`,
      status: done ? "done" : "downloading",
      totalBytes: 1.42 * GB,
      receivedBytes: done ? 1.42 * GB : 0.61 * GB,
      ratio: done ? 1 : 0.43,
      bytesPerSec: done ? 0 : 18.4 * MB,
      startedAt: now - (done ? 86_400_000 * (6 - ep) : 120_000),
    });
  return [
    frieren(5, false),
    item({
      id: "demo-dune",
      metaId: "tt15239678",
      title: "Dune: Part Two",
      subtitle: "2024",
      via: "p2p",
      torrentInfoHash: "0123456789abcdef0123456789abcdef01234567",
      torrentFileIdx: 0,
      streamLabel: "2160p BluRay REMUX",
      path: `${FOLDER}/Dune.Part.Two.2024.2160p.BluRay.REMUX.mkv`,
      status: "downloading",
      totalBytes: 8.9 * GB,
      receivedBytes: 1.2 * GB,
      ratio: 0.135,
      bytesPerSec: 6.2 * MB,
      startedAt: now - 600_000,
    }),
    item({
      id: "demo-shogun",
      metaId: "tt2788316",
      title: "Shōgun",
      subtitle: "S1 · E03 · Tomorrow Is Tomorrow",
      season: 1,
      episode: 3,
      via: "rd",
      streamLabel: "1080p WEB-DL",
      path: `${FOLDER}/Shogun/Shogun.S01E03.1080p.WEB-DL.mkv`,
      status: "paused",
      totalBytes: 2.1 * GB,
      receivedBytes: 0.8 * GB,
      ratio: 0.38,
      startedAt: now - 1_800_000,
    }),
    item({
      id: "demo-oppenheimer",
      metaId: "tt15398776",
      title: "Oppenheimer",
      subtitle: "2023",
      via: "ad",
      streamLabel: "1080p BluRay",
      path: `${FOLDER}/Oppenheimer.2023.1080p.BluRay.mkv`,
      status: "error",
      error: "The download link expired. Pick the source again.",
      totalBytes: 4.4 * GB,
      receivedBytes: 1.1 * GB,
      ratio: 0.25,
      startedAt: now - 7_200_000,
    }),
    frieren(4, true),
    frieren(3, true),
    frieren(2, true),
    frieren(1, true),
    item({
      id: "demo-spirited",
      metaId: "tt0245429",
      title: "Spirited Away",
      subtitle: "2001",
      via: "p2p",
      torrentInfoHash: "89abcdef0123456789abcdef0123456789abcdef",
      streamLabel: "1080p BluRay",
      path: `${FOLDER}/Spirited.Away.2001.1080p.BluRay.mkv`,
      totalBytes: 2.6 * GB,
      receivedBytes: 2.6 * GB,
      ratio: 1,
      startedAt: now - 86_400_000 * 9,
    }),
    item({
      id: "demo-canceled",
      metaId: "tt1375666",
      title: "Inception",
      subtitle: "2010",
      via: "tb",
      path: `${FOLDER}/Inception.2010.1080p.mkv`,
      status: "canceled",
      canceledAt: now - 86_400_000 * 2,
      startedAt: now - 86_400_000 * 2,
    }),
  ];
}

let demoItems: DownloadItem[] = DOWNLOADS_DEMO ? seed() : [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function patch(id: string, change: Partial<DownloadItem>) {
  demoItems = demoItems.map((d) => (d.id === id ? { ...d, ...change } : d));
  emit();
}

function tick() {
  let changed = false;
  demoItems = demoItems.map((d) => {
    if (d.status !== "downloading" || d.totalBytes == null) return d;
    changed = true;
    const jitter = 0.85 + Math.random() * 0.3;
    const bytesPerSec = (d.via === "p2p" ? 6.2 : 18.4) * MB * jitter;
    const receivedBytes = Math.min(d.totalBytes, d.receivedBytes + bytesPerSec);
    if (receivedBytes >= d.totalBytes)
      return { ...d, status: "done", receivedBytes, ratio: 1, bytesPerSec: 0 };
    return { ...d, receivedBytes, ratio: receivedBytes / d.totalBytes, bytesPerSec };
  });
  if (changed) emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The sample transfers, moving once a second while a page shows them. */
export function useDemoTransfers(): DownloadItem[] {
  const list = useSyncExternalStore(subscribe, () => demoItems);
  useEffect(() => {
    if (!DOWNLOADS_DEMO) return;
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);
  return list;
}

export function demoPeers(items: DownloadItem[]): Map<string, PeerCount> {
  const out = new Map<string, PeerCount>();
  for (const d of items)
    if (d.status === "downloading" && d.via === "p2p")
      out.set(d.id, { peers: 40 + Math.round(Math.random() * 12), unchoked: 9 });
  return out;
}

export const demoControls: DemoControls = {
  caps: (d) => ({
    pause: d.status === "downloading",
    resume: d.status === "paused",
    cancel: d.status === "downloading" || d.status === "paused",
    retry: d.status === "error" || d.status === "interrupted" || d.status === "canceled",
    play: d.status === "done",
    reveal: d.status === "done",
  }),
  run: (id, action) => {
    if (action === "pause") patch(id, { status: "paused", bytesPerSec: 0 });
    else if (action === "resume" || action === "retry")
      patch(id, { status: "downloading", error: null });
    else if (action === "cancel")
      patch(id, { status: "canceled", canceledAt: Date.now(), bytesPerSec: 0 });
  },
};

/** What a debrid cloud lists in the demo. */
export const DEMO_CLOUD: { slug: "rd" | "tb"; name: string; entries: LibraryEntry[] }[] = [
  {
    slug: "tb",
    name: "TorBox",
    entries: [
      {
        slug: "tb",
        id: "tb-1",
        hash: "1111111111111111111111111111111111111111",
        name: "[SubsPlease] Frieren - Season 1 (1080p) [Batch]",
        size: 39.2 * GB,
        files: Array.from({ length: 28 }, (_, i) => ({
          id: String(i),
          name: `[SubsPlease] Sousou no Frieren - ${String(i + 1).padStart(2, "0")} (1080p).mkv`,
          size: 1.4 * GB,
        })),
      },
      {
        slug: "tb",
        id: "tb-2",
        hash: "2222222222222222222222222222222222222222",
        name: "Perfect.Days.2023.1080p.BluRay.x264",
        size: 9.8 * GB,
        files: [
          { id: "0", name: "Perfect.Days.2023.1080p.BluRay.x264.mkv", size: 9.7 * GB },
          { id: "1", name: "Perfect.Days.2023.1080p.BluRay.x264.nfo", size: 4096 },
        ],
      },
    ],
  },
  {
    slug: "rd",
    name: "Real-Debrid",
    entries: [
      {
        slug: "rd",
        id: "rd-1",
        hash: "3333333333333333333333333333333333333333",
        name: "Shogun.2024.S01.1080p.WEB-DL.DDP5.1",
        size: 21.4 * GB,
        files: Array.from({ length: 10 }, (_, i) => ({
          id: String(i),
          name: `Shogun.2024.S01E${String(i + 1).padStart(2, "0")}.1080p.WEB-DL.mkv`,
          size: 2.1 * GB,
        })),
      },
    ],
  },
];

/** A file saved from the demo cloud joins the demo transfers. */
export function addDemoTransfer(name: string, via: string, size: number): void {
  const id = `demo-cloud-${Date.now()}`;
  demoItems = [
    item({
      id,
      metaId: `debrid:${via}:${id}`,
      title: name,
      poster: null,
      via,
      path: `${FOLDER}/${name}`,
      status: "downloading",
      totalBytes: size,
      receivedBytes: 0,
      ratio: 0,
      bytesPerSec: 0,
      startedAt: Date.now(),
    }),
    ...demoItems,
  ];
  emit();
}
