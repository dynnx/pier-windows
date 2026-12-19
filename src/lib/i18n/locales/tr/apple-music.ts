import { windowsTexts } from "../../windows";

// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Apple Music arşivi",
  "music.appleMusic.intro":
    "Bu Mac’teki Müzik uygulamasının listelerine, şarkılarına ve albümlerine göz atıp çalın. Bağlan’a basın, macOS sorduğunda Pier’in Müzik’i denetlemesine izin verin.",
  "music.appleMusic.audio":
    "Apple Music, Müzik uygulaması üzerinden çalar; Pier’in ekolayzeri, geçişi, hoparlörleri ve indirmeleri ona uygulanmaz.",
  "music.appleMusic.refresh": "Yenile",
  "music.appleMusic.empty":
    "Arşivinizde henüz bir şey yok. Müzik uygulamasında şarkı veya liste ekleyip yenileyin.",
  "music.appleMusic.connecting":
    "Müzik arşiviniz okunuyor. macOS, Pier’in Müzik’i denetleyip denetleyemeyeceğini sorarsa İzin Ver’i seçin.",
  "music.appleMusic.missing": "Bu Mac’te Müzik uygulaması bulunamadı.",
  "music.appleMusic.permission":
    "Pier’in Müzik’i denetleme izni yok. Sistem Ayarları, Gizlilik ve Güvenlik, Otomasyon bölümünü açın, Pier altında Müzik’i etkinleştirip yeniden bağlanın.",
  "music.appleMusic.unreachable":
    "Pier, Müzik uygulamasına ulaşamadı. Müzik’i açıp yeniden deneyin.",
  "music.appleMusic.timeout":
    "Müzik uygulaması çok geç yanıt verdi. Bir ileti gösterip göstermediğine bakıp yeniden deneyin.",
  "music.appleMusic.failed": "Müzik uygulaması bunu yapamadı. Yeniden deneyin.",
  "music.appleMusic.gone": "Bu şarkı artık arşivinizde yok. Apple Music’i yenileyin.",
  "music.appleMusic.notConnected": "Önce Bağlantılar’dan Apple Music’i bağlayın.",
  "music.appleMusic.wontStart":
    "Müzik bu şarkıyı başlatmadı. Müzik’i açın; oturumunuzun açık, aboneliğinizin etkin olduğunu ve şarkının orada çaldığını kontrol edin.",
  "music.appleMusic.outside": "Apple Music, Müzik uygulamasında çaldığı için burada kullanılamaz.",
  "music.appleMusic.row.playlists": "Apple Music listeleri",
  "music.appleMusic.row.recent": "Apple Music’e son eklenenler",
  "music.appleMusic.row.favorites": "Apple Music favorileri",
  "music.appleMusic.row.albums": "Apple Music albümleri",
  "music.appleMusic.row.artists": "Apple Music sanatçıları",
  "music.appleMusic.row.artist-albums": "Albümler",
  "music.cast.appleMusic":
    "Apple Music, Müzik uygulamasında çalar ve Pier’den gönderilemez. Müzik’te AirPlay kullanın.",
  "music.appleMusic.appOnly":
    "Pier, Apple Music uygulamasında çalanı gösterebilir ve denetleyebilir. Windows, oradaki arşivinizi okumasına veya şarkı başlatmasına izin vermez. Bunun için müziğinizin Windows için iTunes’da olması gerekir.",
  "music.appleMusic.itunesEmpty":
    "iTunes’da hiç şarkı yok. Apple Music uygulamasını kullanıyorsanız arşiviniz oraya taşınmıştır ve Pier onu okuyamaz.",
  "music.appleMusic.app.title": "Apple Music uygulamasında çalıyor",
  "music.appleMusic.app.nothing": "Apple Music uygulamasında bir şey çalmıyor.",
  "music.appleMusic.app.failed": "Apple Music uygulaması bunu yapmadı. Yeniden deneyin.",
  "music.appleMusic.app.open": "Apple Music’i aç",
};

/** iTunes takes the place of the Music app there. */
export const onWindows: Record<string, string> = {
  "music.appleMusic.intro":
    "Bu bilgisayardaki iTunes’da bulunan listelere, şarkılara ve albümlere göz atın ve çalın. Pier onları okumak için iTunes’u açar.",
  "music.appleMusic.audio":
    "Apple Music, iTunes üzerinden çalar; bu yüzden Pier’in ekolayzeri, geçişi, hoparlörleri ve indirmeleri ona uygulanmaz.",
  "music.appleMusic.empty":
    "iTunes arşiviniz henüz boş. iTunes’da şarkı veya liste ekleyin, sonra yenileyin.",
  "music.appleMusic.connecting":
    "iTunes arşiviniz okunuyor. Büyük bir arşiv birkaç dakika sürebilir.",
  "music.appleMusic.missing":
    "Bu bilgisayarda iTunes bulunamadı. Pier, Apple Music arşivinizi Windows için iTunes ile okur ve çalar.",
  "music.appleMusic.unreachable": "Pier, iTunes’a ulaşamadı. iTunes’u açın ve yeniden deneyin.",
  "music.appleMusic.timeout":
    "iTunes’un yanıt vermesi çok uzun sürdü. Bir ileti gösterip göstermediğine bakın ve yeniden deneyin.",
  "music.appleMusic.failed": "iTunes bunu yapamadı. Yeniden deneyin.",
  "music.appleMusic.gone": "Bu şarkı artık iTunes arşivinizde değil. Apple Music’i yenileyin.",
  "music.appleMusic.wontStart":
    "iTunes bu şarkıyı başlatmadı. iTunes’u açın; oturumun açık, aboneliğinizin etkin olduğunu ve şarkının orada çaldığını denetleyin.",
  "music.appleMusic.outside": "Apple Music, iTunes içinde çalar; bu yüzden burada kullanılamaz.",
  "music.cast.appleMusic":
    "Apple Music, iTunes içinde çalar ve Pier’den gönderilemez. iTunes’da AirPlay kullanın.",
};

export default { ...appleMusic, ...windowsTexts(onWindows) };
