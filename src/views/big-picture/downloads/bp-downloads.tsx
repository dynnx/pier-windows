import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { formatBytes, formatClock, formatMinutes } from "@/components/player/dvr-modal/utils";
import { useStorageVolumes, type Volume } from "@/lib/android-tv/tools";
import {
  cancelDownload,
  downloadById,
  downloadCapabilities,
  downloadTorrentHash,
  pauseDownload,
  removeDownload,
  resumeDownload,
  retryDownload,
  useDownloads,
  type DownloadItem,
} from "@/lib/download/downloads-store";
import { folderOn, placeOf, roomAt, type Room } from "@/lib/download/tv-room";
import {
  forgetRecordings,
  useFinishedRecordings,
  type FinishedRecording,
} from "@/lib/dvr/finished";
import { useDvr } from "@/lib/dvr/provider";
import { recordProblem } from "@/lib/dvr/tv-plan";
import type { DvrPlan, DvrSession } from "@/lib/dvr/types";
import { setOfflineByChoice, useOffline, useOfflineByChoice } from "@/lib/offline-mode";
import { readResumeMs } from "@/lib/resume";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { useDownloadActions } from "@/views/downloads/download-actions";
import { agreeToDownload, directAllowedFor, neverWithoutDebrid } from "@/lib/torrent/direct-gate";
import { BpActionRow } from "../bp-action-row";
import { BpConfirm } from "../bp-confirm";
import { useBpT } from "../bp-i18n";
import {
  BpPick,
  BpRoom,
  BpSetRow,
  BpTextRow,
  HEADING,
  bpRootElement,
  focusBpKey,
  useBpWork,
} from "../extensions/bp-room";

type Translate = ReturnType<typeof useBpT>;

type Open =
  | { kind: "video"; id: string }
  | { kind: "recording"; id: string }
  | { kind: "plan"; id: string }
  | { kind: "finished"; path: string }
  | { kind: "storage" };

type Doomed = { title: string; key: string; run: () => Promise<void> };
type AskDirect = { hash: string; id: string; run: () => Promise<void> };

const name = (item: DownloadItem) =>
  item.subtitle ? `${item.title} · ${item.subtitle}` : item.title;

export function volumeName(volume: Volume, t: Translate): string {
  return volume.removable ? volume.name || t("USB stick") : t("Internal storage");
}

/** What a video that isn't saved yet is doing, in one line. */
function progressOf(item: DownloadItem, t: Translate): string {
  const size = item.totalBytes
    ? `${formatBytes(item.receivedBytes)} / ${formatBytes(item.totalBytes)}`
    : item.receivedBytes > 0
      ? formatBytes(item.receivedBytes)
      : "";
  const part = item.totalBytes ? `${Math.floor(item.ratio * 100)}%` : "";
  const join = (...bits: string[]) => bits.filter(Boolean).join(" · ");
  switch (item.status) {
    case "paused":
      return join(t("Paused"), part, size);
    case "canceled":
      return t("Canceled");
    case "interrupted":
      return t("Interrupted");
    case "error":
      return item.error ? t(item.error) : t("Failed");
  }
  switch (item.waiting) {
    case "queue":
      return join(t("Queued"), part);
    case "playing":
      return join(t("Waits while something plays"), part);
    case "network":
      return join(t("Waiting for the internet"), part);
    case "storage":
      return join(t("Waiting for the USB stick"), part);
  }
  const speed = item.bytesPerSec > 0 ? `${formatBytes(item.bytesPerSec)}/s` : "";
  return join(item.phaseLabel ? t(item.phaseLabel) : "", part, size, speed);
}

const when = (startMs: number, endMs: number) => {
  const day = new Date(startMs).toLocaleDateString(undefined, { weekday: "short", day: "numeric" });
  return `${day}, ${formatClock(startMs)} – ${formatClock(endMs)}`;
};

