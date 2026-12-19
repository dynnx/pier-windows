// Words from many screens that had no translation yet, caught up on 2026-12-18.
const catchUp: Record<string, string> = {
  "Close Harbor and reopen Pier to bring over your profiles and sign-ins.":
    "Cierra Harbor y vuelve a abrir Pier para traer tus perfiles e inicios de sesión.",
  "Close Harbor and reopen Pier to bring over the rest of your sign-ins and settings.":
    "Cierra Harbor y vuelve a abrir Pier para traer el resto de tus inicios de sesión y ajustes.",
  "If it does not show up, allow Pier on private networks in Windows Firewall.":
    "Si no aparece, permite Pier en redes privadas en el Firewall de Windows.",
  "Another app on this PC is using port {WEB_PORT}, so Pier can't be opened from other devices. Close that app, then check again.":
    "Otra aplicación de este PC usa el puerto {WEB_PORT}, así que Pier no se puede abrir desde otros dispositivos. Ciérrala y vuelve a comprobarlo.",
  "open Pier": "abrir Pier",
  "Pier is locked": "Pier está bloqueado",
  Unlock: "Desbloquear",
  "Home couldn't load right now": "No se pudo cargar Inicio ahora mismo",
  "Use offline mode": "Usar el modo sin conexión",
  "Sync and account": "Sincronización y cuenta",
  "Sign in with GitHub": "Iniciar sesión con GitHub",
  "Synced as {name}": "Sincronizado como {name}",
  "Not synced": "Sin sincronizar",
  "{n} new episodes": "{n} episodios nuevos",
  "S{s} E{e} comes out {when}": "S{s} E{e} se estrena {when}",
  "Always show": "Mostrar siempre",
  "Single episodes first": "Primero los episodios sueltos",
  "Let the safety filter decide": "Que decida el filtro de seguridad",
  "Filmed in a cinema": "Grabado en un cine",
  "Below your lowest quality": "Por debajo de tu calidad mínima",
  "Above your highest quality": "Por encima de tu calidad máxima",
  "Larger than your limit": "Más grande que tu límite",
  "A whole season, not this episode": "Una temporada entera, no este episodio",
  "Nothing to play in it": "No contiene nada que reproducir",
  "A message from the addon, not a video": "Un mensaje del complemento, no un video",
  "Not a video file": "No es un archivo de video",
  "Trailer or extra": "Tráiler o material extra",
  "From a group known for fakes": "De un grupo conocido por sus falsificaciones",
  "Could be a harmful file": "Podría ser un archivo dañino",
  "Too small to be the real video": "Demasiado pequeño para ser el video real",
  "Claims a quality that is not out yet": "Indica una calidad que aún no ha salido",
  "A different title": "Otro título",
  "A different year": "Otro año",
  "A different season": "Otra temporada",
  "A different episode": "Otro episodio",
  "Not in your languages": "No está en tus idiomas",
  "Looks like a fake": "Parece falso",
  "Did not pass the checks": "No pasó las comprobaciones",
  "No name": "Sin nombre",
  "GitHub wants you to sign in again.": "GitHub pide que inicies sesión de nuevo.",
  "The sync file on GitHub can't be read, so it is left alone.":
    "No se puede leer el archivo de sincronización de GitHub, así que se deja como está.",
  "GitHub asks for a break. Pier tries again by itself.":
    "GitHub pide una pausa. Pier lo volverá a intentar por su cuenta.",
  "The last sync didn't work. Pier tries again by itself.":
    "La última sincronización no funcionó. Pier lo volverá a intentar por su cuenta.",
  "Only profiles are synced while Nuvio is your account provider.":
    "Solo se sincronizan los perfiles mientras Nuvio sea tu proveedor de cuenta.",
  "Not synced yet.": "Aún sin sincronizar.",
  "Open last channels": "Abrir los últimos canales",
  "Best quality": "Mejor calidad",
  "When Pier opens": "Al abrir Pier",
  "Open Pier on": "Abrir Pier en",
  "The page you see first.": "La página que ves primero.",
  "Lock Pier": "Bloquear Pier",
  "Asks for Touch ID, your password or your profile's PIN when Pier opens.":
    "Pide Touch ID, tu contraseña o el PIN de tu perfil al abrir Pier.",
  "Asks for Windows Hello or your profile's PIN when Pier opens.":
    "Pide Windows Hello o el PIN de tu perfil al abrir Pier.",
  "The window and taskbar icon changes right away. Shortcuts and pinned icons keep the usual one.":
    "El ícono de la ventana y de la barra de tareas cambia de inmediato. Los accesos directos y los íconos anclados conservan el habitual.",
  "Asks for your profile's PIN when Pier opens.": "Pide el PIN de tu perfil al abrir Pier.",
  "Give your profile a PIN first.": "Primero ponle un PIN a tu perfil.",
  "Live TV watch history": "Historial de TV en vivo",
  "The channels under Recent and Most watched. Favorites and pins stay.":
    "Los canales de Reciente y Más vistos. Los favoritos y los fijados se conservan.",
  "Your own app ID": "Tu propio ID de aplicación",
  "App ID": "ID de aplicación",
  "Optional. Use an app you made at anilist.co/settings/developer, with https://anilist.co/api/v2/oauth/pin as its redirect. It is used the next time you connect; leave it empty for Pier's.":
    "Opcional. Usa una aplicación que hayas creado en anilist.co/settings/developer, con https://anilist.co/api/v2/oauth/pin como redirección. Se usará la próxima vez que te conectes; déjalo vacío para usar el de Pier.",
  "Optional. Use an app you made at myanimelist.net/apiconfig, of type Other. After signing in, paste the address of the page you land on. It is used the next time you connect; leave it empty for Pier's.":
    "Opcional. Usa una aplicación que hayas creado en myanimelist.net/apiconfig, de tipo Other. Después de iniciar sesión, pega la dirección de la página a la que llegues. Se usará la próxima vez que te conectes; déjalo vacío para usar el de Pier.",
  "Quality and size": "Calidad y tamaño",
  "Simple limits for every list of sources. If a quality, size or season limit would leave nothing, Pier shows what there is. The picker always says what was hidden and why.":
    "Límites sencillos para todas las listas de fuentes. Si un límite de calidad, tamaño o temporada no dejara nada, Pier muestra lo que hay. El selector siempre dice qué se ocultó y por qué.",
  "Lowest quality": "Calidad mínima",
  "Highest quality": "Calidad máxima",
  "Largest file": "Archivo más grande",
  "Whole seasons are not counted, because their size says little about one episode.":
    "Las temporadas completas no cuentan, porque su tamaño dice poco sobre un episodio.",
  "Whole seasons in one file": "Temporadas completas en un archivo",
  "Some sources hold a full season. Pier plays the right episode out of them.":
    "Algunas fuentes contienen una temporada completa. Pier reproduce el episodio correcto.",
  "Hide cinema recordings": "Ocultar grabaciones de cine",
  "Leaves out films recorded with a camera in a cinema, even when there is nothing else.":
    "Descarta las películas grabadas con una cámara en un cine, aunque no haya nada más.",
  "Prefer HDR": "Preferir HDR",
  "Puts HDR and Dolby Vision ahead of other sources of the same quality. Turn it off if your screen does not show HDR.":
    "Pone HDR y Dolby Vision por delante de otras fuentes de la misma calidad. Desactívalo si tu pantalla no muestra HDR.",
  "Tell me about new episodes": "Avisarme de episodios nuevos",
  "For the shows in Continue Watching, while Pier is open. A show with its own reminder keeps using that one. Off by default.":
    "Para las series de Seguir viendo, mientras Pier está abierto. Una serie con su propio recordatorio sigue usando ese. Desactivado de forma predeterminada.",
  "When it's out": "Cuando se estrene",
  "15 min before": "15 min antes",
  "{voice} isn't answering right now. Try again, or pick another voice.":
    "{voice} no responde ahora mismo. Inténtalo de nuevo o elige otra voz.",
  "There is nothing to read aloud on this page.":
    "No hay nada que leer en voz alta en esta página.",
  "The voice service is slow right now. Still trying…":
    "El servicio de voz va lento ahora mismo. Seguimos intentándolo…",
  "{voice} isn't answering right now, so your device's own voice is reading.":
    "{voice} no responde ahora mismo, así que lee la voz de tu dispositivo.",
  "None of your sources has a book that matches.":
    "Ninguna de tus fuentes tiene un libro que coincida.",
  "Some sources did not answer.": "Algunas fuentes no respondieron.",
  "nothing matching ({count} unrelated results hidden)":
    "ninguna coincidencia ({count} resultados sin relación ocultos)",
  "nothing found": "no se encontró nada",
  "Open Library, Project Gutenberg, Unglue.it and the Internet Archive only carry free, mostly older books. Z-Library has most newer books.":
    "Open Library, Project Gutenberg, Unglue.it e Internet Archive solo tienen libros gratuitos, en su mayoría antiguos. Z-Library tiene la mayoría de los libros más nuevos.",
  "Add Z-Library and search again": "Añadir Z-Library y buscar de nuevo",
  "Your library may have this book.": "Quizá tu biblioteca tenga este libro.",
  "No free copy found.": "No se encontró ninguna copia gratuita.",
  "Borrow from your library": "Pedir prestado en tu biblioteca",
  "Buy on Apple Books": "Comprar en Apple Books",
  "Watch two at once": "Ver dos a la vez",
  "{n} live now": "{n} en vivo ahora",
  "{n} more today": "{n} más hoy",
  "Next for you: {away} at {home}, {when}": "Lo próximo para ti: {away} en casa de {home}, {when}",
  "Hide scores until I ask": "Ocultar los marcadores hasta que los pida",
  "Scores and winners stay covered until you open a game and show them.":
    "Los marcadores y ganadores quedan tapados hasta que abras un partido y los muestres.",
  "Market odds": "Cuotas del mercado",
  "Hide odds": "Ocultar cuotas",
  "View market": "Ver mercado",
  "Fetched {time}": "Obtenido a las {time}",
  "Market-implied probabilities. Prices can change; this is not a prediction.":
    "Probabilidades implícitas del mercado. Los precios pueden cambiar; no es un pronóstico.",
  Where: "Lugar",
  Crowd: "Asistencia",
  Weather: "Clima",
  Officials: "Árbitros",
  "Ones to watch": "A quién seguir",
  "Top performers": "Mejores actuaciones",
  Plays: "Jugadas",
  "Match facts": "Datos del partido",
  "Key moments": "Momentos clave",
  "Every play": "Todas las jugadas",
  "Show the score": "Mostrar el marcador",
  "Add to Multiview": "Añadir a Vista múltiple",
  "{name} is ready in Multiview": "{name} está listo en Vista múltiple",
  "Open on Polymarket": "Abrir en Polymarket",
  "Your profiles, settings, themes, teams and lists stay the same on all your devices.":
    "Tus perfiles, ajustes, temas, equipos y listas son iguales en todos tus dispositivos.",
  "Turn it off here to give this device a look of its own.":
    "Desactívalo aquí para darle a este dispositivo un aspecto propio.",
  "Everything stays on this device. It just stops following your other ones.":
    "Todo se queda en este dispositivo. Solo deja de seguir a los demás.",
  "Scan this, or open github.com/login/device, and enter the code.":
    "Escanea esto, o abre github.com/login/device, e introduce el código.",
  "Address of GitHub's sign-in page": "Dirección de la página de inicio de sesión de GitHub",
  "Waiting for GitHub": "Esperando a GitHub",
  "Pier goes on by itself once GitHub has said yes.":
    "Pier sigue solo en cuanto GitHub dé el visto bueno.",
  "Signing in works in the Pier app, not on this web page.":
    "El inicio de sesión funciona en la aplicación Pier, no en esta página web.",
  "Shows a code to enter on your phone.": "Muestra un código para introducir en tu teléfono.",
  "Getting a code…": "Obteniendo un código…",
  "Sign out of GitHub?": "¿Cerrar sesión en GitHub?",
  "1 source hidden as fake, mismatched or outside your limits":
    "1 fuente oculta por ser falsa, no coincidir o estar fuera de tus límites",
  "{n} sources hidden as fake, mismatched or outside your limits":
    "{n} fuentes ocultas por ser falsas, no coincidir o estar fuera de tus límites",
  "Pier in a browser can't open torrents by itself. Add TorBox or another debrid service in Settings, or pick another source.":
    "Pier en un navegador no puede abrir torrents por sí solo. Añade TorBox u otro servicio debrid en Configuración, o elige otra fuente.",
  "Community": "Comunidad",
  "Enter this code at github.com/login/device": "Introduce este código en github.com/login/device",
  "Copy code and open GitHub": "Copiar el código y abrir GitHub",
  "Copied. Paste it on GitHub; Pier goes on by itself.":
    "Copiado. Pégalo en GitHub; Pier sigue solo.",
  "Sign in once on each device and your profiles, settings, themes, teams and lists stay the same on all of them.":
    "Inicia sesión una vez en cada dispositivo y tus perfiles, ajustes, temas, equipos y listas serán iguales en todos.",
  "Everything is kept in a secret gist of your own GitHub account.":
    "Todo se guarda en un gist secreto de tu propia cuenta de GitHub.",
  "Only for public profiles and shared themes. This sign-in is run by harborcommunity.site and is separate from your Pier account.": "Solo para perfiles públicos y temas compartidos. Este inicio de sesión lo gestiona harborcommunity.site y es independiente de tu cuenta de Pier.",
  "Some recordings could not be moved to the Trash.":
    "Algunas grabaciones no se pudieron mover a la papelera.",
  "Move {n} to the Trash": "Mover {n} a la papelera",
  "Move to the Trash": "Mover a la papelera",
  "A relay is optional: Watch Together works without one. Listen together needs one, and uses the public one if you have none.": "Un relay es opcional: Ver juntos funciona sin él. Escuchar juntos necesita uno y usa el de la comunidad si no tienes ninguno.",
  "Some recordings could not be moved to the Recycle Bin.":
    "No se pudieron mover algunas grabaciones a la Papelera de reciclaje.",
  "Move {n} to the Recycle Bin": "Mover {n} a la Papelera de reciclaje",
  "Move to the Recycle Bin": "Mover a la Papelera de reciclaje",
  "Apple TVs and AirPlay 2 TVs that ask for a code aren't listed here: Windows has no AirPlay. Use a Chromecast, Roku or DLNA TV, or Pier on the Apple TV.":
    "Los Apple TV y los televisores AirPlay 2 que piden un código no aparecen aquí: Windows no tiene AirPlay. Usa un televisor Chromecast, Roku o DLNA, o Pier en el Apple TV.",
  "This PC can't make subtitles from the sound.":
    "Este PC no puede crear subtítulos a partir del sonido.",
  "This PC can't turn {language} speech into text.":
    "Este PC no puede convertir en texto el habla en {language}.",
  "To write subtitles from the sound, Pier needs the Whisper speech files. That is one download of about {size} MB, for all languages. The sound is turned into text on this PC and goes nowhere else. Download them now?":
    "Para escribir subtítulos a partir del sonido, Pier necesita los archivos de voz de Whisper. Es una sola descarga de unos {size} MB para todos los idiomas. El sonido se convierte en texto en este PC y no va a ningún otro sitio. ¿Descargarlos ahora?",
  "When a video has no subtitles, Subling asks whether to write them from what is said. You can always start it yourself in Subling's subtitle menu. The sound never leaves this PC.":
    "Cuando un vídeo no tiene subtítulos, Subling pregunta si quieres escribirlos a partir de lo que se dice. Siempre puedes iniciarlo tú en el menú de subtítulos de Subling. El sonido nunca sale de este PC.",
  "Delete the speech files ({size} MB)": "Eliminar los archivos de voz ({size} MB)",
  "Subtitles are being made right now. Stop them first, then delete the files.":
    "Ahora mismo se están creando subtítulos. Detenlos primero y luego elimina los archivos.",
  "The speech files couldn't be deleted.": "No se pudieron eliminar los archivos de voz.",
};

export default catchUp;
