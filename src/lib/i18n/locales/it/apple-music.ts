import { windowsTexts } from "../../windows";

// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Libreria di Apple Music",
  "music.appleMusic.intro":
    "Sfoglia e riproduci playlist, brani e album dell’app Musica su questo Mac. Premi Connetti, poi consenti a Pier di controllare Musica quando macOS lo chiede.",
  "music.appleMusic.audio":
    "Apple Music suona tramite l’app Musica, quindi equalizzatore, dissolvenza, altoparlanti e download di Pier non si applicano.",
  "music.appleMusic.refresh": "Aggiorna",
  "music.appleMusic.empty":
    "La tua libreria è ancora vuota. Aggiungi brani o playlist nell’app Musica, poi aggiorna.",
  "music.appleMusic.connecting":
    "Lettura della libreria di Musica. Se macOS chiede se Pier può controllare Musica, scegli Consenti.",
  "music.appleMusic.missing": "L’app Musica non è stata trovata su questo Mac.",
  "music.appleMusic.permission":
    "Pier non è autorizzato a controllare Musica. Apri Impostazioni di Sistema, Privacy e sicurezza, Automazione, attiva Musica sotto Pier e riconnetti.",
  "music.appleMusic.unreachable":
    "Pier non è riuscito a raggiungere l’app Musica. Apri Musica e riprova.",
  "music.appleMusic.timeout":
    "L’app Musica ha impiegato troppo tempo a rispondere. Controlla se mostra un messaggio, poi riprova.",
  "music.appleMusic.failed": "L’app Musica non è riuscita a farlo. Riprova.",
  "music.appleMusic.gone": "Questo brano non è più nella tua libreria. Aggiorna Apple Music.",
  "music.appleMusic.notConnected": "Connetti prima Apple Music in Connessioni.",
  "music.appleMusic.wontStart":
    "Musica non ha avviato questo brano. Apri Musica e controlla di aver effettuato l’accesso, che l’abbonamento sia attivo e che il brano si senta lì.",
  "music.appleMusic.outside":
    "Apple Music suona all’interno dell’app Musica, quindi non può essere usato qui.",
  "music.appleMusic.row.playlists": "Playlist di Apple Music",
  "music.appleMusic.row.recent": "Aggiunti di recente in Apple Music",
  "music.appleMusic.row.favorites": "Preferiti di Apple Music",
  "music.appleMusic.row.albums": "Album di Apple Music",
  "music.appleMusic.row.artists": "Artisti di Apple Music",
  "music.appleMusic.row.artist-albums": "Album",
  "music.cast.appleMusic":
    "Apple Music suona all’interno dell’app Musica e non può essere inviato da Pier. Usa AirPlay in Musica.",
  "music.appleMusic.appOnly":
    "Pier può mostrare e controllare ciò che riproduce l’app Apple Music. Windows non gli permette di leggere la tua libreria o avviare brani lì. Per questo la tua musica deve essere in iTunes per Windows.",
  "music.appleMusic.itunesEmpty":
    "iTunes non contiene brani. Se usi l’app Apple Music, la tua libreria è stata spostata lì e Pier non può leggerla.",
  "music.appleMusic.app.title": "In riproduzione nell’app Apple Music",
  "music.appleMusic.app.nothing": "Nessuna riproduzione nell’app Apple Music.",
  "music.appleMusic.app.failed": "L’app Apple Music non l’ha fatto. Riprova.",
  "music.appleMusic.app.open": "Apri Apple Music",
};

/** iTunes takes the place of the Music app there. */
export const onWindows: Record<string, string> = {
  "music.appleMusic.intro":
    "Sfoglia e ascolta playlist, brani e album di iTunes su questo PC. Pier apre iTunes per leggerli.",
  "music.appleMusic.audio":
    "Apple Music suona tramite iTunes, quindi equalizzatore, dissolvenza, altoparlanti e download di Pier non si applicano.",
  "music.appleMusic.empty":
    "La tua libreria di iTunes è ancora vuota. Aggiungi brani o playlist in iTunes, poi aggiorna.",
  "music.appleMusic.connecting":
    "Lettura della tua libreria di iTunes. Se è grande, può richiedere qualche minuto.",
  "music.appleMusic.missing":
    "iTunes non è stato trovato su questo PC. Pier legge e riproduce la tua libreria di Apple Music con iTunes per Windows.",
  "music.appleMusic.unreachable":
    "Pier non è riuscito a raggiungere iTunes. Apri iTunes e riprova.",
  "music.appleMusic.timeout":
    "iTunes ha impiegato troppo tempo a rispondere. Controlla se mostra un messaggio e riprova.",
  "music.appleMusic.failed": "iTunes non è riuscito a farlo. Riprova.",
  "music.appleMusic.gone":
    "Questo brano non è più nella tua libreria di iTunes. Aggiorna Apple Music.",
  "music.appleMusic.wontStart":
    "iTunes non ha avviato questo brano. Apri iTunes e controlla di aver effettuato l’accesso, che l’abbonamento sia attivo e che il brano si riproduca lì.",
  "music.appleMusic.outside":
    "Apple Music suona all’interno di iTunes, quindi non può essere usato qui.",
  "music.cast.appleMusic":
    "Apple Music suona all’interno di iTunes e non può essere inviato da Pier. Usa AirPlay in iTunes.",
};

export default { ...appleMusic, ...windowsTexts(onWindows) };
