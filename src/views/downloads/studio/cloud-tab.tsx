import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Cloud, Download, LoaderCircle, RefreshCw } from "lucide-react";
import { Badge, Button, EmptyState, staggerStyle } from "@/components/studio";
import { useDebridClients } from "@/lib/debrid/registry";
import { debridServiceName } from "@/lib/debrid/stopped";
import {
  magnetFromHash,
  type DebridSlug,
  type DebridStore,
  type LibraryEntry,
  type LibraryFile,
} from "@/lib/debrid/types";
import { enqueueDownload } from "@/lib/download/downloads-store";
import { useT } from "@/lib/i18n";
import { isPlayableVideoPath } from "@/lib/media-file";
import { useView } from "@/lib/view";
import { fmtBytes } from "../downloads-format";
import { addDemoTransfer, DEMO_CLOUD, DOWNLOADS_DEMO } from "./demo-transfers";
import { inputClass } from "./format";

type Listing =
  | { state: "loading" }
  | { state: "error"; code: string }
  | { state: "ok"; entries: LibraryEntry[] };

type SaveState = "saving" | "queued" | "failed";

/** What is already in each linked debrid account, with a way to save any file to this device. */
export function CloudTab() {
  const t = useT();
  const { openSettings } = useView();
  const clients = useDebridClients();
  const [listings, setListings] = useState<Partial<Record<DebridSlug, Listing>>>({});
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [saves, setSaves] = useState<Record<string, SaveState>>({});

  const services: { slug: DebridSlug; name: string }[] =
    DOWNLOADS_DEMO && clients.length === 0
      ? DEMO_CLOUD.map((c) => ({ slug: c.slug, name: c.name }))
      : clients.map((c) => ({ slug: c.slug, name: c.name }));

  useEffect(() => {
    if (DOWNLOADS_DEMO && clients.length === 0) {
      setListings(
        Object.fromEntries(DEMO_CLOUD.map((c) => [c.slug, { state: "ok", entries: c.entries }])),
      );
      return;
    }
    const controller = new AbortController();
    setListings(Object.fromEntries(clients.map((c) => [c.slug, { state: "loading" }])));
    for (const client of clients) {
      void client
        .listLibrary(controller.signal)
        .then((r): Listing =>
          r.ok ? { state: "ok", entries: r.data } : { state: "error", code: r.code },
        )
        .catch((): Listing => ({ state: "error", code: "error" }))
        .then((listing) => {
          if (!controller.signal.aborted)
            setListings((cur) => ({ ...cur, [client.slug]: listing }));
        });
    }
    return () => controller.abort();
  }, [clients, revision]);

  const save = async (
    client: DebridStore | null,
    entry: LibraryEntry,
    file: LibraryFile | null,
    fileIdx: number | undefined,
  ) => {
    const key = saveKey(entry, file);
    setSaves((cur) => ({ ...cur, [key]: "saving" }));
    const name = file?.name ?? entry.name;
    try {
      if (!client) {
        addDemoTransfer(name, entry.slug, file?.size ?? entry.size ?? 0);
      } else {
        const controller = new AbortController();
        const link = await client.playableUrl(
          magnetFromHash(entry.hash),
          fileIdx,
          controller.signal,
          undefined,
          file?.name,
        );
        if (!link.ok) throw new Error(link.code);
        await enqueueDownload({
          meta: { id: `debrid:${entry.slug}:${entry.hash}`, type: "movie", name: cleanName(name) },
          streamLabel: link.data.filename ?? name,
          url: link.data.url,
          headers: link.data.headers ?? null,
          via: entry.slug,
        });
      }
      setSaves((cur) => ({ ...cur, [key]: "queued" }));
    } catch {
      setSaves((cur) => ({ ...cur, [key]: "failed" }));
    }
  };

  if (services.length === 0)
    return (
      <EmptyState
        icon={<Cloud size={22} aria-hidden />}
        title={t("No debrid service linked")}
        description={t(
          "Link Real-Debrid, TorBox, AllDebrid, Premiumize or Debrid-Link to see what is in your cloud and save it to this device.",
        )}
        action={
          <Button
            variant="secondary"
            onClick={() => openSettings("streaming", "services", "Debrid services")}
          >
            {t("Open settings")}
          </Button>
        }
      />
    );

  const needle = query.trim().toLowerCase();

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("Search your cloud")}
          aria-label={t("Search your cloud")}
          data-tv-text-field=""
          className={`${inputClass} w-full max-w-sm`}
        />
        <Button
          variant="ghost"
          size="sm"
          icon={<RefreshCw size={14} aria-hidden />}
          onClick={() => setRevision((r) => r + 1)}
        >
          {t("Refresh")}
        </Button>
      </div>

      {services.map(({ slug, name }) => {
        const listing = listings[slug];
        const client = clients.find((c) => c.slug === slug) ?? null;
        const entries =
          listing?.state === "ok"
            ? listing.entries.filter(
                (e) =>
                  !needle ||
                  e.name.toLowerCase().includes(needle) ||
                  e.files?.some((f) => f.name.toLowerCase().includes(needle)),
              )
            : [];
        return (
          <section key={slug}>
            <div className="mb-2 flex items-center gap-2">
              <h2
                data-studio-heading="section"
                className="text-[length:var(--studio-text-section)] font-semibold leading-6 text-ink"
              >
                {name}
              </h2>
              {listing?.state === "ok" && (
                <span className="text-[13px] tabular-nums text-ink-subtle">
                  {listing.entries.length}
                </span>
              )}
            </div>
            {!listing || listing.state === "loading" ? (
              <p className="flex items-center gap-2 py-3 text-[13px] text-ink-muted">
                <LoaderCircle size={14} className="animate-spin motion-reduce:animate-none" />
                {t("Loading your cloud…")}
              </p>
            ) : listing.state === "error" ? (
              <p className="py-3 text-[13px] text-danger">
                {t("{service} did not answer ({code}).", {
                  service: debridServiceName(slug),
                  code: listing.code,
                })}
              </p>
            ) : entries.length === 0 ? (
              <p className="py-3 text-[13px] text-ink-subtle">
                {needle
                  ? t("Nothing matches your search.")
                  : t("Nothing finished in this cloud yet.")}
              </p>
            ) : (
              <ul className="studio-stagger -mx-3 flex flex-col" data-tv-nav-zone="">
                {entries.map((entry, i) => (
                  <CloudEntry
                    key={entry.id}
                    entry={entry}
                    index={i}
                    saves={saves}
                    onSave={(file, idx) => void save(client, entry, file, idx)}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

const saveKey = (entry: LibraryEntry, file: LibraryFile | null) =>
  `${entry.slug}:${entry.id}:${file?.id ?? "*"}`;

/** "Shogun.2024.S01.1080p.WEB-DL" → "Shogun 2024 S01 1080p WEB-DL", for the Downloads list. */
function cleanName(name: string): string {
  return (
    name
      .replace(/\.[a-z0-9]{2,4}$/i, "")
      .replace(/[._]+/g, " ")
      .trim() || name
  );
}

function CloudEntry({
  entry,
  index,
  saves,
  onSave,
}: {
  entry: LibraryEntry;
  index: number;
  saves: Record<string, SaveState>;
  onSave: (file: LibraryFile | null, fileIdx: number | undefined) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const videos = useMemo(
    () =>
      (entry.files ?? [])
        .map((file, idx) => ({ file, idx }))
        .filter(({ file }) => isPlayableVideoPath(file.name)),
    [entry.files],
  );
  const single = videos.length <= 1;

  return (
    <li style={staggerStyle(index)} className="rounded-[var(--studio-radius-lg)]">
      <div className="flex items-center gap-4 rounded-[var(--studio-radius-lg)] px-3 py-2.5 transition-colors hover:bg-[var(--studio-hover)]">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--studio-radius-md)] bg-surface text-ink-muted">
          <Cloud size={17} aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[13.5px] font-medium text-ink">{entry.name}</span>
          <span className="truncate text-[12px] tabular-nums text-ink-subtle">
            {[
              fmtBytes(entry.size ?? null),
              videos.length > 1 ? t("{count} videos", { count: videos.length }) : null,
            ]
              .filter(Boolean)
              .join("  ·  ")}
          </span>
        </div>
        {single ? (
          <SaveButton
            state={saves[saveKey(entry, videos[0]?.file ?? null)]}
            onClick={() => onSave(videos[0]?.file ?? null, videos[0]?.idx)}
          />
        ) : (
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={open}
            iconEnd={
              <ChevronDown
                size={14}
                aria-hidden
                className={`transition-transform ${open ? "rotate-180" : ""}`}
              />
            }
            onClick={() => setOpen((v) => !v)}
          >
            {open ? t("Hide files") : t("Choose files")}
          </Button>
        )}
      </div>
      {!single && open && (
        <ul className="studio-anim-fade-in ms-[68px] flex flex-col border-s border-edge-soft ps-3">
          {videos.map(({ file, idx }) => (
            <li key={file.id} className="flex items-center gap-3 py-1.5 pe-3">
              <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink-muted">
                {file.name}
              </span>
              <span className="shrink-0 text-[12px] tabular-nums text-ink-subtle">
                {fmtBytes(file.size)}
              </span>
              <SaveButton state={saves[saveKey(entry, file)]} onClick={() => onSave(file, idx)} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function SaveButton({ state, onClick }: { state: SaveState | undefined; onClick: () => void }) {
  const t = useT();
  if (state === "queued")
    return (
      <Badge tone="success" icon={<Check size={11} aria-hidden />}>
        {t("Added to downloads")}
      </Badge>
    );
  return (
    <Button
      variant={state === "failed" ? "ghost" : "secondary"}
      size="sm"
      disabled={state === "saving"}
      icon={
        state === "saving" ? (
          <LoaderCircle size={14} className="animate-spin motion-reduce:animate-none" aria-hidden />
        ) : (
          <Download size={14} aria-hidden />
        )
      }
      onClick={onClick}
    >
      {state === "failed" ? t("Try again") : t("Save to device")}
    </Button>
  );
}
