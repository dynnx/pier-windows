// Pier draws subtitles over the video, and a small window only takes the video along. In the window
// Pier makes itself they are drawn again. In the browser's own window they are handed over as a
// caption track, which Safari draws there. Chrome doesn't, and it only has that window over plain http.
import type { PlayerSnapshot } from "../bridge";

/** The small window opened, and can't show the subtitle that is on. */
export const PIP_NO_CAPTIONS_EVENT = "harbor:pip-no-captions";

export type Listen = (listener: (snap: PlayerSnapshot) => void) => () => void;

type PresentationVideo = HTMLVideoElement & { webkitPresentationMode?: string };

export function plainCaption(snap: Pick<PlayerSnapshot, "subText" | "secondarySubText">): string {
  return [snap.subText, snap.secondarySubText]
    .map((text) => (text ?? "").replace(/<[^>]+>|\{\\[^}]*\}/g, "").trim())
    .filter(Boolean)
    .join("\n");
}

export function drawsCaptionTracks(agent = navigator.userAgent): boolean {
  return /Safari/.test(agent) && !/Chrome|Chromium|CriOS|Android/.test(agent);
}

/** The line on screen as a caption track, only while the browser's own small window is open. */
export function mirrorCaption(video: HTMLVideoElement, listen: Listen): void {
  if (!drawsCaptionTracks()) return;
  let track: TextTrack | null = null;
  let shown = "";
  let stop: (() => void) | null = null;

  const clear = () => {
    for (const cue of [...(track?.cues ?? [])]) track?.removeCue(cue);
  };
  const show = (snap: PlayerSnapshot) => {
    const text = plainCaption(snap);
    if (!track || text === shown) return;
    shown = text;
    clear();
    if (text) track.addCue(new VTTCue(Math.max(0, video.currentTime - 0.1), video.currentTime + 30, text));
  };
  const open = () => {
    if (stop) return;
    track ??= video.addTextTrack("captions", "Pier");
    track.mode = "showing";
    shown = "";
    stop = listen(show);
  };
  const close = () => {
    stop?.();
    stop = null;
    clear();
    if (track) track.mode = "disabled";
  };
  video.addEventListener("enterpictureinpicture", open);
  video.addEventListener("leavepictureinpicture", close);
  video.addEventListener("webkitpresentationmodechanged", () => {
    if ((video as PresentationVideo).webkitPresentationMode === "picture-in-picture") open();
    else close();
  });
}
