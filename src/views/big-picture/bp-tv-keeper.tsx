import { useEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { keepRunning, onToolsChange, shrinkOnHome } from "@/lib/android-tv/tools";
import { useAuth } from "@/lib/auth";
import {
  markSubtitlesTried,
  startDownloadQueue,
  storageChanged,
  useDownloads,
} from "@/lib/download/downloads-store";
import { keepSubtitles } from "@/lib/download/keep-subtitles";
import { useDvr } from "@/lib/dvr/provider";
import { hydrateDownloadProgress, useMangaDownloadGroups } from "@/lib/manga-downloads";
import { useOffline } from "@/lib/offline-mode";
import { isAndroidTv } from "@/lib/platform";
import { useSettings } from "@/lib/settings";
import { useBpT } from "./bp-i18n";

/** A show this close keeps Pier awake, so its recording starts on time. */
const SOON_MS = 3 * 60 * 60_000;

/** Keeps downloads and recordings going, whatever page is open. Shows nothing. */
export function BpTvKeeper({ playing }: { playing: boolean }) {
  return isAndroidTv() && isTauri() ? <Keeper playing={playing} /> : null;
}

function Keeper({ playing }: { playing: boolean }) {
  const t = useBpT();
  const { settings } = useSettings();
  const { authKey } = useAuth();
  const { sessions, plans } = useDvr();
  const downloads = useDownloads();
  const manga = useMangaDownloadGroups();
  const offline = useOffline();

  useEffect(() => {
    hydrateDownloadProgress();
    const off = onToolsChange(storageChanged);
    const stop = startDownloadQueue();
    return () => {
      off();
      stop();
    };
  }, []);

  // The slow storage of a TV can't take a download and a film at once.
  useEffect(() => {
    void invoke("download_hold", { on: playing }).catch(() => {});
  }, [playing]);

  useEffect(() => shrinkOnHome(settings.pipOnHome), [settings.pipOnHome]);

  const [now, setNow] = useState(() => Date.now());
  const planned = plans.some((plan) => !plan.missed);
  useEffect(() => {
    setNow(Date.now());
    if (!planned) return;
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [planned]);

  const recording = sessions.some((one) => one.state === "recording");
  const saving =
    downloads.some(
      (one) => one.status === "downloading" && one.waiting !== "storage" && one.kind !== "ebook",
    ) ||
    manga.some((group) => group.chapters.some((chapter) => chapter.rec?.status === "downloading"));
  const soon = plans.some((plan) => !plan.missed && plan.startMs - now < SOON_MS);
  const text = recording
    ? t("Recording")
    : saving
      ? t("Downloading")
      : soon
        ? t("Scheduled")
        : null;
  useEffect(() => keepRunning(text), [text]);

  const inputs = useRef({ settings, authKey });
  inputs.current = { settings, authKey };
  const busy = useRef(false);
  const [turn, setTurn] = useState(0);
  const bare = downloads.find(
    (one) => one.status === "done" && one.kind !== "ebook" && !one.subtitlesTried,
  );
  const bareId = bare?.id;
  useEffect(() => {
    if (!bareId || offline || playing || busy.current) return;
    const item = bare;
    if (!item) return;
    busy.current = true;
    void keepSubtitles(item, inputs.current.settings, inputs.current.authKey)
      .catch(() => 0)
      .finally(() => {
        busy.current = false;
        markSubtitlesTried(item.id);
        setTurn((n) => n + 1);
      });
    // `bare` changes whenever any download reports progress; its id is what counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bareId, offline, playing, turn]);

  return null;
}
