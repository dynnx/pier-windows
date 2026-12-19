import { windowsTexts } from "../../windows";

// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Biblioteka Apple Music",
  "music.appleMusic.intro":
    "Przeglądaj i odtwarzaj playlisty, utwory i albumy z aplikacji Muzyka na tym Macu. Kliknij Połącz, a gdy macOS zapyta, pozwól Pier sterować aplikacją Muzyka.",
  "music.appleMusic.audio":
    "Apple Music gra przez aplikację Muzyka, więc korektor, przenikanie, głośniki i pobieranie w Pier go nie dotyczą.",
  "music.appleMusic.refresh": "Odśwież",
  "music.appleMusic.empty":
    "Twoja biblioteka jest jeszcze pusta. Dodaj utwory lub playlisty w aplikacji Muzyka, a potem odśwież.",
  "music.appleMusic.connecting":
    "Odczytywanie biblioteki. Jeśli macOS zapyta, czy Pier może sterować aplikacją Muzyka, wybierz Pozwól.",
  "music.appleMusic.missing": "Nie znaleziono aplikacji Muzyka na tym Macu.",
  "music.appleMusic.permission":
    "Pier nie ma zgody na sterowanie aplikacją Muzyka. Otwórz Ustawienia systemowe, Prywatność i ochrona, Automatyzacja, włącz Muzykę pod Pier i połącz ponownie.",
  "music.appleMusic.unreachable":
    "Pier nie może połączyć się z aplikacją Muzyka. Otwórz ją i spróbuj ponownie.",
  "music.appleMusic.timeout":
    "Aplikacja Muzyka zbyt długo nie odpowiada. Sprawdź, czy nie wyświetla komunikatu, i spróbuj ponownie.",
  "music.appleMusic.failed": "Aplikacja Muzyka nie mogła tego zrobić. Spróbuj ponownie.",
  "music.appleMusic.gone": "Tego utworu nie ma już w Twojej bibliotece. Odśwież Apple Music.",
  "music.appleMusic.notConnected": "Najpierw połącz Apple Music w Połączeniach.",
  "music.appleMusic.wontStart":
    "Aplikacja Muzyka nie uruchomiła tego utworu. Otwórz ją i sprawdź, czy jesteś na swoim koncie, czy subskrypcja jest aktywna i czy utwór tam gra.",
  "music.appleMusic.outside": "Apple Music gra w aplikacji Muzyka, więc nie można go tu użyć.",
  "music.appleMusic.row.playlists": "Playlisty Apple Music",
  "music.appleMusic.row.recent": "Ostatnio dodane w Apple Music",
  "music.appleMusic.row.favorites": "Ulubione w Apple Music",
  "music.appleMusic.row.albums": "Albumy Apple Music",
  "music.appleMusic.row.artists": "Wykonawcy Apple Music",
  "music.appleMusic.row.artist-albums": "Albumy",
  "music.cast.appleMusic":
    "Apple Music gra w aplikacji Muzyka i nie można go wysłać z Pier. Użyj AirPlay w aplikacji Muzyka.",
  "music.appleMusic.appOnly":
    "Pier może pokazać i kontrolować to, co gra aplikacja Apple Music. Windows nie pozwala mu odczytać tam biblioteki ani uruchamiać utworów. Do tego Twoja muzyka musi być w iTunes dla Windows.",
  "music.appleMusic.itunesEmpty":
    "W iTunes nie ma utworów. Jeśli używasz aplikacji Apple Music, Twoja biblioteka została tam przeniesiona i Pier nie może jej odczytać.",
  "music.appleMusic.app.title": "Odtwarzane w aplikacji Apple Music",
  "music.appleMusic.app.nothing": "Aplikacja Apple Music nic teraz nie gra.",
  "music.appleMusic.app.failed": "Aplikacja Apple Music tego nie zrobiła. Spróbuj ponownie.",
  "music.appleMusic.app.open": "Otwórz Apple Music",
};

/** iTunes takes the place of the Music app there. */
export const onWindows: Record<string, string> = {
  "music.appleMusic.intro":
    "Przeglądaj i odtwarzaj playlisty, utwory i albumy z iTunes na tym komputerze. Pier otwiera iTunes, aby je odczytać.",
  "music.appleMusic.audio":
    "Apple Music gra przez iTunes, więc korektor, przenikanie, głośniki i pobieranie w Pier go nie dotyczą.",
  "music.appleMusic.empty":
    "Twoja biblioteka iTunes jest jeszcze pusta. Dodaj utwory lub playlisty w iTunes, a potem odśwież.",
  "music.appleMusic.connecting":
    "Odczytywanie biblioteki iTunes. Przy dużej może to potrwać kilka minut.",
  "music.appleMusic.missing":
    "Nie znaleziono iTunes na tym komputerze. Pier odczytuje i odtwarza bibliotekę Apple Music przez iTunes dla Windows.",
  "music.appleMusic.unreachable":
    "Pier nie mógł połączyć się z iTunes. Otwórz iTunes i spróbuj ponownie.",
  "music.appleMusic.timeout":
    "iTunes zbyt długo nie odpowiadał. Sprawdź, czy nie wyświetla komunikatu, i spróbuj ponownie.",
  "music.appleMusic.failed": "iTunes nie mógł tego zrobić. Spróbuj ponownie.",
  "music.appleMusic.gone": "Tego utworu nie ma już w bibliotece iTunes. Odśwież Apple Music.",
  "music.appleMusic.wontStart":
    "iTunes nie uruchomił tego utworu. Otwórz iTunes i sprawdź, czy jesteś zalogowany, subskrypcja jest aktywna i utwór tam gra.",
  "music.appleMusic.outside": "Apple Music gra w iTunes, więc nie można go tu użyć.",
  "music.cast.appleMusic":
    "Apple Music gra w iTunes i nie można go wysłać z Pier. Użyj AirPlay w iTunes.",
};

export default { ...appleMusic, ...windowsTexts(onWindows) };
