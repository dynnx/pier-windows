import { useEffect, useState } from "react";
import { Cloud, Plus } from "lucide-react";
import { downloadDir as systemDownloadDir } from "@tauri-apps/api/path";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { Badge, Button, SettingsSection, SettingsRow, Toggle } from "@/components/studio";
import { setDeleteReplaced, useReplacements } from "@/lib/auto-download/replacements";
import { useDebridClients } from "@/lib/debrid/registry";
import { debridServiceName } from "@/lib/debrid/stopped";
import { useT } from "@/lib/i18n";
import { setOfflineByChoice, useOfflineByChoice } from "@/lib/offline-mode";
import { savesOnServer } from "@/lib/server/saved";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { DownloadViaBar, useDownloadVia } from "@/views/play-picker/download-via";
import { ServerSpace } from "../server-space";
import { DEMO_CLOUD, DOWNLOADS_DEMO } from "./demo-transfers";
import { CheckReleasesCard } from "./rules-tab";

/** Every download setting in one place: where files go, which service fetches them, the
 * built-in torrent client and what happens on its own. */
export function SettingsTab() {
  const t = useT();
  const { openSettings } = useView();
  const { settings, update, torrentEnginePolicyPending, torrentEnginePolicyError } = useSettings();
  const offline = useOfflineByChoice();
  const { deleteReplaced } = useReplacements();
  const debrids = useDebridClients();
  const { via, setVia, options } = useDownloadVia(debrids);
  const [systemDefault, setSystemDefault] = useState("");

  useEffect(() => {
    let cancelled = false;
    systemDownloadDir()
      .then((d) => {
        if (!cancelled) setSystemDefault(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const current = settings.downloadDir || systemDefault;
  const pick = async () => {
    try {
      const picked = await openDialog({ directory: true, defaultPath: current || undefined });
      if (typeof picked === "string") update({ downloadDir: picked });
    } catch {
      /* no folder picker here */
    }
  };

  // The browser demo has no debrid account; show its sample services so the layout reads true.
  const linked: string[] =
    DOWNLOADS_DEMO && debrids.length === 0
      ? DEMO_CLOUD.map((c) => c.name)
      : debrids.map((d) => debridServiceName(d.slug));

  const torrentsOn = !settings.torrentsDisabled;

  return (
    <div className="max-w-[820px]">
      <SettingsSection title={t("Saving")} description={t("Where downloads go on this device.")}>
        {savesOnServer() ? (
          <SettingsRow title={t("On the server")} description={<ServerSpace />} />
        ) : (
          <SettingsRow
            title={t("Download location")}
            description={<span className="break-all">{current || t("System default")}</span>}
            control={
              <>
                {settings.downloadDir && (
                  <Button variant="ghost" size="sm" onClick={() => update({ downloadDir: "" })}>
                    {t("Reset")}
                  </Button>
                )}
                <Button variant="secondary" size="sm" onClick={() => void pick()}>
                  {t("Change")}
                </Button>
              </>
            }
          />
        )}
        {!savesOnServer() && (
          <SettingsRow
            title={t("Organize into folders")}
            description={t("Each title gets its own folder.")}
            control={
              <Toggle
                label={t("Organize into folders")}
                checked={!!settings.downloadCreateFolders}
                onChange={(on) => update({ downloadCreateFolders: on })}
              />
            }
          />
        )}
        <SettingsRow
          title={t("Offline mode")}
          description={t("Home and Manga show only what is saved on this device.")}
          control={
            <Toggle label={t("Offline mode")} checked={offline} onChange={setOfflineByChoice} />
          }
        />
      </SettingsSection>

      <section className="mb-8">
        <h3 className="text-[17px] font-semibold leading-6 text-ink">{t("Download with")}</h3>
        <p className="mb-3 mt-0.5 text-[12.5px] leading-5 text-ink-muted">
          {t("The service a new download uses unless you pick another one.")}
        </p>
        {options.length > 2 ? (
          <DownloadViaBar via={via} options={options} onChange={setVia} />
        ) : (
          <p className="rounded-2xl border border-edge-soft bg-elevated/60 px-4 py-3 text-[12.5px] text-ink-muted">
            {linked.length > 0
              ? t("Downloads go through {service}.", { service: linked[0] })
              : t("Link a debrid service to choose how downloads are fetched.")}
          </p>
        )}
        <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5">
          {linked.map((name) => (
            <div
              key={name}
              className="flex items-center gap-3 rounded-[var(--studio-radius-lg)] border border-edge-soft bg-surface px-4 py-3"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[var(--studio-radius-md)] bg-raised text-ink-muted">
                <Cloud size={16} aria-hidden />
              </span>
              <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-ink">
                {name}
              </span>
              <Badge tone="success">{t("Linked")}</Badge>
            </div>
          ))}
          <button
            type="button"
            onClick={() => openSettings("streaming", "services", "Debrid services")}
            className="flex items-center gap-3 rounded-[var(--studio-radius-lg)] border border-dashed border-edge-soft px-4 py-3 text-start text-[13.5px] font-medium text-ink-muted transition-colors hover:bg-[var(--studio-hover)] hover:text-ink"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[var(--studio-radius-md)] bg-raised">
              <Plus size={16} aria-hidden />
            </span>
            {t("Link another service")}
          </button>
        </div>
      </section>

      <SettingsSection
        title={t("Torrent client")}
        description={t("Pier's own client for torrents that no debrid service has.")}
      >
        <SettingsRow
          title={t("Built-in torrent client")}
          description={
            torrentEnginePolicyPending
              ? t("Applying P2P setting…")
              : torrentEnginePolicyError
                ? t("Pier could not apply the P2P setting. Reopen Pier to try again.")
                : torrentsOn
                  ? t("Downloads and streams torrents on this device when needed.")
                  : t("Off. Only debrid services and direct links are used.")
          }
          control={
            <Toggle
              label={t("Built-in torrent client")}
              checked={torrentsOn}
              onChange={(on) => update({ torrentsDisabled: !on })}
            />
          }
        />
        <SettingsRow
          title={t("Never download without debrid")}
          description={t(
            "Torrents only play or download through your debrid service, so nobody sharing the file sees your IP address.",
          )}
          control={
            <Toggle
              label={t("Never download without debrid")}
              checked={settings.neverWithoutDebrid}
              onChange={(on) => update({ neverWithoutDebrid: on })}
            />
          }
        />
        <SettingsRow
          title={t("Skip the IP warning")}
          description={
            torrentsOn
              ? t("Start torrents without asking each time.")
              : t("Nothing left to confirm while P2P is disabled.")
          }
          control={
            <Toggle
              label={t("Skip the IP warning")}
              checked={settings.p2pAutoConsent}
              disabled={!torrentsOn}
              onChange={(on) => update({ p2pAutoConsent: on })}
            />
          }
        />
        <SettingsRow
          title={t("Stream cache")}
          description={t("How much space the cache may use and how long files stay.")}
          control={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openSettings("p2p", "engine", "Stream cache")}
            >
              {t("Open")}
            </Button>
          }
        />
      </SettingsSection>

      <SettingsSection
        title={t("Automatic")}
        description={t("What Pier downloads and cleans up on its own.")}
      >
        <SettingsRow
          title={t("Download next episode early")}
          description={t("While you watch, the next episode downloads in the background.")}
          control={
            <Toggle
              label={t("Download next episode early")}
              checked={settings.autoPreDownloadNextEpisode}
              onChange={(on) =>
                update(
                  on
                    ? {
                        autoPreDownloadNextEpisode: true,
                        autoPreDownloadNextEpisodeEnabledAt: Math.max(
                          Date.now(),
                          (settings.autoPreDownloadNextEpisodeEnabledAt ?? 0) + 1,
                        ),
                      }
                    : { autoPreDownloadNextEpisode: false },
                )
              }
            />
          }
        />
        <SettingsRow
          title={t("Delete after I finish watching")}
          description={t(
            "When you finish an episode or movie, remove its downloaded file right away. Something you stop partway through is kept so you can resume.",
          )}
          control={
            <Toggle
              label={t("Delete after I finish watching")}
              checked={settings.deleteWatchedDownloads}
              onChange={(on) => update({ deleteWatchedDownloads: on })}
            />
          }
        />
        <SettingsRow
          title={t("Delete replaced files automatically")}
          description={t("Remove the old files once a better release is in your library.")}
          control={
            <Toggle
              label={t("Delete replaced files automatically")}
              checked={deleteReplaced}
              onChange={setDeleteReplaced}
            />
          }
        />
      </SettingsSection>
      <CheckReleasesCard />
    </div>
  );
}
