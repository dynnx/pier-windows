import { LoaderCircle, RefreshCw } from "@/components/icons/music-icons";
import { useT } from "@/lib/i18n";
import { APPLE_MUSIC, isAppleMusicError } from "@/lib/music/apple-music";
import type { MusicCatalogItem } from "@/lib/music/types";
import { isWindowsDesktop } from "@/lib/platform";
import { MusicAppleApp } from "./music-apple-app";
import { MusicCatalogRow } from "./music-catalog-row";
import { MusicConnectCard } from "./music-connect-card";
import { useMusicConnections } from "./music-connections";
import { useAppleLibrary } from "./use-apple-library";

/** A shelf scrolls sideways, so it stops well before a big library's end. */
const SHELF_LIMIT = 200;

/** The playlists, songs, albums and artists kept in the Music app on this Mac. */
export function MusicAppleLibrary({
  active = true,
  onOpen,
}: {
  active?: boolean;
  onOpen: (item: MusicCatalogItem, siblings: MusicCatalogItem[]) => void;
}) {
  const t = useT();
  const { connections, status: connectionsStatus } = useMusicConnections();
  const connection = connections.find((entry) => entry.id === APPLE_MUSIC);
  const connected = connection?.status === "connected";
  const { rows, status, error, refresh } = useAppleLibrary(connected && active);

  if (!connected) {
    if (connectionsStatus === "loading") return <Loading label={t("music.loading")} />;
    return (
      <div className="flex flex-col gap-6">
        {isWindowsDesktop() && connection?.status === "unavailable" ? (
          // Nothing to connect to, so there is no button for it either.
          <p className="max-w-[68ch] text-[14px] leading-6 text-ink-muted">
            {t(connection.detail ?? "music.appleMusic.missing")}
          </p>
        ) : (
          <MusicConnectCard
            sourceId={APPLE_MUSIC}
            sourceName="Apple Music"
            body={t("music.appleMusic.intro")}
            connection={connection ?? null}
          />
        )}
        <MusicAppleApp active={active} />
      </div>
    );
  }

  return (
    <section aria-label={t("music.appleMusic.title")} className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[68ch] text-[13px] leading-5 text-ink-muted">
          {t("music.appleMusic.audio")}
        </p>
        <button
          type="button"
          onClick={() => refresh()}
          disabled={status === "loading"}
          className="inline-flex h-9 items-center gap-2 rounded-full border border-edge px-3 text-[12px] font-medium text-ink transition-colors duration-200 ease-out hover:bg-elevated disabled:opacity-40"
        >
          {status === "loading" ? (
            <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" />
          ) : (
            <RefreshCw size={16} />
          )}
          {t("music.appleMusic.refresh")}
        </button>
      </header>

      {status === "error" && (
        <div className="flex flex-col gap-3 rounded-xl border border-edge-soft bg-surface px-6 py-5">
          <p role="alert" className="text-[13px] leading-5 text-ink-muted">
            {isAppleMusicError(error) ? t(error) : error || t("music.appleMusic.failed")}
          </p>
          <button
            type="button"
            onClick={() => refresh()}
            className="w-fit rounded-md bg-elevated px-4 py-2 text-[13px] text-ink"
          >
            {t("common.retry")}
          </button>
        </div>
      )}
      {status === "loading" && rows.length === 0 && <Loading label={t("music.loading")} />}
      {status === "ready" && rows.length === 0 && (
        <p className="text-[13px] leading-5 text-ink-muted">{t("music.appleMusic.empty")}</p>
      )}
      {rows.map((row) => (
        <MusicCatalogRow
          key={row.id}
          row={
            row.items.length > SHELF_LIMIT
              ? { ...row, items: row.items.slice(0, SHELF_LIMIT) }
              : row
          }
          status="ready"
          onOpen={(item) => onOpen(item, row.items)}
          playable
        />
      ))}
    </section>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="flex min-h-[160px] items-center justify-center gap-3 text-sm text-ink-muted"
    >
      <LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" />
      {label}
    </div>
  );
}
