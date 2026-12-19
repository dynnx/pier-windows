import { useEffect, useState } from "react";
import { downloadDir as systemDownloadDir } from "@tauri-apps/api/path";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { Button, Dialog, SettingsGroup, SettingsRow, Toggle } from "@/components/studio";
import { setDeleteReplaced, useReplacements } from "@/lib/auto-download/replacements";
import { useT } from "@/lib/i18n";
import { setOfflineByChoice, useOfflineByChoice } from "@/lib/offline-mode";
import { savesOnServer } from "@/lib/server/saved";
import { useSettings } from "@/lib/settings";
import { ServerSpace } from "../server-space";
import { CheckReleasesCard } from "./rules-tab";

/** Where downloads go and how they behave: the header's "Download settings". */
export function DownloadSettingsDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { settings, update } = useSettings();
  const offline = useOfflineByChoice();
  const { deleteReplaced } = useReplacements();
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

  return (
    <Dialog
      onClose={onClose}
      title={t("Download settings")}
      width={620}
      footer={
        <Button variant="primary" onClick={onClose}>
          {t("Done")}
        </Button>
      }
    >
      <div className="flex flex-col gap-5 pt-1">
        <SettingsGroup>
          {savesOnServer() ? (
            <SettingsRow title={t("On the server")} description={<ServerSpace />} />
          ) : (
            <>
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
            </>
          )}
          <SettingsRow
            title={t("Offline mode")}
            description={t("Home and Manga show only what is saved on this device.")}
            control={
              <Toggle label={t("Offline mode")} checked={offline} onChange={setOfflineByChoice} />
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
        </SettingsGroup>
        <CheckReleasesCard />
      </div>
    </Dialog>
  );
}
