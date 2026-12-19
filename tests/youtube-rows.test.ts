import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isBorrowedYoutubeLink,
  isYoutubeSound,
  tidyYoutubeRows,
  youtubeIdFrom,
} from "../src/lib/streams/youtube.ts";
import { initialPlayerSnapshot } from "../src/lib/player/bridge.ts";
import { applyStreamLimits, streamLimitsOf } from "../src/lib/streams/limits.ts";
import { withListedVideoId } from "../src/lib/streams/stream-ids.ts";
import { parseStream } from "../src/lib/streams/parser.ts";
import { rankAndPick } from "../src/lib/streams/scoring.ts";
import { applyTrust } from "../src/lib/streams/trust.ts";
import type { ScoredStream, Stream } from "../src/lib/streams/types.ts";
import {
  readYoutubeCaptions,
  readYoutubeInfo,
  youtubeFrameId,
  youtubeFrameUrl,
} from "../src/lib/player/youtube-frame.ts";

const ID = "aqz-KE-bpKQ";
const google = (mime: string) =>
  `https://rr2---sn-x.googlevideo.com/videoplayback?expire=1&itag=773&mime=${encodeURIComponent(mime)}`;

test("reads the video out of a YouTubio id and nothing else", () => {
  assert.equal(youtubeIdFrom(`yt_id:${ID}`), ID);
  assert.equal(youtubeIdFrom(`yt_id:${ID}:1:1`), ID);
  assert.equal(youtubeIdFrom("yt_id:UCxxxxxxxxxxxxxxxxxxxxxx"), null);
  assert.equal(youtubeIdFrom("tt0111161"), null);
});

test("a row that is only sound is never offered as a video", () => {
  assert.equal(isYoutubeSound(google("audio/mp4")), true);
  assert.equal(isYoutubeSound(google("video/mp4")), false);
  assert.equal(isYoutubeSound("https://example.com/a.mp4?mime=audio/mp4"), false);

  const rows = tidyYoutubeRows(
    [
      { name: "YT-DLP Player 640x360", url: google("video/mp4") },
      { name: "YT-DLP Player null", url: google("audio/mp4") },
      { name: "Stremio Player", ytId: ID, description: "Click to watch" },
    ],
    `yt_id:${ID}:1:1`,
  );
  assert.deepEqual(
    rows.map((r) => r.name),
    ["YT-DLP Player 640x360", "Stremio Player"],
  );
  assert.equal(rows[0].ytId, ID);
  assert.equal(rows[1].description, "Plays in Pier");
});

test("a title left with only a sound row gets one Pier plays itself", () => {
  const rows = tidyYoutubeRows([{ name: "null", url: google("audio/mp4") }], `yt_id:${ID}`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].ytId, ID);
  assert.equal(rows[0].url, undefined);
});

test("other add-ons' rows come back untouched", () => {
  const rows = [{ name: "a", url: "https://example.com/a.mkv" }, { infoHash: "ff" }];
  assert.equal(tidyYoutubeRows(rows, "tt1"), rows);
});

test("knows a link that can run out", () => {
  assert.equal(isBorrowedYoutubeLink(google("video/mp4")), true);
  assert.equal(
    isBorrowedYoutubeLink(
      `https://youtubio.example/stream/${encodeURIComponent("https://manifest.googlevideo.com/api/x")}?ranges=1`,
    ),
    true,
  );
  assert.equal(isBorrowedYoutubeLink("https://example.com/stream/1"), false);
});

test("the address of an embedded video leads back to it", () => {
  assert.equal(youtubeFrameId(youtubeFrameUrl(ID)), ID);
  assert.equal(youtubeFrameId(`https://www.youtube.com/watch?v=${ID}`), null);
  assert.equal(youtubeFrameId("http://127.0.0.1:1/stream"), null);
});

test("what YouTube's player says becomes Pier's own state", () => {
  const playing = readYoutubeInfo(initialPlayerSnapshot(), {
    playerState: 1,
    currentTime: 12,
    duration: 600,
    videoLoadedFraction: 0.5,
  });
  assert.equal(playing.status, "playing");
  assert.equal(playing.positionSec, 12);
  assert.equal(playing.bufferedSec, 300);
  assert.equal(playing.firstFrameReady, true);
  assert.equal(readYoutubeInfo(playing, { playerState: 3 }).buffering, true);
  assert.equal(readYoutubeInfo(playing, { playerState: 0 }).status, "ended");
  // A bare clock message must not change what it is doing.
  assert.equal(readYoutubeInfo(playing, { currentTime: 13 }).status, "playing");
});

test("a row YouTube plays is kept whatever it is called", () => {
  const rows = [
    { name: "1080p", ytId: ID },
    { name: "360p", title: "Let's play 2 - Episode 9 (2014)", ytId: ID },
    { name: "Stremio Player", title: "Stremio Player", ytId: ID, description: "Plays in Pier" },
  ].map((row) => parseStream({ ...row, addonId: "yt", addonName: "YouTube" } as Stream));
  for (const kind of ["movie", "series"] as const) {
    const { keep } = applyTrust(rows, {
      kind,
      strict: true,
      expectedTitle: "Big Buck Bunny 3",
      expectedYear: 2008,
      expectedSeason: 1,
      expectedEpisode: 1,
    });
    assert.equal(keep.length, rows.length, kind);
  }

  const scored = rows.map((row) => ({ ...row, score: 1, reasons: [] }) as unknown as ScoredStream);
  const other = { ...scored[0], ytId: undefined, infoHash: "f".repeat(40), resolution: "1080p" };
  const limited = applyStreamLimits(
    { picker: rankAndPick([...scored, other as ScoredStream], [], false, true), rejected: [] },
    { ...streamLimitsOf({}), minQuality: "1080p", maxSizeGb: 2 },
    { activeDebrids: [], preferAac: false, respectAddonOrder: true, episode: false },
  );
  assert.equal(limited.rejected.length, 0);
});

test("YouTube's captions become tracks to pick from", () => {
  const list = [
    { languageCode: "en", languageName: "English", displayName: "English" },
    { languageCode: "en", languageName: "English (auto-generated)", kind: "asr" },
    {},
  ];
  const off = readYoutubeCaptions(list, null);
  assert.deepEqual(
    off.map((track) => [track.label, track.lang, track.selected]),
    [
      ["English", "en", false],
      ["English (auto-generated)", "en", false],
    ],
  );
  assert.notEqual(off[0].id, off[1].id);
  assert.deepEqual(
    readYoutubeCaptions(list, off[1].id).map((track) => track.selected),
    [false, true],
  );
});

test("an episode known only by its numbers is asked for by its add-on's own id", () => {
  const channel = {
    id: "yt_id:UCaaaaaaaaaaaaaaaaaaaaaa",
    addonOrigin: { id: "tube", name: "Tube", base: "https://tube.test" },
    videos: [
      { id: "yt_id:aqz-KE-bpKQ:1:1", season: 1, episode: 1 },
      { id: "yt_id:eRsGyueVLvQ:1:2", season: 1, episode: 2 },
    ],
  } as never;
  assert.equal(
    withListedVideoId(channel, { season: 1, episode: 2 } as never)?.videoId,
    "yt_id:eRsGyueVLvQ:1:2",
  );
  const show = { ...(channel as object), id: "tt0903747" } as never;
  assert.equal(withListedVideoId(show, { season: 1, episode: 2 } as never)?.videoId, undefined);
});
