import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft } from "lucide-react";
import QRCode from "qrcode";
import { reloadAppWindow } from "@/lib/app-reload";
import {
  readSavedFile,
  refreshSavedFiles,
  saveToDownloads,
  useSavedFiles,
} from "@/lib/android-tv/tools";
import { applyBackup, buildPhoneBackup, parseBackup, type Backup } from "@/lib/backup";
import { getUiLanguage } from "@/lib/i18n";
import { openBackupDesk, type BackupDesk } from "@/lib/tv-backup";
import { QR_DARK, QR_LIGHT } from "@/lib/tv-handoff/handoff-qr";
import { BpConfirm } from "../bp-confirm";
import { BODY, TITLE } from "../bp-connect-parts";
import { useBpT } from "../bp-i18n";
import { BpChip, BpChipRow } from "../bp-library-chips";

const NOTE = `${BODY} max-w-[62ch] text-ink-subtle`;

/** Settings > Backup and restore. A phone can reach it only while this page is open. */
export function BpBackup({ onBack }: { onBack: () => void }) {
  const t = useBpT();
  const [desk, setDesk] = useState<BackupDesk | null>(null);
  const [png, setPng] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<Backup | null>(null);
  const [restoring, setRestoring] = useState(false);
  const downloads = useSavedFiles();
  const [saving, setSaving] = useState(false);
  const root = document.querySelector("[data-bp-root]");
  const words = useRef(t);
  words.current = t;

  useEffect(refreshSavedFiles, []);

  useEffect(() => {
    let gone = false;
    let opened: BackupDesk | null = null;
    const say = words.current;
    setFailed(false);
    openBackupDesk(
      {
        language: getUiLanguage(),
        direction: getUiLanguage() === "ar" ? "rtl" : "ltr",
        title: say("Backup of your TV"),
        save: say("Save a backup"),
        restore: say("Restore one"),
        sending: say("Sending…"),
        sent: say("Sent. Look at your TV."),
        failed: say("That did not arrive. Keep the page open on your TV and try again."),
      },
      (text) => {
        const read = parseBackup(text);
        if (read.ok) setWaiting(read.backup);
        setNotice(read.ok ? null : words.current(read.error));
      },
    )
      .then(async (next) => {
        if (gone) return next.close();
        opened = next;
        setDesk(next);
        const picture = await QRCode.toDataURL(next.url, {
          margin: 1,
          width: 520,
          errorCorrectionLevel: "M",
          color: { dark: QR_DARK, light: QR_LIGHT },
        });
        if (!gone) setPng(picture);
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
      opened?.close();
      setDesk(null);
      setPng(null);
    };
  }, [attempt]);

  const save = () => {
    if (saving) return;
    setSaving(true);
    const stamp = new Date().toISOString().slice(0, 10);
    buildPhoneBackup()
      .then((backup) => saveToDownloads(`harbor-backup-${stamp}.harbx`, JSON.stringify(backup)))
      .catch(() => false)
      .then((ok) => {
        setSaving(false);
        setNotice(
          ok ? t("Saved in this TV's Downloads folder.") : t("The backup could not be saved."),
        );
        refreshSavedFiles();
      });
  };

  const open = (id: string) =>
    void readSavedFile(id).then((text) => {
      const file = parseBackup(text);
      if (file.ok) setWaiting(file.backup);
      setNotice(file.ok ? null : t(file.error));
    });

  const restore = () => {
    if (!waiting || restoring) return;
    setRestoring(true);
    applyBackup(waiting)
      .then(reloadAppWindow)
      .catch(() => {
        setRestoring(false);
        setWaiting(null);
        setNotice(t("The backup could not be restored."));
      });
  };

  return (
    <div className="flex min-h-full flex-col gap-[clamp(16px,2.6vh,32px)]">
      <div data-bp-rail-row={0}>
        <BpChipRow>
          <BpChip
            label={t("Settings")}
            icon={<ChevronLeft aria-hidden size={18} strokeWidth={2.2} className="dir-icon" />}
            autofocus
            restoreKey="backup:back"
            onSelect={onBack}
          />
          {failed && (
            <BpChip
              label={t("Try again")}
              restoreKey="backup:again"
              onSelect={() => setAttempt((n) => n + 1)}
            />
          )}
        </BpChipRow>
      </div>
      <div className="flex flex-col gap-[6px]">
        <h2 className={TITLE}>{t("Backup and restore")}</h2>
        <p className={NOTE}>
          {t("Profiles, settings, lists, sports teams and manga, in one file on your phone.")}
        </p>
      </div>
      {failed ? (
        <p className={NOTE}>{t("Couldn't find this TV's Wi-Fi address.")}</p>
      ) : (
        <div className="flex items-start gap-[clamp(18px,2.4vw,44px)]">
          <div className="grid h-[clamp(180px,30vh,320px)] w-[clamp(180px,30vh,320px)] shrink-0 place-items-center overflow-hidden rounded-[var(--bp-r-md)] bg-white p-[clamp(8px,0.8vw,14px)]">
            {png && <img src={png} alt={t("QR code")} className="h-full w-full" />}
          </div>
          <div className="flex min-w-0 flex-col gap-[clamp(8px,1.3vh,16px)]">
            <p className={`${BODY} max-w-[52ch] text-ink`}>
              {t(
                "Scan this with your phone, on the same Wi-Fi. Then choose Save a backup or Restore one.",
              )}
            </p>
            {desk && (
              <p dir="ltr" className={`${BODY} break-all text-ink-subtle`}>
                {desk.url}
              </p>
            )}
            <p className={`${BODY} max-w-[52ch] text-ink-subtle`}>
              {t(
                "Add-ons, sign-ins and keys are not in the file. Restoring replaces what the file has and leaves the rest alone.",
              )}
            </p>
            <p role="status" className={`${BODY} text-ink`}>
              {notice}
            </p>
          </div>
        </div>
      )}
      {downloads.can && (
        <div data-bp-rail-row={1} className="flex flex-col gap-[clamp(8px,1.3vh,16px)]">
          <p className={NOTE}>
            {t("Without a phone: backups in this TV's Downloads folder.")}
          </p>
          {failed && notice && <p className={`${BODY} text-ink`}>{notice}</p>}
          <BpChipRow>
            <BpChip
              label={saving ? t("Working…") : t("Save to Downloads")}
              restoreKey="backup:save"
              onSelect={save}
            />
            {downloads.list.map((file) => (
              <BpChip
                key={file.id}
                label={file.name.replace(/\.harbx$/, "")}
                restoreKey={`backup:file:${file.id}`}
                onSelect={() => open(file.id)}
              />
            ))}
          </BpChipRow>
        </div>
      )}
      {waiting &&
        root &&
        createPortal(
          <BpConfirm
            title={t("Restore this backup?")}
            body={t("Made {date}. Pier starts again when it is done.", {
              date: waiting.exportedAt
                ? new Date(waiting.exportedAt).toLocaleString(getUiLanguage(), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })
                : "?",
            })}
            cancelLabel={t("Cancel")}
            confirmLabel={restoring ? t("Working…") : t("Restore")}
            onCancel={() => !restoring && setWaiting(null)}
            onConfirm={restore}
          />,
          root,
        )}
    </div>
  );
}
