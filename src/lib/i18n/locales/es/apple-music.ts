import { windowsTexts } from "../../windows";

// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Biblioteca de Apple Music",
  "music.appleMusic.intro":
    "Explora y reproduce las listas, canciones y álbumes de la app Música de este Mac. Pulsa Conectar y permite que Pier controle Música cuando macOS lo pregunte.",
  "music.appleMusic.audio":
    "Apple Music suena a través de la app Música, así que el ecualizador, el fundido, los altavoces y las descargas de Pier no se le aplican.",
  "music.appleMusic.refresh": "Actualizar",
  "music.appleMusic.empty":
    "Aún no hay nada en tu biblioteca. Añade canciones o listas en la app Música y actualiza.",
  "music.appleMusic.connecting":
    "Leyendo tu biblioteca de Música. Si macOS pregunta si Pier puede controlar Música, elige Permitir.",
  "music.appleMusic.missing": "No se encontró la app Música en este Mac.",
  "music.appleMusic.permission":
    "Pier no tiene permiso para controlar Música. Abre Ajustes del Sistema, Privacidad y seguridad, Automatización, activa Música en Pier y vuelve a conectar.",
  "music.appleMusic.unreachable":
    "Pier no pudo comunicarse con la app Música. Abre Música e inténtalo de nuevo.",
  "music.appleMusic.timeout":
    "La app Música tardó demasiado en responder. Comprueba si muestra algún mensaje e inténtalo de nuevo.",
  "music.appleMusic.failed": "La app Música no pudo hacerlo. Inténtalo de nuevo.",
  "music.appleMusic.gone": "Esta canción ya no está en tu biblioteca. Actualiza Apple Music.",
  "music.appleMusic.notConnected": "Conecta primero Apple Music en Conexiones.",
  "music.appleMusic.wontStart":
    "Música no inició esta canción. Abre Música y comprueba que has iniciado sesión, que tu suscripción está activa y que la canción suena allí.",
  "music.appleMusic.outside":
    "Apple Music suena dentro de la app Música, así que no se puede usar aquí.",
  "music.appleMusic.row.playlists": "Listas de Apple Music",
  "music.appleMusic.row.recent": "Añadido recientemente en Apple Music",
  "music.appleMusic.row.favorites": "Favoritos de Apple Music",
  "music.appleMusic.row.albums": "Álbumes de Apple Music",
  "music.appleMusic.row.artists": "Artistas de Apple Music",
  "music.appleMusic.row.artist-albums": "Álbumes",
  "music.cast.appleMusic":
    "Apple Music suena dentro de la app Música y no se puede enviar desde Pier. Usa AirPlay en Música.",
  "music.appleMusic.appOnly":
    "Pier puede mostrar y controlar lo que suena en la app Apple Music. Windows no le deja leer tu biblioteca ni iniciar canciones allí. Para eso, tu música debe estar en iTunes para Windows.",
  "music.appleMusic.itunesEmpty":
    "iTunes no tiene canciones. Si usas la app Apple Music, tu biblioteca se movió allí y Pier no puede leerla.",
  "music.appleMusic.app.title": "Sonando en la app Apple Music",
  "music.appleMusic.app.nothing": "No suena nada en la app Apple Music.",
  "music.appleMusic.app.failed": "La app Apple Music no lo hizo. Inténtalo de nuevo.",
  "music.appleMusic.app.open": "Abrir Apple Music",
};

/** iTunes takes the place of the Music app there. */
export const onWindows: Record<string, string> = {
  "music.appleMusic.intro":
    "Explora y reproduce las playlists, canciones y álbumes de iTunes en este PC. Pier abre iTunes para leerlos.",
  "music.appleMusic.audio":
    "Apple Music suena a través de iTunes, así que el ecualizador, el fundido, los altavoces y las descargas de Pier no se aplican.",
  "music.appleMusic.empty":
    "Aún no hay nada en tu biblioteca de iTunes. Añade canciones o playlists en iTunes y actualiza.",
  "music.appleMusic.connecting":
    "Leyendo tu biblioteca de iTunes. Si es grande, puede tardar unos minutos.",
  "music.appleMusic.missing":
    "No se encontró iTunes en este PC. Pier lee y reproduce tu biblioteca de Apple Music mediante iTunes para Windows.",
  "music.appleMusic.unreachable":
    "Pier no pudo conectar con iTunes. Abre iTunes e inténtalo de nuevo.",
  "music.appleMusic.timeout":
    "iTunes tardó demasiado en responder. Comprueba si muestra un mensaje e inténtalo de nuevo.",
  "music.appleMusic.failed": "iTunes no pudo hacerlo. Inténtalo de nuevo.",
  "music.appleMusic.gone":
    "Esta canción ya no está en tu biblioteca de iTunes. Actualiza Apple Music.",
  "music.appleMusic.wontStart":
    "iTunes no inició esta canción. Abre iTunes y comprueba que has iniciado sesión, que tu suscripción está activa y que la canción suena allí.",
  "music.appleMusic.outside": "Apple Music suena dentro de iTunes, así que no se puede usar aquí.",
  "music.cast.appleMusic":
    "Apple Music suena dentro de iTunes y no se puede enviar desde Pier. Usa AirPlay en iTunes.",
};

export default { ...appleMusic, ...windowsTexts(onWindows) };