/** Everything saved on this TV, what is still coming, and the recordings. */
export function BpDownloads() {
  const t = useBpT();
  const { settings, update } = useSettings();
  const { openPlayer } = useView();
  const { play } = useDownloadActions();
  const dvr = useDvr();
  const downloads = useDownloads();
  const finished = useFinishedRecordings();
  const volumes = useStorageVolumes();
  const offline = useOffline();
  const byChoice = useOfflineByChoice();
  const work = useBpWork((error) => t(error instanceof Error ? error.message : String(error)));
  const [open, setOpen] = useState<Open | null>(null);
  const [doomed, setDoomed] = useState<Doomed | null>(null);
  const [askDirect, setAskDirect] = useState<AskDirect | null>(null);
  const [room, setRoom] = useState<Room | null>(null);

  const videos = downloads.filter((item) => item.kind !== "ebook");
  const queue = videos
    .filter((item) => item.status !== "done")
    .sort((a, b) => a.startedAt - b.startedAt);
  const saved = videos.filter((item) => item.status === "done");
  const running = dvr.sessions.filter((one) => one.state === "recording");
  const failed = dvr.sessions.filter((one) => one.state === "error");

  const place = placeOf(settings.downloadDir, volumes);
  const path = place.volume?.path;
  // Asked again when something was saved or deleted, and now and then while one runs.
  const count = saved.length + finished.length;
  const moving = running.length > 0 || queue.some((item) => item.status === "downloading");
  useEffect(() => {
    if (!path) {
      setRoom(null);
      return;
    }
    let gone = false;
    const look = () => void roomAt(path).then((found) => !gone && setRoom(found));
    look();
    const timer = moving ? setInterval(look, 10_000) : undefined;
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [path, count, moving]);

  const note = place.missing
    ? t("The USB stick is not plugged in.")
    : place.volume && room
      ? `${volumeName(place.volume, t)} · ${t("{size} free", { size: formatBytes(room.usable) })}`
      : undefined;

  // Deleting asks first: the ring then belongs to the question.
  const close = (key: string) => {
    setOpen(null);
    requestAnimationFrame(() => {
      if (!document.querySelector("[data-bp-dialog]")) focusBpKey(key);
    });
  };
  const keyOf = (what: Open) =>
    what.kind === "storage"
      ? "downloads:storage"
      : `downloads:${what.kind}:${what.kind === "finished" ? what.path : what.id}`;

  const watchVideo = (id: string, resume: boolean) =>
    work.run(id, async () => {
      await play(id, resume);
      return null;
    });
  const watchRecording = (one: FinishedRecording) => {
    const file = one.path.slice(one.path.lastIndexOf("/") + 1);
    openPlayer({
      meta: { id: `recording:${one.path}`, type: "movie", name: one.title },
      url: one.path,
      title: one.title,
      subtitle: one.channel,
      notWebReady: true,
      streamRef: { resolvedFilename: file },
    });
  };

  // Going on with a torrent joins the people sharing it. With debrid linked that is asked first;
  // with "Never play without debrid" on, the download itself says why it can't.
  const goOn = (id: string, run: () => Promise<void>) => {
    const hash = downloadTorrentHash(id);
    if (hash && !directAllowedFor(hash) && !neverWithoutDebrid()) {
      setAskDirect({ hash, id, run });
      return;
    }
    void work.run(id, async () => (await run(), null));
  };

  const videoMenu = (item: DownloadItem) => {
    const can = downloadCapabilities(item.id);
    const at = readResumeMs(item.metaId, item.season ?? undefined, item.episode ?? undefined);
    const options = [
      can?.play && at > 0 && { value: "resume-play", label: t("Resume playback") },
      can?.play && { value: "play", label: at > 0 ? t("Play from beginning") : t("Play") },
      can?.pause && { value: "pause", label: t("Pause") },
      can?.resume && { value: "resume", label: t("Resume") },
      can?.retry && { value: "retry", label: t("Try again") },
      can?.cancel && { value: "cancel", label: t("Cancel") },
      can?.delete && { value: "delete", label: t("Delete") },
    ].filter((one): one is { value: string; label: string } => !!one);
    const pick = (value: string) => {
      const { id } = item;
      if (value === "resume-play") void watchVideo(id, true);
      else if (value === "play") void watchVideo(id, false);
      else if (value === "pause") pauseDownload(id);
      else if (value === "cancel") cancelDownload(id);
      else if (value === "resume") goOn(id, () => resumeDownload(id));
      else if (value === "retry") goOn(id, () => retryDownload(id));
      else
        setDoomed({
          title: name(item),
          key: `downloads:video:${id}`,
          run: async () => {
            if (downloadById(id)) await removeDownload(id);
          },
        });
    };
    return { title: name(item), options, pick };
  };

  const menu = (() => {
    if (!open) return null;
    if (open.kind === "video") {
      const item = videos.find((one) => one.id === open.id);
      return item ? videoMenu(item) : null;
    }
    if (open.kind === "recording") {
      const one = dvr.sessions.find((session) => session.id === open.id);
      if (!one) return null;
      const on = one.state === "recording";
      return {
        title: one.programTitle ?? one.channelName,
        options: [{ value: "go", label: on ? t("Stop recording") : t("Remove") }],
        pick: () =>
          on
            ? void work.run(one.id, async () => (await dvr.stop(one.id), null))
            : dvr.dismiss(one.id),
      };
    }
    if (open.kind === "plan") {
      const one = dvr.plans.find((plan) => plan.id === open.id);
      if (!one) return null;
      return {
        title: one.show.programTitle ?? one.show.channelName,
        options: [{ value: "go", label: one.missed ? t("Remove") : t("Cancel recording") }],
        pick: () => void work.run(one.id, async () => (await dvr.unplan(one.id), null)),
      };
    }
    if (open.kind === "finished") {
      const one = finished.find((recording) => recording.path === open.path);
      if (!one) return null;
      return {
        title: one.title,
        options: [
          { value: "play", label: t("Play") },
          { value: "delete", label: t("Delete") },
        ],
        pick: (value: string) =>
          value === "play"
            ? watchRecording(one)
            : setDoomed({
                title: one.title,
                key: `downloads:finished:${one.path}`,
                run: async () => {
                  await dvr.trash(one.path);
                  forgetRecordings([one.path]);
                },
              }),
      };
    }
    return {
      title: t("Save to"),
      options: volumes.map((volume) => ({ value: volume.path, label: volumeName(volume, t) })),
      pick: (value: string) => {
        const volume = volumes.find((one) => one.path === value);
        if (volume) update({ downloadDir: folderOn(volume) });
      },
    };
  })();

  const root = bpRootElement();
  const nothing =
    !videos.length && !finished.length && !dvr.plans.length && !running.length && !failed.length;
  let rows = 0;

  return (
    <>
      <BpRoom title={t("Downloads")} note={note} status={work.status}>
        {(volumes.length > 1 || place.missing) && (
          <BpSetRow
            index={rows++}
            restoreKey="downloads:storage"
            name={t("Save to")}
            value={place.volume ? volumeName(place.volume, t) : t("USB stick")}
            onPress={() => setOpen({ kind: "storage" })}
          />
        )}
        {(byChoice || !offline) && (
          <BpSetRow
            index={rows++}
            restoreKey="downloads:offline"
            name={t("Offline mode")}
            note={t("Shows only what is saved on this TV.")}
            on={byChoice}
            onPress={() => setOfflineByChoice(!byChoice)}
          />
        )}

        {(running.length > 0 || failed.length > 0 || dvr.plans.length > 0) && (
          <p className={HEADING}>{t("Record")}</p>
        )}
        {[...running, ...failed].map((one: DvrSession) => (
          <BpActionRow
            key={one.id}
            index={rows++}
            restoreKey={`downloads:recording:${one.id}`}
            name={one.programTitle ?? one.channelName}
            note={
              one.state === "error"
                ? t(recordProblem(one.error))
                : [one.channelName, formatMinutes(one.elapsedSec), formatBytes(one.bytesWritten)]
                    .filter(Boolean)
                    .join(" · ")
            }
            action={one.state === "error" ? t("Failed") : t("Recording")}
            busy={work.busy === one.id}
            onPress={() => setOpen({ kind: "recording", id: one.id })}
          />
        ))}
        {dvr.plans.map((one: DvrPlan) => (
          <BpActionRow
            key={one.id}
            index={rows++}
            restoreKey={`downloads:plan:${one.id}`}
            name={one.show.programTitle ?? one.show.channelName}
            note={`${one.show.channelName} · ${when(one.startMs, one.endMs)}`}
            action={one.missed ? t("Not recorded") : t("Scheduled")}
            busy={work.busy === one.id}
            onPress={() => setOpen({ kind: "plan", id: one.id })}
          />
        ))}

        {queue.length > 0 && <p className={HEADING}>{t("Downloading")}</p>}
        {queue.map((item) => (
          <BpActionRow
            key={item.id}
            index={rows++}
            restoreKey={`downloads:video:${item.id}`}
            name={name(item)}
            note={progressOf(item, t)}
            action=""
            busy={work.busy === item.id}
            onPress={() => setOpen({ kind: "video", id: item.id })}
          />
        ))}

        {saved.length > 0 && <p className={HEADING}>{t("Saved")}</p>}
        {saved.map((item) => (
          <BpActionRow
            key={item.id}
            index={rows++}
            restoreKey={`downloads:video:${item.id}`}
            name={name(item)}
            note={[item.streamLabel, formatBytes(item.totalBytes ?? item.receivedBytes)]
              .filter(Boolean)
              .join(" · ")}
            action={t("Play")}
            busy={work.busy === item.id}
            onPress={() => setOpen({ kind: "video", id: item.id })}
          />
        ))}

        {finished.length > 0 && <p className={HEADING}>{t("Recordings")}</p>}
        {finished.map((one) => (
          <BpActionRow
            key={one.path}
            index={rows++}
            restoreKey={`downloads:finished:${one.path}`}
            name={one.title}
            note={[
              one.channel,
              when(one.startedAtMs, one.startedAtMs + one.seconds * 1000),
              formatBytes(one.bytes),
            ].join(" · ")}
            action={t("Play")}
            busy={work.busy === one.path}
            onPress={() => setOpen({ kind: "finished", path: one.path })}
          />
        ))}

        {nothing && (
          <BpTextRow index={rows++} restoreKey="downloads:none">
            {t("Nothing is saved on this TV yet.")}
          </BpTextRow>
        )}
      </BpRoom>
      {open &&
        menu &&
        root &&
        createPortal(
          <BpPick
            title={menu.title}
            options={menu.options}
            value={open.kind === "storage" ? (path ?? "") : ""}
            onPick={menu.pick}
            onClose={() => close(keyOf(open))}
          />,
          root,
        )}
      {askDirect &&
        root &&
        createPortal(
          <BpConfirm
            title={t("Download without debrid")}
            body={t("Playing without debrid lets other people sharing this file see your IP address.")}
            cancelLabel={t("Cancel")}
            confirmLabel={t("Resume")}
            onCancel={() => {
              setAskDirect(null);
              requestAnimationFrame(() => focusBpKey(`downloads:video:${askDirect.id}`));
            }}
            onConfirm={() => {
              setAskDirect(null);
              requestAnimationFrame(() => focusBpKey(`downloads:video:${askDirect.id}`));
              agreeToDownload(askDirect.hash);
              void work.run(askDirect.id, async () => (await askDirect.run(), null));
            }}
          />,
          root,
        )}
      {doomed &&
        root &&
        createPortal(
          <BpConfirm
            title={t("Delete")}
            body={doomed.title}
            cancelLabel={t("Keep")}
            confirmLabel={t("Delete")}
            onCancel={() => {
              setDoomed(null);
              requestAnimationFrame(() => focusBpKey(doomed.key));
            }}
            onConfirm={() => {
              setDoomed(null);
              requestAnimationFrame(() => focusBpKey(doomed.key));
              void work.run(doomed.key, async () => {
                await doomed.run();
                return null;
              });
            }}
          />,
          root,
        )}
    </>
  );
}
