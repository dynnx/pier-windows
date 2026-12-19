import { windowsTexts } from "../../windows";

// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Apple Music library",
  "music.appleMusic.intro":
    "Browse and play the playlists, songs and albums from the Music app on this Mac. Press Connect, then allow Pier to control Music when macOS asks.",
  "music.appleMusic.audio":
    "Apple Music plays through the Music app, so Pier’s equalizer, crossfade, speakers and downloads do not apply to it.",
  "music.appleMusic.refresh": "Refresh",
  "music.appleMusic.empty":
    "Nothing in your Music library yet. Add songs or playlists in the Music app, then refresh.",
  "music.appleMusic.connecting":
    "Reading your Music library. If macOS asks whether Pier may control Music, choose Allow.",
  "music.appleMusic.missing": "The Music app was not found on this Mac.",
  "music.appleMusic.permission":
    "Pier is not allowed to control Music. Open System Settings, then Privacy & Security, then Automation, turn on Music under Pier, and connect again.",
  "music.appleMusic.unreachable":
    "Pier could not reach the Music app. Open Music, then try again.",
  "music.appleMusic.timeout":
    "The Music app took too long to answer. Check whether it is showing a message, then try again.",
  "music.appleMusic.failed": "The Music app could not do that. Try again.",
  "music.appleMusic.gone": "This song is no longer in your Music library. Refresh Apple Music.",
  "music.appleMusic.notConnected": "Connect Apple Music in Connections first.",
  "music.appleMusic.wontStart":
    "Music did not start this song. Open Music and check that you are signed in, your subscription is active, and the song plays there.",
  "music.appleMusic.outside": "Apple Music plays inside the Music app, so it cannot be used here.",
  "music.appleMusic.row.playlists": "Apple Music playlists",
  "music.appleMusic.row.recent": "Recently added in Apple Music",
  "music.appleMusic.row.favorites": "Apple Music favorites",
  "music.appleMusic.row.albums": "Apple Music albums",
  "music.appleMusic.row.artists": "Apple Music artists",
  "music.appleMusic.row.artist-albums": "Albums",
  "music.cast.appleMusic":
    "Apple Music plays inside the Music app and cannot be sent from Pier. Use AirPlay in Music.",
  "music.appleMusic.appOnly":
    "Pier can show and control what the Apple Music app is playing. Windows does not let it read your library or start songs there. For that, your music has to be in iTunes for Windows.",
  "music.appleMusic.itunesEmpty":
    "iTunes has no songs in it. If you use the Apple Music app, your library moved there, where Pier cannot read it.",
  "music.appleMusic.app.title": "Playing in the Apple Music app",
  "music.appleMusic.app.nothing": "Nothing is playing in the Apple Music app.",
  "music.appleMusic.app.failed": "The Apple Music app did not do that. Try again.",
  "music.appleMusic.app.open": "Open Apple Music",
};

/** iTunes takes the place of the Music app there. */
export const onWindows: Record<string, string> = {
  "music.appleMusic.intro":
    "Browse and play the playlists, songs and albums from iTunes on this PC. Pier opens iTunes to read them.",
  "music.appleMusic.audio":
    "Apple Music plays through iTunes, so Pier’s equalizer, crossfade, speakers and downloads do not apply to it.",
  "music.appleMusic.empty":
    "Nothing in your iTunes library yet. Add songs or playlists in iTunes, then refresh.",
  "music.appleMusic.connecting": "Reading your iTunes library. A big one can take a few minutes.",
  "music.appleMusic.missing":
    "iTunes was not found on this PC. Pier reads and plays your Apple Music library through iTunes for Windows.",
  "music.appleMusic.unreachable": "Pier could not reach iTunes. Open iTunes, then try again.",
  "music.appleMusic.timeout":
    "iTunes took too long to answer. Check whether it is showing a message, then try again.",
  "music.appleMusic.failed": "iTunes could not do that. Try again.",
  "music.appleMusic.gone": "This song is no longer in your iTunes library. Refresh Apple Music.",
  "music.appleMusic.wontStart":
    "iTunes did not start this song. Open iTunes and check that you are signed in, your subscription is active, and the song plays there.",
  "music.appleMusic.outside": "Apple Music plays inside iTunes, so it cannot be used here.",
  "music.cast.appleMusic":
    "Apple Music plays inside iTunes and cannot be sent from Pier. Use AirPlay in iTunes.",
};

export default { ...appleMusic, ...windowsTexts(onWindows) };
