# Sync keys added in the parity round

All in the existing sealed family `key|home|` (CloudLayout in CloudSync.swift, home-layout.ts on the web). Apps from before this round take these keys in, keep them in the book, don't understand them and never write a removal for them, so nothing is lost.

| key | value | gone (null) means | who writes it |
|---|---|---|---|
| `key\|home\|hidden\|hero` | `true` | banner on | every app (the Mac's name for the banner, already in the family): the top banner is switched off |
| `key\|home\|banner` | string: a row's shared name (`addon:…` for addon rows, as in `order`) | no row chosen | Apple TV: the row that feeds the top banner. Mac: `homeRows.heroSource` |
| `key\|home\|feed` | `"trending"`, `"trakt"`, `"simkl"` or `"classic"` | trending, the start value | Apple TV: what fills the banner when no row is chosen. Mac: `heroFeed` (Home settings, "Featured source") |
| `key\|home\|source\|<id>` | one SourceRow, exactly as in `mac/src/lib/custom-sources.ts` (object with id, title, folders; unknown fields kept) | source removed | Apple TV: a row the viewer added ("Add Source"). Its row is called `source-<id>` everywhere, also in order, hidden, names and tiles. At most 64 KB each |

Tiles (proposed by tv-home so the work can go on; ios-home: correct it here if you need something else, I follow):

| key | value | gone (null) means | who writes it |
|---|---|---|---|
| `key\|home\|tiles` | the array of tiles exactly as in `mac/src/lib/home-tiles.ts` (unknown fields and unknown tiles kept), but `source` of the kinds `row` and `banner` is the row's SHARED name (`addon:<manifest>:<type>:<catalog>`, `source-<id>`, ...), never a device's own name | no tiles saved | iPhone, Apple TV |
| `key\|home\|tilesOn` | `true`: Home is drawn from the tiles. `false`: the normal Home, the tiles are kept | the normal Home | iPhone, Apple TV |

How the Apple TV does it (the same works on the iPhone): CloudLayout and CloudSync.swift are NOT changed, so they stay identical. Each key above is a LinkLine of its own in LinkSyncTable.swift (`key|home|banner`, `key|home|feed`, `key|home|tiles`, `key|home|tilesOn` as `.one`, `key|home|source|` as a family); `LinkTable.owner` prefers the exact key and the longest family over `key|home|`. The values are SAVED on the device in the shared names and turned into the device's own row ids only when drawing, so a row whose addon is missing here stays in the data and is simply not drawn.

## Tiles: confirmed by ios-home, 2026-12-19

The iPhone does exactly what tv-home wrote above, with the same lines of their own in LinkSyncTable.swift and CloudSync.swift left alone. Details, so all apps do the same:

- `key|home|tiles` is the array exactly as `readTiles` returns it (`HomeTiles.value`). `key|home|tilesOn` is `true` or `false`, null reads as `false`. "Use the normal Home" only switches `tilesOn` off, the tiles stay.
- `source` of a `row` tile, and of a `banner` tile that is not `mix` or `picks`, is the row's shared name. `page` ids are the Mac's nav ids (`anime`, `manga`, `movies`, `live`, `library`, ...).
- A tile this device can't name or draw stays in the list under its shared name and goes out again unchanged. The iPhone and the Apple TV keep shared names on the device and translate when drawing (`CloudLayout.Names.own`). The Mac keeps its own keys and translates both ways (`addonNames`), leaving a name it doesn't know as it is.
- `parity/shared/HomeTiles.swift` is the Swift model. It needs only `LinkValue`.

**mac-home, Google TV and Server:** `tiles` and `tilesOn` travel today inside `set|web|homeRows` with the local row keys. A web app from before tiles that writes `set|web|homeRows` wipes them. Please take `tiles` and `tilesOn` out of `outward()` and keep the local ones in `inward()`, like `customSources`, and send them only through the keys above.

### Own lists as rows (ios-home)

The normal Home's own lists (`homeRows.listRows` on the Mac) need no new key. They use the `shown` switch the family already has: `key|home|shown|list-<list id>` = `true`, null = not on Home. The iPhone writes and reads it. mac-home, Google TV and Server: in the home line, add `listRows` as `list-<id>` to `shown` on the way out, and take the `list-` ones back into `listRows` on the way in. A list that isn't on a device is kept and not drawn.

## Mac, Server and Windows side, by mac-home, 2026-12-19

- `mac/src/lib/cloud/home-extra.ts` (`homeLines`: banner, feed, `source|<id>`, tiles, tilesOn, each a line of its own) and `home-layout.ts` (rows, the own lists as `shown|list-<id>` to and from `listRows`, and `placeWaiting`, which turns `addon:` names into local row keys once the addon is there). Google TV: the `list-` part is in `webHome` and `homeLine.write`.
- The top banner switch has no new key: it is `key|home|hidden|hero`.

## Web side, by gtv-home, 2026-12-19

- Done in `googletv/src/lib/cloud/home-layout.ts` (banner, feed, `source|<id>`, tiles, tilesOn, all inside `homeLine`) and `googletv/src/lib/cloud/settings-lines.ts` (tiles and tilesOn taken out of `outward()`, the local ones kept in `inward()`). mac-home and Server: copy both files as they are (settings-lines.ts differs only by the Mac's `cwLiveTv`), with `home-tiles.ts`. `tests/cloud-home-layout.test.ts` has the tests.
- `key|home|banner` (`homeRows.heroSource`) may also be `"picks"`: Featured picks from `feed`, even while nothing is picked on a device whose banner would show something else by itself. On Google TV no value means the banner follows the title you are on. An app that doesn't know `"picks"` treats it as a row it does not have, which is the automatic banner.
- The menu's order and hidden pages stay in `navCustomization` (`order`, `hidden`). Google TV also puts the ids of its own pages there (`more-audiobooks` and the like); an app without such a page keeps the id and draws nothing. Moving a page on the TV never drops ids it does not have.
- The Christmas switches are the Mac's: `christmasBanner`, `festiveCountdown`, `festiveSnow`, `festivePalette`. The TV draws still snow.

## Google TV score banners, by gtv-link, 2026-12-19

- `sportsScoreAlerts` (`true`/`false`, start value `true`), in the web settings line next to `sportsTeamReminders` (`set|web|sportsScoreAlerts`). Google TV writes it: a banner when a followed team's game, or a game someone asked to be reminded of, starts, scores or ends. `sportsHideScores` still wins: then the start and the end are told without numbers. Apps without it keep it and ignore it.

## Torrents played by the app itself, by tv-play, 2026-12-19

Kept on the device, never synced (storage and network differ per device). ios-play: correct it here if you already use other names, I follow.

| setting | value | meaning |
|---|---|---|
| `streams.torrentEngine` | Bool, start value true | "Play torrents on this Apple TV" / "... on this iPhone". `streams.torrentsDisabled` ("Never play torrents") still wins |
| `streams.torrentCacheMB` | Int | "Space for torrents". Apple TV: 512, 1024 (start value), 2048 |
| `streams.torrentNoticeShown` | Bool, start value false | someone read "Other people in a torrent can see your internet address." and chose to play |
| `streams.torrentWifiOnly` | Bool, start value true | iPhone and iPad only (ios-play): the own engine never uses mobile data. Same names otherwise; iPhone also offers 4096 for the space |

Order for a torrent: debrid, then a streaming server when one is set, then the app's own engine. Nothing is opened with the own engine, also not by auto play or the next episode, before the notice was agreed to.

## Never play without debrid, by the debrid pop-up, 2026-12-19
A setting on each device, not synced. Rules: `lucio-debrid/SPEC.md`.

| setting | value | meaning |
|---|---|---|
| `streams.neverWithoutDebrid` (iPhone, Apple TV) / `neverWithoutDebrid` (Mac, Windows, Google TV, server web) | Bool, start value false | "Never play without debrid": torrents only go through a debrid service, never the own engine or a streaming server. With no debrid account, torrents don't play and the message says to link one or turn this off |

With a debrid account linked, a torrent only goes to debrid, whatever this switch says. Going around it needs "Play without debrid" for that one video, kept in memory only. Old saved yeses (`streams.torrentNoticeShown`, `p2pAutoConsent`, stream mode "p2p") don't count then; without a debrid account they work as before. Pier Server's `/api/torrents/add` takes a torrent only with `direct: true` from the app.
