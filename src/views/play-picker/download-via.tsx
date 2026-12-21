import { useMemo, useState } from "react";
import { Cloud, Magnet, Sparkles } from "lucide-react";
import { confirmAction } from "@/lib/confirm-action";
import type { DebridSlug, DebridStore } from "@/lib/debrid/types";
import { debridServiceName } from "@/lib/debrid/stopped";
import { useT } from "@/lib/i18n";
import { directTorrentEnabled } from "@/lib/torrent/stremio-stream";
import { debridLinked, neverWithoutDebrid } from "@/lib/torrent/direct-gate";
import { DOWNLOADS_DEMO } from "@/views/downloads/studio/demo-transfers";

/** How a download is fetched: every linked debrid in order, one service, or the torrent itself. */
export type DownloadVia = "auto" | "p2p" | DebridSlug;

const KEY = "pier.download.via";

function readVia(): DownloadVia {
  try {
    return (localStorage.getItem(KEY) as DownloadVia | null) ?? "auto";
  } catch {
    return "auto";
  }
}

/** Whether the built-in torrent client may be offered for downloads at all. */
export function torrentDownloadOffered(): boolean {
  return !neverWithoutDebrid() && directTorrentEnabled();
}

/** The services a download may use for the chosen way. The torrent itself asks none. */
export function debridsFor(via: DownloadVia, debrids: DebridStore[]): DebridStore[] {
  if (via === "auto") return debrids;
  if (via === "p2p") return [];
  return debrids.filter((d) => d.slug === via);
}

/** The way chosen last time, if it can still be used. */
export function useDownloadVia(debrids: DebridStore[]): {
  via: DownloadVia;
  setVia: (next: DownloadVia) => void;
  options: DownloadVia[];
} {
  const [stored, setStored] = useState<DownloadVia>(readVia);
  const options = useMemo<DownloadVia[]>(() => {
    // The browser demo has no debrid account and no torrent client; show every way anyway.
    if (DOWNLOADS_DEMO && debrids.length === 0) return ["auto", "rd", "tb", "p2p"];
    const list: DownloadVia[] = ["auto", ...debrids.map((d) => d.slug)];
    if (debrids.length > 0 && torrentDownloadOffered()) list.push("p2p");
    return list;
  }, [debrids]);
  const via = options.includes(stored) ? stored : "auto";
  const setVia = (next: DownloadVia) => {
    setStored(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* ignore */
    }
  };
  return { via, setVia, options };
}

/** "Download with": Auto, each linked debrid, or the built-in torrent client. Hidden when there
 * is only one way. */
export function DownloadViaBar({
  via,
  options,
  onChange,
}: {
  via: DownloadVia;
  options: DownloadVia[];
  onChange: (next: DownloadVia) => void;
}) {
  const t = useT();
  if (options.length <= 2) return null;

  const pick = async (next: DownloadVia) => {
    if (next === via) return;
    // Joining a torrent shows this device's address to everyone sharing it; with a debrid
    // account linked that is never the quiet default.
    if (next === "p2p" && (debridLinked() || DOWNLOADS_DEMO)) {
      const yes = await confirmAction({
        title: t("Download without debrid"),
        message: t(
          "Playing without debrid lets other people sharing this file see your IP address.",
        ),
        confirmLabel: t("Use torrent"),
      });
      if (!yes) return;
    }
    onChange(next);
  };

  const label = (option: DownloadVia): string =>
    option === "auto" ? t("Auto") : option === "p2p" ? t("Torrent") : debridServiceName(option);

  const hint =
    via === "auto"
      ? t("Tries your debrid services in order, the way playback does.")
      : via === "p2p"
        ? t("Downloads straight from the torrent with the built-in client.")
        : t("Saves through {service}, then downloads the file to this device.", {
            service: label(via),
          });

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-edge-soft bg-elevated/60 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="me-1 text-[12.5px] font-semibold text-ink-muted">
          {t("Download with")}
        </span>
        <div role="radiogroup" aria-label={t("Download with")} className="flex flex-wrap gap-1.5">
          {options.map((option) => {
            const on = option === via;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => void pick(option)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold transition duration-150 active:scale-[0.97] ${
                  on
                    ? "bg-ink text-canvas"
                    : "bg-elevated/50 text-ink-muted ring-1 ring-edge-soft hover:bg-elevated hover:text-ink"
                }`}
              >
                {option === "auto" ? (
                  <Sparkles size={13} aria-hidden />
                ) : option === "p2p" ? (
                  <Magnet size={13} aria-hidden />
                ) : (
                  <Cloud size={13} aria-hidden />
                )}
                {label(option)}
              </button>
            );
          })}
        </div>
      </div>
      <p className="text-[12px] text-ink-subtle">{hint}</p>
    </div>
  );
}
