// Words from many screens that had no translation yet, caught up on 2026-12-18.
const catchUp: Record<string, string> = {
  "Close Harbor and reopen Pier to bring over your profiles and sign-ins.":
    "Закройте Harbor и снова откройте Pier, чтобы перенести профили и входы в аккаунты.",
  "Close Harbor and reopen Pier to bring over the rest of your sign-ins and settings.":
    "Закройте Harbor и снова откройте Pier, чтобы перенести остальные входы и настройки.",
  "If it does not show up, allow Pier on private networks in Windows Firewall.":
    "Если его нет в списке, разрешите Pier в частных сетях в брандмауэре Windows.",
  "Another app on this PC is using port {WEB_PORT}, so Pier can't be opened from other devices. Close that app, then check again.":
    "Другое приложение на этом ПК использует порт {WEB_PORT}, поэтому Pier нельзя открыть с других устройств. Закройте его и проверьте снова.",
  "open Pier": "открыть Pier",
  "Pier is locked": "Pier заблокирован",
  Unlock: "Разблокировать",
  "Home couldn't load right now": "Не удалось загрузить главную страницу",
  "Use offline mode": "Включить офлайн-режим",
  "Sync and account": "Синхронизация и аккаунт",
  "Sign in with GitHub": "Войти через GitHub",
  "Synced as {name}": "Синхронизация: {name}",
  "Not synced": "Не синхронизировано",
  "{n} new episodes": "Новых серий: {n}",
  "S{s} E{e} comes out {when}": "S{s} E{e} выходит {when}",
  "Always show": "Всегда показывать",
  "Single episodes first": "Сначала отдельные серии",
  "Let the safety filter decide": "Пусть решает фильтр безопасности",
  "Filmed in a cinema": "Снято в кинотеатре",
  "Below your lowest quality": "Ниже вашего минимального качества",
  "Above your highest quality": "Выше вашего максимального качества",
  "Larger than your limit": "Больше вашего лимита",
  "A whole season, not this episode": "Целый сезон, а не эта серия",
  "Nothing to play in it": "Внутри нечего воспроизводить",
  "A message from the addon, not a video": "Сообщение от дополнения, а не видео",
  "Not a video file": "Не видеофайл",
  "Trailer or extra": "Трейлер или дополнительный материал",
  "From a group known for fakes": "От группы, известной подделками",
  "Could be a harmful file": "Файл может быть вредоносным",
  "Too small to be the real video": "Слишком маленький для настоящего видео",
  "Claims a quality that is not out yet": "Указано качество, которое ещё не вышло",
  "A different title": "Другое название",
  "A different year": "Другой год",
  "A different season": "Другой сезон",
  "A different episode": "Другая серия",
  "Not in your languages": "Не на ваших языках",
  "Looks like a fake": "Похоже на подделку",
  "Did not pass the checks": "Не прошло проверку",
  "No name": "Без названия",
  "GitHub wants you to sign in again.": "GitHub просит войти снова.",
  "The sync file on GitHub can't be read, so it is left alone.":
    "Файл синхронизации на GitHub не читается, поэтому он оставлен без изменений.",
  "GitHub asks for a break. Pier tries again by itself.":
    "GitHub просит сделать паузу. Pier повторит попытку сам.",
  "The last sync didn't work. Pier tries again by itself.":
    "Последняя синхронизация не удалась. Pier повторит попытку сам.",
  "Only profiles are synced while Nuvio is your account provider.":
    "Пока ваш аккаунт работает через Nuvio, синхронизируются только профили.",
  "Not synced yet.": "Синхронизации ещё не было.",
  "Open last channels": "Открыть последние каналы",
  "Best quality": "Лучшее качество",
  "When Pier opens": "При открытии Pier",
  "Open Pier on": "Открывать Pier на",
  "The page you see first.": "Страница, которую вы видите первой.",
  "Lock Pier": "Блокировать Pier",
  "Asks for Touch ID, your password or your profile's PIN when Pier opens.":
    "При открытии Pier запрашивает Touch ID, пароль или PIN вашего профиля.",
  "Asks for Windows Hello or your profile's PIN when Pier opens.":
    "При открытии Pier запрашивает Windows Hello или PIN вашего профиля.",
  "The window and taskbar icon changes right away. Shortcuts and pinned icons keep the usual one.":
    "Значок окна и панели задач меняется сразу. Ярлыки и закреплённые значки остаются прежними.",
  "Asks for your profile's PIN when Pier opens.":
    "При открытии Pier запрашивает PIN вашего профиля.",
  "Give your profile a PIN first.": "Сначала задайте PIN для профиля.",
  "Live TV watch history": "История прямого эфира",
  "The channels under Recent and Most watched. Favorites and pins stay.":
    "Каналы в разделах «Недавние» и «Самые просматриваемые». Избранное и закреплённые каналы останутся.",
  "Your own app ID": "Свой ID приложения",
  "App ID": "ID приложения",
  "Optional. Use an app you made at anilist.co/settings/developer, with https://anilist.co/api/v2/oauth/pin as its redirect. It is used the next time you connect; leave it empty for Pier's.":
    "Необязательно. Используйте приложение, созданное на anilist.co/settings/developer, с адресом перенаправления https://anilist.co/api/v2/oauth/pin. Оно начнёт работать при следующем подключении; оставьте поле пустым, чтобы использовать приложение Pier.",
  "Optional. Use an app you made at myanimelist.net/apiconfig, of type Other. After signing in, paste the address of the page you land on. It is used the next time you connect; leave it empty for Pier's.":
    "Необязательно. Используйте приложение типа Other, созданное на myanimelist.net/apiconfig. После входа вставьте адрес страницы, на которую вы попали. Оно начнёт работать при следующем подключении; оставьте поле пустым, чтобы использовать приложение Pier.",
  "Quality and size": "Качество и размер",
  "Simple limits for every list of sources. If a quality, size or season limit would leave nothing, Pier shows what there is. The picker always says what was hidden and why.":
    "Простые ограничения для всех списков источников. Если из-за ограничения качества, размера или сезона ничего не останется, Pier покажет то, что есть. В окне выбора всегда указано, что скрыто и почему.",
  "Lowest quality": "Минимальное качество",
  "Highest quality": "Максимальное качество",
  "Largest file": "Самый большой файл",
  "Whole seasons are not counted, because their size says little about one episode.":
    "Целые сезоны не учитываются: их размер мало говорит об одной серии.",
  "Whole seasons in one file": "Целые сезоны в одном файле",
  "Some sources hold a full season. Pier plays the right episode out of them.":
    "Некоторые источники содержат весь сезон. Pier воспроизводит из них нужную серию.",
  "Hide cinema recordings": "Скрывать съёмки в кинотеатре",
  "Leaves out films recorded with a camera in a cinema, even when there is nothing else.":
    "Убирает фильмы, снятые на камеру в кинотеатре, даже если других вариантов нет.",
  "Prefer HDR": "Предпочитать HDR",
  "Puts HDR and Dolby Vision ahead of other sources of the same quality. Turn it off if your screen does not show HDR.":
    "Ставит HDR и Dolby Vision выше других источников того же качества. Выключите, если ваш экран не показывает HDR.",
  "Tell me about new episodes": "Сообщать о новых сериях",
  "For the shows in Continue Watching, while Pier is open. A show with its own reminder keeps using that one. Off by default.":
    "Для сериалов из раздела «Продолжить просмотр», пока Pier открыт. Сериал со своим напоминанием продолжит использовать его. По умолчанию выключено.",
  "When it's out": "Когда выйдет",
  "15 min before": "За 15 мин",
  "{voice} isn't answering right now. Try again, or pick another voice.":
    "{voice} сейчас не отвечает. Попробуйте ещё раз или выберите другой голос.",
  "There is nothing to read aloud on this page.": "На этой странице нечего читать вслух.",
  "The voice service is slow right now. Still trying…":
    "Голосовой сервис сейчас работает медленно. Пробуем дальше…",
  "{voice} isn't answering right now, so your device's own voice is reading.":
    "{voice} сейчас не отвечает, поэтому читает голос вашего устройства.",
  "None of your sources has a book that matches.":
    "Ни в одном из ваших источников нет подходящей книги.",
  "Some sources did not answer.": "Некоторые источники не ответили.",
  "nothing matching ({count} unrelated results hidden)":
    "ничего подходящего (скрыто посторонних результатов: {count})",
  "nothing found": "ничего не найдено",
  "Open Library, Project Gutenberg, Unglue.it and the Internet Archive only carry free, mostly older books. Z-Library has most newer books.":
    "В Open Library, Project Gutenberg, Unglue.it и Internet Archive есть только бесплатные, в основном старые книги. Большинство новых книг есть в Z-Library.",
  "Add Z-Library and search again": "Добавить Z-Library и искать снова",
  "Your library may have this book.": "Эта книга может быть в вашей библиотеке.",
  "No free copy found.": "Бесплатный экземпляр не найден.",
  "Borrow from your library": "Взять в своей библиотеке",
  "Buy on Apple Books": "Купить в Apple Books",
  "Watch two at once": "Смотреть два сразу",
  "{n} live now": "Сейчас в эфире: {n}",
  "{n} more today": "Ещё сегодня: {n}",
  "Next for you: {away} at {home}, {when}":
    "Следующий матч для вас: {away} в гостях у {home}, {when}",
  "Hide scores until I ask": "Скрывать счёт, пока я не попрошу",
  "Scores and winners stay covered until you open a game and show them.":
    "Счёт и победители скрыты, пока вы не откроете матч и не покажете их.",
  "Market odds": "Рыночные коэффициенты",
  "Hide odds": "Скрыть коэффициенты",
  "View market": "Открыть рынок",
  "Fetched {time}": "Получено в {time}",
  "Market-implied probabilities. Prices can change; this is not a prediction.":
    "Вероятности, выведенные из рынка. Цены могут меняться; это не прогноз.",
  Where: "Место",
  Crowd: "Зрители",
  Weather: "Погода",
  Officials: "Судьи",
  "Ones to watch": "За кем следить",
  "Top performers": "Лучшие игроки",
  Plays: "Ход игры",
  "Match facts": "Факты о матче",
  "Key moments": "Ключевые моменты",
  "Every play": "Все моменты",
  "Show the score": "Показать счёт",
  "Add to Multiview": "Добавить в мультиэкран",
  "{name} is ready in Multiview": "{name} — готово в мультиэкране",
  "Open on Polymarket": "Открыть на Polymarket",
  "Your profiles, settings, themes, teams and lists stay the same on all your devices.":
    "Ваши профили, настройки, темы, команды и списки одинаковы на всех устройствах.",
  "Turn it off here to give this device a look of its own.":
    "Выключите здесь, чтобы у этого устройства был свой вид.",
  "Everything stays on this device. It just stops following your other ones.":
    "Всё останется на этом устройстве. Оно просто перестанет следовать за другими.",
  "Scan this, or open github.com/login/device, and enter the code.":
    "Отсканируйте это или откройте github.com/login/device и введите код.",
  "Address of GitHub's sign-in page": "Адрес страницы входа GitHub",
  "Waiting for GitHub": "Ожидание GitHub",
  "Pier goes on by itself once GitHub has said yes.":
    "Pier продолжит сам, как только GitHub даст согласие.",
  "Signing in works in the Pier app, not on this web page.":
    "Вход работает в приложении Pier, а не на этой веб-странице.",
  "Shows a code to enter on your phone.": "Показывает код, который нужно ввести на телефоне.",
  "Getting a code…": "Получение кода…",
  "Sign out of GitHub?": "Выйти из GitHub?",
  "1 source hidden as fake, mismatched or outside your limits":
    "Скрыт 1 источник: поддельный, неподходящий или вне ваших ограничений",
  "{n} sources hidden as fake, mismatched or outside your limits":
    "Скрыто источников: {n} (поддельные, неподходящие или вне ваших ограничений)",
  "Pier in a browser can't open torrents by itself. Add TorBox or another debrid service in Settings, or pick another source.":
    "Pier в браузере не может сам открывать торренты. Добавьте TorBox или другой debrid-сервис в настройках или выберите другой источник.",
  "Community": "Сообщество",
  "Enter this code at github.com/login/device": "Введите этот код на github.com/login/device",
  "Copy code and open GitHub": "Скопировать код и открыть GitHub",
  "Copied. Paste it on GitHub; Pier goes on by itself.":
    "Скопировано. Вставьте код на GitHub; Pier продолжит сам.",
  "Sign in once on each device and your profiles, settings, themes, teams and lists stay the same on all of them.":
    "Войдите один раз на каждом устройстве, и ваши профили, настройки, темы, команды и списки будут везде одинаковыми.",
  "Everything is kept in a secret gist of your own GitHub account.":
    "Всё хранится в секретном gist вашего собственного аккаунта GitHub.",
  "Only for public profiles and shared themes. This sign-in is run by harborcommunity.site and is separate from your Pier account.": "Только для публичных профилей и общих тем. Этот вход обслуживает harborcommunity.site, он не связан с вашей учётной записью Pier.",
  "Some recordings could not be moved to the Trash.":
    "Некоторые записи не удалось переместить в корзину.",
  "Move {n} to the Trash": "Переместить в корзину: {n}",
  "Move to the Trash": "Переместить в корзину",
  "A relay is optional: Watch Together works without one. Listen together needs one, and uses the public one if you have none.": "Ретранслятор не обязателен: «Смотреть вместе» работает и без него. Для «Слушать вместе» он нужен; если своего нет, используется ретранслятор сообщества.",
  "Some recordings could not be moved to the Recycle Bin.":
    "Не удалось переместить некоторые записи в корзину.",
  "Move {n} to the Recycle Bin": "Переместить в корзину: {n}",
  "Move to the Recycle Bin": "Переместить в корзину",
  "Apple TVs and AirPlay 2 TVs that ask for a code aren't listed here: Windows has no AirPlay. Use a Chromecast, Roku or DLNA TV, or Pier on the Apple TV.":
    "Здесь нет Apple TV и телевизоров AirPlay 2, которые запрашивают код: в Windows нет AirPlay. Используйте телевизор с Chromecast, Roku или DLNA либо Pier на Apple TV.",
  "This PC can't make subtitles from the sound.":
    "Этот компьютер не может создавать субтитры по звуку.",
  "This PC can't turn {language} speech into text.":
    "Этот компьютер не может преобразовать речь в текст. Язык: {language}.",
  "To write subtitles from the sound, Pier needs the Whisper speech files. That is one download of about {size} MB, for all languages. The sound is turned into text on this PC and goes nowhere else. Download them now?":
    "Чтобы писать субтитры по звуку, Pier нужны файлы распознавания речи Whisper. Это одна загрузка примерно на {size} МБ для всех языков. Звук преобразуется в текст на этом компьютере и никуда не отправляется. Загрузить их сейчас?",
  "When a video has no subtitles, Subling asks whether to write them from what is said. You can always start it yourself in Subling's subtitle menu. The sound never leaves this PC.":
    "Если у видео нет субтитров, Subling спрашивает, написать ли их по тому, что говорят. Это всегда можно запустить в меню субтитров Subling. Звук никогда не покидает этот компьютер.",
  "Delete the speech files ({size} MB)": "Удалить файлы распознавания речи ({size} МБ)",
  "Subtitles are being made right now. Stop them first, then delete the files.":
    "Сейчас создаются субтитры. Сначала остановите это, а затем удалите файлы.",
  "The speech files couldn't be deleted.": "Не удалось удалить файлы распознавания речи.",
};

export default catchUp;
