import { windowsTexts } from "../../windows";

// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Медиатека Apple Music",
  "music.appleMusic.intro":
    "Просматривайте и слушайте плейлисты, песни и альбомы из приложения «Музыка» на этом Mac. Нажмите «Подключить» и разрешите Pier управлять «Музыкой», когда macOS спросит.",
  "music.appleMusic.audio":
    "Apple Music звучит через приложение «Музыка», поэтому эквалайзер, кроссфейд, колонки и загрузки Pier к нему не применяются.",
  "music.appleMusic.refresh": "Обновить",
  "music.appleMusic.empty":
    "В медиатеке пока ничего нет. Добавьте песни или плейлисты в приложении «Музыка» и обновите.",
  "music.appleMusic.connecting":
    "Чтение медиатеки. Если macOS спросит, может ли Pier управлять «Музыкой», выберите «Разрешить».",
  "music.appleMusic.missing": "Приложение «Музыка» не найдено на этом Mac.",
  "music.appleMusic.permission":
    "Pier не разрешено управлять «Музыкой». Откройте Системные настройки, Конфиденциальность и безопасность, Автоматизация, включите «Музыку» под Pier и подключитесь снова.",
  "music.appleMusic.unreachable":
    "Pier не удалось связаться с приложением «Музыка». Откройте его и повторите попытку.",
  "music.appleMusic.timeout":
    "Приложение «Музыка» слишком долго не отвечает. Проверьте, не показывает ли оно сообщение, и повторите попытку.",
  "music.appleMusic.failed": "Приложение «Музыка» не смогло это сделать. Повторите попытку.",
  "music.appleMusic.gone": "Этой песни больше нет в медиатеке. Обновите Apple Music.",
  "music.appleMusic.notConnected": "Сначала подключите Apple Music в разделе «Подключения».",
  "music.appleMusic.wontStart":
    "«Музыка» не запустила эту песню. Откройте «Музыку» и проверьте вход в аккаунт, подписку и играет ли песня там.",
  "music.appleMusic.outside":
    "Apple Music звучит в приложении «Музыка», поэтому здесь его использовать нельзя.",
  "music.appleMusic.row.playlists": "Плейлисты Apple Music",
  "music.appleMusic.row.recent": "Недавно добавленное в Apple Music",
  "music.appleMusic.row.favorites": "Избранное Apple Music",
  "music.appleMusic.row.albums": "Альбомы Apple Music",
  "music.appleMusic.row.artists": "Артисты Apple Music",
  "music.appleMusic.row.artist-albums": "Альбомы",
  "music.cast.appleMusic":
    "Apple Music звучит в приложении «Музыка», и отправить его из Pier нельзя. Используйте AirPlay в «Музыке».",
  "music.appleMusic.appOnly":
    "Pier может показывать, что играет в приложении Apple Music, и управлять этим. Windows не даёт читать там медиатеку и запускать песни. Для этого музыка должна быть в iTunes для Windows.",
  "music.appleMusic.itunesEmpty":
    "В iTunes нет песен. Если вы пользуетесь приложением Apple Music, медиатека перенесена туда, и Pier не может её прочитать.",
  "music.appleMusic.app.title": "Играет в приложении Apple Music",
  "music.appleMusic.app.nothing": "В приложении Apple Music ничего не играет.",
  "music.appleMusic.app.failed": "Приложение Apple Music не выполнило это. Повторите попытку.",
  "music.appleMusic.app.open": "Открыть Apple Music",
};

/** iTunes takes the place of the Music app there. */
export const onWindows: Record<string, string> = {
  "music.appleMusic.intro":
    "Просматривайте и слушайте плейлисты, песни и альбомы из iTunes на этом ПК. Pier открывает iTunes, чтобы их прочитать.",
  "music.appleMusic.audio":
    "Apple Music звучит через iTunes, поэтому эквалайзер, кроссфейд, колонки и загрузки Pier на него не действуют.",
  "music.appleMusic.empty":
    "В медиатеке iTunes пока пусто. Добавьте песни или плейлисты в iTunes и обновите.",
  "music.appleMusic.connecting": "Чтение медиатеки iTunes. Большая может занять несколько минут.",
  "music.appleMusic.missing":
    "iTunes не найден на этом ПК. Pier читает и воспроизводит медиатеку Apple Music через iTunes для Windows.",
  "music.appleMusic.unreachable":
    "Pier не удалось связаться с iTunes. Откройте iTunes и повторите попытку.",
  "music.appleMusic.timeout":
    "iTunes слишком долго не отвечал. Проверьте, нет ли в нём сообщения, и повторите попытку.",
  "music.appleMusic.failed": "iTunes не смог это выполнить. Повторите попытку.",
  "music.appleMusic.gone": "Этой песни больше нет в медиатеке iTunes. Обновите Apple Music.",
  "music.appleMusic.wontStart":
    "iTunes не запустил эту песню. Откройте iTunes и проверьте, что вы вошли, подписка активна и песня там играет.",
  "music.appleMusic.outside": "Apple Music звучит в iTunes, поэтому здесь его использовать нельзя.",
  "music.cast.appleMusic":
    "Apple Music звучит в iTunes, и отправить его из Pier нельзя. Используйте AirPlay в iTunes.",
};

export default { ...appleMusic, ...windowsTexts(onWindows) };
