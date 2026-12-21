import { isAndroidTv, isWindowsDesktop } from "@/lib/platform";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Smartphone } from "lucide-react";
import {
  getBigPictureState,
  goBigPictureTab,
  popBigPicture,
  pushBigPicture,
} from "@/lib/big-picture";
import { getMangaReading } from "@/lib/manga-reading-state";
import { loadInstalledPlugins } from "@/lib/manga/plugins";
import { getPlaybackPosition } from "@/lib/player/playback-clock";
import { useProfiles } from "@/lib/profiles";
import { readRemotePlayback } from "@/lib/remote/session";
import { useSettings } from "@/lib/settings";
import { SFX } from "@/lib/sfx";
import { activeSegment } from "@/lib/skip-intro";
import { readSkipSegments } from "@/lib/skip-intro/segment-store";
import { readTyping, typeText, type LinkControl } from "@/lib/tv-link/control";
import {
  addLinkDevice,
  findLinkDevice,
  linkEnabled,
  linkId,
  linkPort,
  setLinkPort,
  subscribeLinkDevices,
} from "@/lib/tv-link/devices";
import {
  BODY_TAKEN_BY_SERVER,
  placeManga,
  syncManga,
  type MangaShelf,
} from "@/lib/tv-link/manga";
import { LinkMonitor } from "@/lib/tv-link/monitor";
import { LinkPairing, type LinkCode } from "@/lib/tv-link/pairing";
import { installFromPhone, loadForPhone, type SentExtensions } from "@/lib/tv-link/phone-extensions";
import {
  linkAvailable,
  linkName,
  linkOnDesktop,
  linkOnServer,
  startLink,
  tellDevice,
} from "@/lib/tv-link/port";
import { steadySleep } from "@/lib/server/phone-remote";
import { desktopControl, openListing } from "@/lib/tv-link/desktop";
import { createLinkRouter, type LinkGate, type LinkOpen } from "@/lib/tv-link/router";
import { linkIdentity } from "@/lib/tv-link/vault";
import { holdSite } from "@/lib/video-sites/waiting";
import { useView } from "@/lib/view";
import { useBpT } from "../bp-i18n";
import { useBpStudio } from "../studio";
import { useSharedLinkSync, useSharedMangaShelf } from "./sync-host";
import type { LinkSync } from "./use-link-sync";
import { BP_NOTHING_TO_PLAY } from "../bp-stream-dialogs";

const OPEN_WAIT_MS = 45_000;
const NOTICE_MS = 5_000;

/**
 * Harbor on an iPhone as the remote of this television or computer, the way it works with an
 * Apple TV. Draws nothing but the pairing code.
 */
export function PhoneLink() {
  const enabled = useSyncExternalStore(subscribeLinkDevices, linkEnabled, linkEnabled);
  const sync = useSharedLinkSync();
  const shelf = useSharedMangaShelf();
  return (linkAvailable() || linkOnServer()) && enabled && sync && shelf ? (
    <BpPhoneLinkHost sync={sync} shelf={shelf} />
  ) : null;
}

