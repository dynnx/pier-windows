import { windowsTexts } from "../../windows";

// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Bibliothèque Apple Music",
  "music.appleMusic.intro":
    "Parcourez et écoutez les playlists, morceaux et albums de l’app Musique de ce Mac. Cliquez sur Connecter, puis autorisez Pier à contrôler Musique lorsque macOS le demande.",
  "music.appleMusic.audio":
    "Apple Music passe par l’app Musique : l’égaliseur, le fondu, les enceintes et les téléchargements de Pier ne s’y appliquent pas.",
  "music.appleMusic.refresh": "Actualiser",
  "music.appleMusic.empty":
    "Votre bibliothèque est encore vide. Ajoutez des morceaux ou des playlists dans l’app Musique, puis actualisez.",
  "music.appleMusic.connecting":
    "Lecture de votre bibliothèque. Si macOS demande si Pier peut contrôler Musique, choisissez Autoriser.",
  "music.appleMusic.missing": "L’app Musique est introuvable sur ce Mac.",
  "music.appleMusic.permission":
    "Pier n’est pas autorisé à contrôler Musique. Ouvrez Réglages Système, Confidentialité et sécurité, Automatisation, activez Musique sous Pier, puis reconnectez.",
  "music.appleMusic.unreachable":
    "Pier n’a pas pu joindre l’app Musique. Ouvrez Musique, puis réessayez.",
  "music.appleMusic.timeout":
    "L’app Musique a mis trop de temps à répondre. Vérifiez si elle affiche un message, puis réessayez.",
  "music.appleMusic.failed": "L’app Musique n’a pas pu le faire. Réessayez.",
  "music.appleMusic.gone": "Ce morceau n’est plus dans votre bibliothèque. Actualisez Apple Music.",
  "music.appleMusic.notConnected": "Connectez d’abord Apple Music dans Connexions.",
  "music.appleMusic.wontStart":
    "Musique n’a pas lancé ce morceau. Ouvrez Musique et vérifiez que vous êtes connecté, que votre abonnement est actif et que le morceau s’y lit.",
  "music.appleMusic.outside":
    "Apple Music est lu dans l’app Musique et ne peut pas être utilisé ici.",
  "music.appleMusic.row.playlists": "Playlists Apple Music",
  "music.appleMusic.row.recent": "Ajouts récents dans Apple Music",
  "music.appleMusic.row.favorites": "Favoris Apple Music",
  "music.appleMusic.row.albums": "Albums Apple Music",
  "music.appleMusic.row.artists": "Artistes Apple Music",
  "music.appleMusic.row.artist-albums": "Albums",
  "music.cast.appleMusic":
    "Apple Music est lu dans l’app Musique et ne peut pas être envoyé depuis Pier. Utilisez AirPlay dans Musique.",
  "music.appleMusic.appOnly":
    "Pier peut afficher et contrôler ce que lit l’app Apple Music. Windows ne lui permet pas d’y lire votre bibliothèque ni d’y lancer des morceaux. Pour cela, votre musique doit se trouver dans iTunes pour Windows.",
  "music.appleMusic.itunesEmpty":
    "iTunes ne contient aucun morceau. Si vous utilisez l’app Apple Music, votre bibliothèque y a été déplacée et Pier ne peut pas la lire.",
  "music.appleMusic.app.title": "En lecture dans l’app Apple Music",
  "music.appleMusic.app.nothing": "Aucune lecture en cours dans l’app Apple Music.",
  "music.appleMusic.app.failed": "L’app Apple Music ne l’a pas fait. Réessayez.",
  "music.appleMusic.app.open": "Ouvrir Apple Music",
};

/** iTunes takes the place of the Music app there. */
export const onWindows: Record<string, string> = {
  "music.appleMusic.intro":
    "Parcourez et écoutez les playlists, morceaux et albums d’iTunes sur ce PC. Pier ouvre iTunes pour les lire.",
  "music.appleMusic.audio":
    "Apple Music est lu par iTunes : l’égaliseur, le fondu enchaîné, les enceintes et les téléchargements de Pier ne s’y appliquent pas.",
  "music.appleMusic.empty":
    "Votre bibliothèque iTunes est encore vide. Ajoutez des morceaux ou des playlists dans iTunes, puis actualisez.",
  "music.appleMusic.connecting":
    "Lecture de votre bibliothèque iTunes. Si elle est grande, cela peut prendre quelques minutes.",
  "music.appleMusic.missing":
    "iTunes est introuvable sur ce PC. Pier lit votre bibliothèque Apple Music et la joue avec iTunes pour Windows.",
  "music.appleMusic.unreachable": "Pier n’a pas pu joindre iTunes. Ouvrez iTunes, puis réessayez.",
  "music.appleMusic.timeout":
    "iTunes a mis trop de temps à répondre. Vérifiez s’il affiche un message, puis réessayez.",
  "music.appleMusic.failed": "iTunes n’a pas pu le faire. Réessayez.",
  "music.appleMusic.gone":
    "Ce morceau n’est plus dans votre bibliothèque iTunes. Actualisez Apple Music.",
  "music.appleMusic.wontStart":
    "iTunes n’a pas lancé ce morceau. Ouvrez iTunes et vérifiez que vous êtes connecté, que votre abonnement est actif et que le morceau y est lu.",
  "music.appleMusic.outside": "Apple Music est lu dans iTunes et ne peut pas être utilisé ici.",
  "music.cast.appleMusic":
    "Apple Music est lu dans iTunes et ne peut pas être envoyé depuis Pier. Utilisez AirPlay dans iTunes.",
};

export default { ...appleMusic, ...windowsTexts(onWindows) };
