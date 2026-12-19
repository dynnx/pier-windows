// Words from many screens that had no translation yet, caught up on 2026-12-18.
const catchUp: Record<string, string> = {
  "Close Harbor and reopen Pier to bring over your profiles and sign-ins.":
    "Fermez Harbor et rouvrez Pier pour récupérer vos profils et vos connexions.",
  "Close Harbor and reopen Pier to bring over the rest of your sign-ins and settings.":
    "Fermez Harbor et rouvrez Pier pour récupérer le reste de vos connexions et réglages.",
  "If it does not show up, allow Pier on private networks in Windows Firewall.":
    "S'il n'apparaît pas, autorisez Pier sur les réseaux privés dans le pare-feu Windows.",
  "Another app on this PC is using port {WEB_PORT}, so Pier can't be opened from other devices. Close that app, then check again.":
    "Une autre application de ce PC utilise le port {WEB_PORT}, donc Pier ne peut pas être ouvert depuis d'autres appareils. Fermez-la, puis vérifiez à nouveau.",
  "open Pier": "ouvrir Pier",
  "Pier is locked": "Pier est verrouillé",
  Unlock: "Déverrouiller",
  "Home couldn't load right now": "Impossible de charger l'accueil pour le moment",
  "Use offline mode": "Utiliser le mode hors ligne",
  "Sync and account": "Synchronisation et compte",
  "Sign in with GitHub": "Se connecter avec GitHub",
  "Synced as {name}": "Synchronisé en tant que {name}",
  "Not synced": "Non synchronisé",
  "{n} new episodes": "{n} nouveaux épisodes",
  "S{s} E{e} comes out {when}": "S{s} E{e} sort {when}",
  "Always show": "Toujours afficher",
  "Single episodes first": "Épisodes seuls d'abord",
  "Let the safety filter decide": "Laisser le filtre de sécurité décider",
  "Filmed in a cinema": "Filmé dans un cinéma",
  "Below your lowest quality": "En dessous de votre qualité minimale",
  "Above your highest quality": "Au-dessus de votre qualité maximale",
  "Larger than your limit": "Plus volumineux que votre limite",
  "A whole season, not this episode": "Une saison entière, pas cet épisode",
  "Nothing to play in it": "Rien à lire dedans",
  "A message from the addon, not a video": "Un message de l'extension, pas une vidéo",
  "Not a video file": "Pas un fichier vidéo",
  "Trailer or extra": "Bande-annonce ou bonus",
  "From a group known for fakes": "D'un groupe connu pour ses faux fichiers",
  "Could be a harmful file": "Pourrait être un fichier dangereux",
  "Too small to be the real video": "Trop petit pour être la vraie vidéo",
  "Claims a quality that is not out yet": "Annonce une qualité qui n'est pas encore sortie",
  "A different title": "Un autre titre",
  "A different year": "Une autre année",
  "A different season": "Une autre saison",
  "A different episode": "Un autre épisode",
  "Not in your languages": "Pas dans vos langues",
  "Looks like a fake": "Semble être un faux",
  "Did not pass the checks": "N'a pas passé les vérifications",
  "No name": "Sans nom",
  "GitHub wants you to sign in again.": "GitHub vous demande de vous reconnecter.",
  "The sync file on GitHub can't be read, so it is left alone.":
    "Le fichier de synchronisation sur GitHub est illisible, il est donc laissé tel quel.",
  "GitHub asks for a break. Pier tries again by itself.":
    "GitHub demande une pause. Pier réessaiera tout seul.",
  "The last sync didn't work. Pier tries again by itself.":
    "La dernière synchronisation a échoué. Pier réessaiera tout seul.",
  "Only profiles are synced while Nuvio is your account provider.":
    "Seuls les profils sont synchronisés tant que Nuvio est votre fournisseur de compte.",
  "Not synced yet.": "Pas encore synchronisé.",
  "Open last channels": "Ouvrir les dernières chaînes",
  "Best quality": "Meilleure qualité",
  "When Pier opens": "À l'ouverture de Pier",
  "Open Pier on": "Ouvrir Pier sur",
  "The page you see first.": "La page que vous voyez en premier.",
  "Lock Pier": "Verrouiller Pier",
  "Asks for Touch ID, your password or your profile's PIN when Pier opens.":
    "Demande Touch ID, votre mot de passe ou le code PIN de votre profil à l'ouverture de Pier.",
  "Asks for Windows Hello or your profile's PIN when Pier opens.":
    "Demande Windows Hello ou le code PIN de votre profil à l'ouverture de Pier.",
  "The window and taskbar icon changes right away. Shortcuts and pinned icons keep the usual one.":
    "L'icône de la fenêtre et de la barre des tâches change immédiatement. Les raccourcis et les icônes épinglées gardent l'icône habituelle.",
  "Asks for your profile's PIN when Pier opens.":
    "Demande le code PIN de votre profil à l'ouverture de Pier.",
  "Give your profile a PIN first.": "Donnez d'abord un code PIN à votre profil.",
  "Live TV watch history": "Historique de la TV en direct",
  "The channels under Recent and Most watched. Favorites and pins stay.":
    "Les chaînes sous Récent et Les plus regardées. Les favoris et les chaînes épinglées restent.",
  "Your own app ID": "Votre propre identifiant d'application",
  "App ID": "Identifiant d'application",
  "Optional. Use an app you made at anilist.co/settings/developer, with https://anilist.co/api/v2/oauth/pin as its redirect. It is used the next time you connect; leave it empty for Pier's.":
    "Facultatif. Utilisez une application créée sur anilist.co/settings/developer, avec https://anilist.co/api/v2/oauth/pin comme redirection. Elle servira à votre prochaine connexion ; laissez vide pour utiliser celle de Pier.",
  "Optional. Use an app you made at myanimelist.net/apiconfig, of type Other. After signing in, paste the address of the page you land on. It is used the next time you connect; leave it empty for Pier's.":
    "Facultatif. Utilisez une application créée sur myanimelist.net/apiconfig, de type Other. Après la connexion, collez l'adresse de la page où vous arrivez. Elle servira à votre prochaine connexion ; laissez vide pour utiliser celle de Pier.",
  "Quality and size": "Qualité et taille",
  "Simple limits for every list of sources. If a quality, size or season limit would leave nothing, Pier shows what there is. The picker always says what was hidden and why.":
    "Des limites simples pour toutes les listes de sources. Si une limite de qualité, de taille ou de saison ne laissait rien, Pier montre ce qu'il y a. Le sélecteur indique toujours ce qui a été masqué et pourquoi.",
  "Lowest quality": "Qualité minimale",
  "Highest quality": "Qualité maximale",
  "Largest file": "Fichier le plus gros",
  "Whole seasons are not counted, because their size says little about one episode.":
    "Les saisons entières ne comptent pas, car leur taille en dit peu sur un épisode.",
  "Whole seasons in one file": "Saisons entières en un seul fichier",
  "Some sources hold a full season. Pier plays the right episode out of them.":
    "Certaines sources contiennent une saison complète. Pier y lit le bon épisode.",
  "Hide cinema recordings": "Masquer les enregistrements de cinéma",
  "Leaves out films recorded with a camera in a cinema, even when there is nothing else.":
    "Écarte les films filmés avec une caméra dans un cinéma, même s'il n'y a rien d'autre.",
  "Prefer HDR": "Préférer le HDR",
  "Puts HDR and Dolby Vision ahead of other sources of the same quality. Turn it off if your screen does not show HDR.":
    "Place le HDR et le Dolby Vision devant les autres sources de même qualité. Désactivez-le si votre écran n'affiche pas le HDR.",
  "Tell me about new episodes": "Me prévenir des nouveaux épisodes",
  "For the shows in Continue Watching, while Pier is open. A show with its own reminder keeps using that one. Off by default.":
    "Pour les séries de Reprendre la lecture, tant que Pier est ouvert. Une série qui a son propre rappel le garde. Désactivé par défaut.",
  "When it's out": "À sa sortie",
  "15 min before": "15 min avant",
  "{voice} isn't answering right now. Try again, or pick another voice.":
    "{voice} ne répond pas pour le moment. Réessayez ou choisissez une autre voix.",
  "There is nothing to read aloud on this page.":
    "Il n'y a rien à lire à voix haute sur cette page.",
  "The voice service is slow right now. Still trying…":
    "Le service vocal est lent en ce moment. Nouvel essai en cours…",
  "{voice} isn't answering right now, so your device's own voice is reading.":
    "{voice} ne répond pas pour le moment, la voix de votre appareil prend le relais.",
  "None of your sources has a book that matches.":
    "Aucune de vos sources n'a de livre correspondant.",
  "Some sources did not answer.": "Certaines sources n'ont pas répondu.",
  "nothing matching ({count} unrelated results hidden)":
    "aucune correspondance ({count} résultats sans rapport masqués)",
  "nothing found": "rien trouvé",
  "Open Library, Project Gutenberg, Unglue.it and the Internet Archive only carry free, mostly older books. Z-Library has most newer books.":
    "Open Library, Project Gutenberg, Unglue.it et Internet Archive ne proposent que des livres gratuits, plutôt anciens. Z-Library a la plupart des livres récents.",
  "Add Z-Library and search again": "Ajouter Z-Library et relancer la recherche",
  "Your library may have this book.": "Votre bibliothèque a peut-être ce livre.",
  "No free copy found.": "Aucun exemplaire gratuit trouvé.",
  "Borrow from your library": "Emprunter à votre bibliothèque",
  "Buy on Apple Books": "Acheter sur Apple Books",
  "Watch two at once": "En regarder deux à la fois",
  "{n} live now": "{n} en direct maintenant",
  "{n} more today": "{n} de plus aujourd'hui",
  "Next for you: {away} at {home}, {when}": "Prochain match pour vous : {away} chez {home}, {when}",
  "Hide scores until I ask": "Masquer les scores jusqu'à ma demande",
  "Scores and winners stay covered until you open a game and show them.":
    "Les scores et les vainqueurs restent cachés jusqu'à ce que vous ouvriez un match et les affichiez.",
  "Market odds": "Cotes du marché",
  "Hide odds": "Masquer les cotes",
  "View market": "Voir le marché",
  "Fetched {time}": "Récupéré à {time}",
  "Market-implied probabilities. Prices can change; this is not a prediction.":
    "Probabilités déduites du marché. Les prix peuvent changer ; ce n'est pas un pronostic.",
  Where: "Lieu",
  Crowd: "Affluence",
  Weather: "Météo",
  Officials: "Arbitres",
  "Ones to watch": "À suivre",
  "Top performers": "Meilleures performances",
  Plays: "Actions",
  "Match facts": "Infos du match",
  "Key moments": "Moments clés",
  "Every play": "Toutes les actions",
  "Show the score": "Afficher le score",
  "Add to Multiview": "Ajouter à Multivue",
  "{name} is ready in Multiview": "{name} est prêt dans Multivue",
  "Open on Polymarket": "Ouvrir sur Polymarket",
  "Your profiles, settings, themes, teams and lists stay the same on all your devices.":
    "Vos profils, paramètres, thèmes, équipes et listes restent identiques sur tous vos appareils.",
  "Turn it off here to give this device a look of its own.":
    "Désactivez-le ici pour donner à cet appareil sa propre apparence.",
  "Everything stays on this device. It just stops following your other ones.":
    "Tout reste sur cet appareil. Il cesse simplement de suivre les autres.",
  "Scan this, or open github.com/login/device, and enter the code.":
    "Scannez ceci, ou ouvrez github.com/login/device, puis saisissez le code.",
  "Address of GitHub's sign-in page": "Adresse de la page de connexion de GitHub",
  "Waiting for GitHub": "En attente de GitHub",
  "Pier goes on by itself once GitHub has said yes.":
    "Pier continue tout seul dès que GitHub a donné son accord.",
  "Signing in works in the Pier app, not on this web page.":
    "La connexion fonctionne dans l'application Pier, pas sur cette page web.",
  "Shows a code to enter on your phone.": "Affiche un code à saisir sur votre téléphone.",
  "Getting a code…": "Obtention d'un code…",
  "Sign out of GitHub?": "Se déconnecter de GitHub ?",
  "1 source hidden as fake, mismatched or outside your limits":
    "1 source masquée car fausse, non correspondante ou hors de vos limites",
  "{n} sources hidden as fake, mismatched or outside your limits":
    "{n} sources masquées car fausses, non correspondantes ou hors de vos limites",
  "Pier in a browser can't open torrents by itself. Add TorBox or another debrid service in Settings, or pick another source.":
    "Dans un navigateur, Pier ne peut pas ouvrir les torrents tout seul. Ajoutez TorBox ou un autre service debrid dans les Paramètres, ou choisissez une autre source.",
  "Community": "Communauté",
  "Enter this code at github.com/login/device": "Saisissez ce code sur github.com/login/device",
  "Copy code and open GitHub": "Copier le code et ouvrir GitHub",
  "Copied. Paste it on GitHub; Pier goes on by itself.":
    "Copié. Collez-le sur GitHub ; Pier continue tout seul.",
  "Sign in once on each device and your profiles, settings, themes, teams and lists stay the same on all of them.":
    "Connectez-vous une fois sur chaque appareil : vos profils, paramètres, thèmes, équipes et listes resteront identiques partout.",
  "Everything is kept in a secret gist of your own GitHub account.":
    "Tout est conservé dans un gist secret de votre propre compte GitHub.",
  "Only for public profiles and shared themes. This sign-in is run by harborcommunity.site and is separate from your Pier account.": "Uniquement pour les profils publics et les thèmes partagés. Cette connexion est gérée par harborcommunity.site et est distincte de votre compte Pier.",
  "Some recordings could not be moved to the Trash.":
    "Certains enregistrements n'ont pas pu être mis à la corbeille.",
  "Move {n} to the Trash": "Mettre {n} à la corbeille",
  "Move to the Trash": "Mettre à la corbeille",
  "A relay is optional: Watch Together works without one. Listen together needs one, and uses the public one if you have none.": "Un relais est facultatif : Regarder ensemble fonctionne sans. Écouter ensemble en a besoin et utilise celui de la communauté si vous n'en avez pas.",
  "Some recordings could not be moved to the Recycle Bin.":
    "Certains enregistrements n'ont pas pu être mis à la Corbeille.",
  "Move {n} to the Recycle Bin": "Mettre {n} à la Corbeille",
  "Move to the Recycle Bin": "Mettre à la Corbeille",
  "Apple TVs and AirPlay 2 TVs that ask for a code aren't listed here: Windows has no AirPlay. Use a Chromecast, Roku or DLNA TV, or Pier on the Apple TV.":
    "Les Apple TV et téléviseurs AirPlay 2 qui demandent un code n'apparaissent pas ici : Windows n'a pas AirPlay. Utilisez un téléviseur Chromecast, Roku ou DLNA, ou Pier sur l'Apple TV.",
  "This PC can't make subtitles from the sound.":
    "Ce PC ne peut pas créer de sous-titres à partir du son.",
  "This PC can't turn {language} speech into text.":
    "Ce PC ne peut pas convertir en texte la parole en {language}.",
  "To write subtitles from the sound, Pier needs the Whisper speech files. That is one download of about {size} MB, for all languages. The sound is turned into text on this PC and goes nowhere else. Download them now?":
    "Pour écrire des sous-titres à partir du son, Pier a besoin des fichiers de reconnaissance vocale Whisper. C'est un seul téléchargement d'environ {size} Mo pour toutes les langues. Le son est converti en texte sur ce PC et ne va nulle part ailleurs. Les télécharger maintenant ?",
  "When a video has no subtitles, Subling asks whether to write them from what is said. You can always start it yourself in Subling's subtitle menu. The sound never leaves this PC.":
    "Quand une vidéo n'a pas de sous-titres, Subling demande s'il faut les écrire à partir de ce qui est dit. Vous pouvez toujours le lancer vous-même dans le menu des sous-titres de Subling. Le son ne quitte jamais ce PC.",
  "Delete the speech files ({size} MB)":
    "Supprimer les fichiers de reconnaissance vocale ({size} Mo)",
  "Subtitles are being made right now. Stop them first, then delete the files.":
    "Des sous-titres sont en cours de création. Arrêtez-les d'abord, puis supprimez les fichiers.",
  "The speech files couldn't be deleted.":
    "Impossible de supprimer les fichiers de reconnaissance vocale.",
};

export default catchUp;