function BpPhoneLinkHost({ sync, shelf }: { sync: LinkSync; shelf: MangaShelf }) {
  const t = useBpT();
  const studio = useBpStudio();
  const { activeId, activeProfile, pickerOpen } = useProfiles();
  const { exitPlayer: leavePlayer, exitPlayback, openManga: showManga } = useView();
  // In a browser the source list would start the same video again, so stopping
  // closes it too, as the player's own Back button does.
  const exitPlayer = linkOnServer() ? exitPlayback : leavePlayer;
  const { settings, update } = useSettings();
  const [code, setCode] = useState<LinkCode | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const gate: LinkGate =
    activeId == null || pickerOpen ? "profile" : activeProfile?.kid ? "kids" : "open";
  const live = useRef({ gate, exitPlayer, showManga, activeId, settings, update, t });
  live.current = { gate, exitPlayer, showManga, activeId, settings, update, t };

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(id);
  }, [notice]);

  useEffect(() => {
    let opening = 0;
    const browser = linkOnServer();
    const desktop = linkOnDesktop() || browser;
    const place = browser ? "computer" : desktop ? (isWindowsDesktop() ? "PC" : "Mac") : "TV";
    const clock = browser ? steadySleep() : null;
    const nothingStarted = `Nothing started on the ${place}. Pick a source there.`;
    void loadInstalledPlugins().catch(() => {});
    void loadForPhone();

    const monitor = new LinkMonitor({
      binding: readRemotePlayback,
      position: getPlaybackPosition,
      skip: () => activeSegment(readSkipSegments(), getPlaybackPosition()),
      stop: () => live.current.exitPlayer(),
      typing: readTyping,
      kind: browser ? "browser" : desktop ? "mac" : "googletv",
    });
    const showCode = (next: LinkCode | null) => {
      if (next) SFX.open();
      setCode(next);
    };
    const paired = (name: string) =>
      setNotice(live.current.t("{name} can now control Pier", { name }));
    const pairing = new LinkPairing({
      show: showCode,
      add: (id, name, key) => {
        const { gate, activeId } = live.current;
        return addLinkDevice(id, name, {
          ...(gate === "open" && activeId ? { profile: activeId } : {}),
          ...(key ? { key } : {}),
        });
      },
      key: async () => (await linkIdentity()).publicKey,
      paired,
    });

    /** Waits for what the phone sent to be on screen; `ready` says when it is. */
    const follow = (ready: () => boolean, failure: string) => {
      window.clearInterval(opening);
      const until = Date.now() + OPEN_WAIT_MS;
      opening = window.setInterval(() => {
        const done = ready();
        if (!done && Date.now() < until) return;
        window.clearInterval(opening);
        monitor.finishOpening(done ? null : failure);
      }, 300);
    };

    const nothing = () => {
      if (!monitor.isOpening()) return;
      window.clearInterval(opening);
      monitor.finishOpening(nothingStarted);
    };
    window.addEventListener(BP_NOTHING_TO_PLAY, nothing);

    const open = (request: LinkOpen) => {
      monitor.setOpening({ title: request.title, poster: request.poster });
      const last = readRemotePlayback()?.src ?? null;
      live.current.exitPlayer();
      window.setTimeout(() => {
        window.dispatchEvent(
          new CustomEvent("harbor:remote-open", {
            detail: {
              action: "playMeta",
              metaId: request.id,
              metaType: request.type,
              name: request.title,
              poster: request.poster ?? undefined,
              season: request.season ?? undefined,
              episode: request.episode ?? undefined,
            },
          }),
        );
      }, 60);
      let seek = request.position;
      follow(() => {
        const now = readRemotePlayback();
        if (!now?.src || now.src === last) return false;
        if (seek === null) return true;
        // The phone knows where it was left; the television may not.
        if (now.snap.status !== "playing" && now.snap.status !== "paused") return false;
        if (seek < now.snap.durationSec - 30 && Math.abs(getPlaybackPosition() - seek) > 20) {
          if (now.room) now.room.seekTo(seek);
          else now.bridge?.seek(seek);
        }
        seek = null;
        return true;
      }, nothingStarted);
    };

    /** Whoever sends manga here wants to read it here. */
    const wantManga = () => {
      if (!live.current.settings.mangaEnabled) live.current.update({ mangaEnabled: true });
    };

    const openManga = (body: Record<string, unknown>): boolean => {
      const listing = placeManga(body, shelf);
      if (!listing) return false;
      wantManga();
      const failure = `No source on the ${place} has “${listing.title}”.`;
      const chapter = typeof body.label === "string" ? body.label.trim().slice(0, 80) : "";
      const missing = () => {
        if (!monitor.isOpening()) return;
        window.clearInterval(opening);
        monitor.finishOpening(
          chapter ? `No source on the ${place} has ${chapter} of “${listing.title}”.` : failure,
        );
      };
      monitor.setOpening({ title: listing.title, poster: listing.cover ?? null });
      live.current.exitPlayer();
      const last = getMangaReading();
      window.setTimeout(() => {
        const { active, stack } = getBigPictureState();
        if (desktop && !active) {
          const { activeId: profile, showManga: show } = live.current;
          if (!openListing(listing, profile ?? "default", show, missing)) missing();
          return;
        }
        const top = stack[stack.length - 1];
        // The same page on top would stay as it is instead of opening the chapter.
        if (top?.kind === "manga-title" && top.listing.key === listing.key) popBigPicture();
        window.setTimeout(() => pushBigPicture({ kind: "manga-title", listing, resume: true }), 60);
      }, 60);
      follow(() => {
        const now = getMangaReading();
        return now !== null && now !== last;
      }, failure);
      return true;
    };

    const install = async (sent: SentExtensions) => {
      // PARITY-DRIFT: the Google TV app holds video sites from the phone for a yes; the Mac installs what came
      if (!isAndroidTv()) {
        const answer = await installFromPhone(sent, place);
        if (sent.urls.length > 0 && answer.added.length > 0) wantManga();
        return answer;
      }
      // A site says what it may contact, so the person at this TV is asked first.
      const sites = sent.addons.filter((one) => one.format === "grayjay");
      const waiting = sites.filter((one) => holdSite(one.url, one.name)).map((one) => one.name);
      const answer = await installFromPhone(
        { ...sent, addons: sent.addons.filter((one) => !sites.includes(one)) },
        place,
      );
      for (const one of sites)
        if (!waiting.includes(one.name))
          answer.failed.push({ url: one.url, id: one.id, message: "That isn't a web address." });
      if (sent.urls.length > 0 && answer.added.length > 0) wantManga();
      if (waiting.length > 0)
        setNotice(
          live.current.t("Your phone sent {names}. Look at it in Video sites.", {
            names: waiting.join(", "),
          }),
        );
      return { ...answer, waiting };
    };

    const television: Omit<LinkControl, "type"> = {
      press: (key) => tellDevice({ c: "key", key }),
      page: goBigPictureTab,
      volume: (step) => tellDevice({ c: "volume", step }),
      // Down leaves the field from where the ring is; a blur first would lose its place.
      done: () => tellDevice({ c: "key", key: "down" }),
    };
    const device = desktop ? desktopControl : television;
    const control: LinkControl = {
      ...device,
      page: (page) => {
        // Nobody has said whose pages these are yet.
        if (live.current.gate === "profile") return;
        live.current.exitPlayer();
        window.setTimeout(() => device.page(page), 60);
      },
      type: typeText,
    };

    const router = createLinkRouter({
      info: () => ({ id: linkId(), name: linkName() }),
      place,
      ...(clock ? { sleep: clock.sleep } : {}),
      pairing,
      device: findLinkDevice,
      monitor,
      control,
      gate: () => live.current.gate,
      open,
      sync: sync.answer,
      vault: sync.vault,
      manga: {
        sync: (body) =>
          syncManga(body, shelf, Date.now(), browser ? BODY_TAKEN_BY_SERVER : undefined),
        open: openManga,
        install,
      },
    });
    const stop = startLink({
      id: linkId(),
      port: linkPort(),
      onPort: setLinkPort,
      route: router.route,
      // Pier Server makes and checks the code itself.
      onCode: showCode,
      onPaired: paired,
    });
    return () => {
      window.removeEventListener(BP_NOTHING_TO_PLAY, nothing);
      window.clearInterval(opening);
      router.stop();
      pairing.end();
      stop();
      clock?.stop();
    };
  }, [shelf, sync]);

  if (!code && !notice) return null;
  return createPortal(
    <div
      role="status"
      className={`pointer-events-none fixed end-[5vw] top-[6vh] z-[1500] flex items-center gap-[clamp(14px,1.4vw,26px)] bg-elevated px-[clamp(20px,2vw,38px)] py-[clamp(14px,2vh,28px)] text-ink ${
        studio
          ? "rounded-[16px]"
          : "rounded-[clamp(14px,1.6vh,22px)] shadow-[0_24px_70px_-20px_rgba(0,0,0,0.9)]"
      }`}
    >
      <Smartphone
        className="h-[clamp(28px,4vh,46px)] w-[clamp(28px,4vh,46px)] shrink-0"
        strokeWidth={1.8}
      />
      {code ? (
        <span className="flex flex-col gap-[4px]">
          <span className="text-[clamp(14px,1.9vh,22px)] font-semibold text-ink-muted">
            {t("Type this code on {name}", { name: code.device })}
          </span>
          <span
            className={`leading-none tabular-nums ${
              studio
                ? "text-[clamp(34px,5.6vh,64px)] font-semibold tracking-[0.08em]"
                : "font-mono text-[clamp(38px,6.4vh,76px)] font-bold tracking-[0.18em]"
            }`}
          >
            {code.code}
          </span>
        </span>
      ) : (
        <span className="text-[clamp(16px,2.2vh,26px)] font-semibold">{notice}</span>
      )}
    </div>,
    document.body,
  );
}
