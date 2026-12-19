import { windowsTexts } from "../../windows";

// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Apple Music-Mediathek",
  "music.appleMusic.intro":
    "Durchsuche und spiele die Playlists, Titel und Alben aus der App „Musik“ auf diesem Mac. Klicke auf „Verbinden“ und erlaube Pier die Steuerung von „Musik“, wenn macOS danach fragt.",
  "music.appleMusic.audio":
    "Apple Music läuft über die App „Musik“. Equalizer, Überblendung, Lautsprecher und Downloads von Pier gelten dafür nicht.",
  "music.appleMusic.refresh": "Aktualisieren",
  "music.appleMusic.empty":
    "Deine Mediathek ist noch leer. Füge in der App „Musik“ Titel oder Playlists hinzu und aktualisiere dann.",
  "music.appleMusic.connecting":
    "Deine Mediathek wird gelesen. Wenn macOS fragt, ob Pier „Musik“ steuern darf, wähle „Erlauben“.",
  "music.appleMusic.missing": "Die App „Musik“ wurde auf diesem Mac nicht gefunden.",
  "music.appleMusic.permission":
    "Pier darf „Musik“ nicht steuern. Öffne Systemeinstellungen, dann Datenschutz & Sicherheit, dann Automation, aktiviere „Musik“ unter Pier und verbinde erneut.",
  "music.appleMusic.unreachable":
    "Pier konnte die App „Musik“ nicht erreichen. Öffne „Musik“ und versuche es erneut.",
  "music.appleMusic.timeout":
    "Die App „Musik“ hat zu lange nicht geantwortet. Prüfe, ob sie eine Meldung anzeigt, und versuche es erneut.",
  "music.appleMusic.failed": "Die App „Musik“ konnte das nicht ausführen. Versuche es erneut.",
  "music.appleMusic.gone":
    "Dieser Titel ist nicht mehr in deiner Mediathek. Aktualisiere Apple Music.",
  "music.appleMusic.notConnected": "Verbinde Apple Music zuerst unter Verbindungen.",
  "music.appleMusic.wontStart":
    "„Musik“ hat diesen Titel nicht gestartet. Öffne „Musik“ und prüfe, ob du angemeldet bist, dein Abo aktiv ist und der Titel dort läuft.",
  "music.appleMusic.outside":
    "Apple Music läuft in der App „Musik“ und kann hier nicht verwendet werden.",
  "music.appleMusic.row.playlists": "Apple Music-Playlists",
  "music.appleMusic.row.recent": "Zuletzt in Apple Music hinzugefügt",
  "music.appleMusic.row.favorites": "Apple Music-Favoriten",
  "music.appleMusic.row.albums": "Apple Music-Alben",
  "music.appleMusic.row.artists": "Apple Music-Künstler",
  "music.appleMusic.row.artist-albums": "Alben",
  "music.cast.appleMusic":
    "Apple Music läuft in der App „Musik“ und kann nicht aus Pier gesendet werden. Nutze AirPlay in „Musik“.",
  "music.appleMusic.appOnly":
    "Pier kann anzeigen und steuern, was die Apple Music-App spielt. Windows erlaubt es nicht, dort deine Mediathek zu lesen oder Titel zu starten. Dafür muss deine Musik in iTunes für Windows sein.",
  "music.appleMusic.itunesEmpty":
    "iTunes enthält keine Titel. Wenn du die Apple Music-App nutzt, liegt deine Mediathek jetzt dort, und Pier kann sie nicht lesen.",
  "music.appleMusic.app.title": "Läuft in der Apple Music-App",
  "music.appleMusic.app.nothing": "In der Apple Music-App läuft gerade nichts.",
  "music.appleMusic.app.failed":
    "Die Apple Music-App hat das nicht ausgeführt. Versuche es erneut.",
  "music.appleMusic.app.open": "Apple Music öffnen",
};

/** iTunes takes the place of the Music app there. */
export const onWindows: Record<string, string> = {
  "music.appleMusic.intro":
    "Durchsuche und spiele die Playlists, Titel und Alben aus iTunes auf diesem PC. Pier öffnet iTunes, um sie zu lesen.",
  "music.appleMusic.audio":
    "Apple Music läuft über iTunes. Equalizer, Überblendung, Lautsprecher und Downloads von Pier gelten dafür nicht.",
  "music.appleMusic.empty":
    "Deine iTunes-Mediathek ist noch leer. Füge in iTunes Titel oder Playlists hinzu und aktualisiere dann.",
  "music.appleMusic.connecting":
    "Deine iTunes-Mediathek wird gelesen. Bei einer großen kann das einige Minuten dauern.",
  "music.appleMusic.missing":
    "iTunes wurde auf diesem PC nicht gefunden. Pier liest und spielt deine Apple Music-Mediathek über iTunes für Windows.",
  "music.appleMusic.unreachable":
    "Pier konnte iTunes nicht erreichen. Öffne iTunes und versuche es erneut.",
  "music.appleMusic.timeout":
    "iTunes hat zu lange nicht geantwortet. Prüfe, ob es eine Meldung anzeigt, und versuche es erneut.",
  "music.appleMusic.failed": "iTunes konnte das nicht ausführen. Versuche es erneut.",
  "music.appleMusic.gone":
    "Dieser Titel ist nicht mehr in deiner iTunes-Mediathek. Aktualisiere Apple Music.",
  "music.appleMusic.wontStart":
    "iTunes hat diesen Titel nicht gestartet. Öffne iTunes und prüfe, ob du angemeldet bist, dein Abo aktiv ist und der Titel dort läuft.",
  "music.appleMusic.outside": "Apple Music läuft in iTunes und kann hier nicht verwendet werden.",
  "music.cast.appleMusic":
    "Apple Music läuft in iTunes und kann nicht aus Pier gesendet werden. Nutze AirPlay in iTunes.",
};

export default { ...appleMusic, ...windowsTexts(onWindows) };
