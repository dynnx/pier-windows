// Words from many screens that had no translation yet, caught up on 2026-12-18.
const catchUp: Record<string, string> = {
  "Close Harbor and reopen Pier to bring over your profiles and sign-ins.":
    "Tutup Harbor lalu buka lagi Pier untuk membawa profil dan login Anda.",
  "Close Harbor and reopen Pier to bring over the rest of your sign-ins and settings.":
    "Tutup Harbor lalu buka lagi Pier untuk membawa sisa login dan pengaturan Anda.",
  "If it does not show up, allow Pier on private networks in Windows Firewall.":
    "Jika tidak muncul, izinkan Pier di jaringan privat pada Windows Firewall.",
  "Another app on this PC is using port {WEB_PORT}, so Pier can't be opened from other devices. Close that app, then check again.":
    "Aplikasi lain di PC ini memakai port {WEB_PORT}, jadi Pier tidak bisa dibuka dari perangkat lain. Tutup aplikasi itu, lalu periksa lagi.",
  "open Pier": "membuka Pier",
  "Pier is locked": "Pier terkunci",
  Unlock: "Buka kunci",
  "Home couldn't load right now": "Beranda tidak dapat dimuat saat ini",
  "Use offline mode": "Gunakan mode offline",
  "Sync and account": "Sinkronisasi dan akun",
  "Sign in with GitHub": "Masuk dengan GitHub",
  "Synced as {name}": "Disinkronkan sebagai {name}",
  "Not synced": "Belum disinkronkan",
  "{n} new episodes": "{n} episode baru",
  "S{s} E{e} comes out {when}": "S{s} E{e} tayang {when}",
  "Always show": "Selalu tampilkan",
  "Single episodes first": "Episode satuan lebih dulu",
  "Let the safety filter decide": "Biarkan filter keamanan memutuskan",
  "Filmed in a cinema": "Direkam di bioskop",
  "Below your lowest quality": "Di bawah kualitas terendah Anda",
  "Above your highest quality": "Di atas kualitas tertinggi Anda",
  "Larger than your limit": "Lebih besar dari batas Anda",
  "A whole season, not this episode": "Satu musim penuh, bukan episode ini",
  "Nothing to play in it": "Tidak ada yang bisa diputar di dalamnya",
  "A message from the addon, not a video": "Pesan dari addon, bukan video",
  "Not a video file": "Bukan file video",
  "Trailer or extra": "Trailer atau materi tambahan",
  "From a group known for fakes": "Dari grup yang dikenal membuat file palsu",
  "Could be a harmful file": "Bisa jadi file berbahaya",
  "Too small to be the real video": "Terlalu kecil untuk video aslinya",
  "Claims a quality that is not out yet": "Mengaku berkualitas yang belum dirilis",
  "A different title": "Judul lain",
  "A different year": "Tahun lain",
  "A different season": "Musim lain",
  "A different episode": "Episode lain",
  "Not in your languages": "Tidak dalam bahasa Anda",
  "Looks like a fake": "Tampak palsu",
  "Did not pass the checks": "Tidak lolos pemeriksaan",
  "No name": "Tanpa nama",
  "GitHub wants you to sign in again.": "GitHub meminta Anda masuk lagi.",
  "The sync file on GitHub can't be read, so it is left alone.":
    "File sinkronisasi di GitHub tidak dapat dibaca, jadi dibiarkan apa adanya.",
  "GitHub asks for a break. Pier tries again by itself.":
    "GitHub meminta jeda. Pier akan mencoba lagi sendiri.",
  "The last sync didn't work. Pier tries again by itself.":
    "Sinkronisasi terakhir gagal. Pier akan mencoba lagi sendiri.",
  "Only profiles are synced while Nuvio is your account provider.":
    "Hanya profil yang disinkronkan selama Nuvio menjadi penyedia akun Anda.",
  "Not synced yet.": "Belum disinkronkan.",
  "Open last channels": "Buka saluran terakhir",
  "Best quality": "Kualitas terbaik",
  "When Pier opens": "Saat Pier dibuka",
  "Open Pier on": "Buka Pier di",
  "The page you see first.": "Halaman yang pertama Anda lihat.",
  "Lock Pier": "Kunci Pier",
  "Asks for Touch ID, your password or your profile's PIN when Pier opens.":
    "Meminta Touch ID, kata sandi, atau PIN profil Anda saat Pier dibuka.",
  "Asks for Windows Hello or your profile's PIN when Pier opens.":
    "Meminta Windows Hello atau PIN profilmu saat Pier dibuka.",
  "The window and taskbar icon changes right away. Shortcuts and pinned icons keep the usual one.":
    "Ikon jendela dan bilah tugas langsung berubah. Pintasan dan ikon yang disematkan tetap memakai ikon biasa.",
  "Asks for your profile's PIN when Pier opens.": "Meminta PIN profil Anda saat Pier dibuka.",
  "Give your profile a PIN first.": "Beri profil Anda PIN terlebih dahulu.",
  "Live TV watch history": "Riwayat tontonan TV Langsung",
  "The channels under Recent and Most watched. Favorites and pins stay.":
    "Saluran di Terbaru dan Paling banyak ditonton. Favorit dan yang disematkan tetap ada.",
  "Your own app ID": "ID aplikasi Anda sendiri",
  "App ID": "ID aplikasi",
  "Optional. Use an app you made at anilist.co/settings/developer, with https://anilist.co/api/v2/oauth/pin as its redirect. It is used the next time you connect; leave it empty for Pier's.":
    "Opsional. Gunakan aplikasi yang Anda buat di anilist.co/settings/developer, dengan https://anilist.co/api/v2/oauth/pin sebagai pengalihannya. Aplikasi ini dipakai saat Anda menghubungkan berikutnya; kosongkan untuk memakai milik Pier.",
  "Optional. Use an app you made at myanimelist.net/apiconfig, of type Other. After signing in, paste the address of the page you land on. It is used the next time you connect; leave it empty for Pier's.":
    "Opsional. Gunakan aplikasi bertipe Other yang Anda buat di myanimelist.net/apiconfig. Setelah masuk, tempel alamat halaman yang terbuka. Aplikasi ini dipakai saat Anda menghubungkan berikutnya; kosongkan untuk memakai milik Pier.",
  "Quality and size": "Kualitas dan ukuran",
  "Simple limits for every list of sources. If a quality, size or season limit would leave nothing, Pier shows what there is. The picker always says what was hidden and why.":
    "Batas sederhana untuk setiap daftar sumber. Jika batas kualitas, ukuran, atau musim tidak menyisakan apa pun, Pier menampilkan yang ada. Pemilih selalu memberi tahu apa yang disembunyikan dan alasannya.",
  "Lowest quality": "Kualitas terendah",
  "Highest quality": "Kualitas tertinggi",
  "Largest file": "File terbesar",
  "Whole seasons are not counted, because their size says little about one episode.":
    "Musim penuh tidak dihitung, karena ukurannya tidak banyak menjelaskan satu episode.",
  "Whole seasons in one file": "Musim penuh dalam satu file",
  "Some sources hold a full season. Pier plays the right episode out of them.":
    "Beberapa sumber berisi satu musim penuh. Pier memutar episode yang tepat darinya.",
  "Hide cinema recordings": "Sembunyikan rekaman bioskop",
  "Leaves out films recorded with a camera in a cinema, even when there is nothing else.":
    "Mengecualikan film yang direkam dengan kamera di bioskop, meskipun tidak ada pilihan lain.",
  "Prefer HDR": "Utamakan HDR",
  "Puts HDR and Dolby Vision ahead of other sources of the same quality. Turn it off if your screen does not show HDR.":
    "Menempatkan HDR dan Dolby Vision di depan sumber lain dengan kualitas sama. Matikan jika layar Anda tidak menampilkan HDR.",
  "Tell me about new episodes": "Beri tahu saya tentang episode baru",
  "For the shows in Continue Watching, while Pier is open. A show with its own reminder keeps using that one. Off by default.":
    "Untuk acara di Lanjutkan Menonton, selama Pier terbuka. Acara yang punya pengingat sendiri tetap memakai pengingat itu. Nonaktif secara bawaan.",
  "When it's out": "Saat dirilis",
  "15 min before": "15 mnt sebelumnya",
  "{voice} isn't answering right now. Try again, or pick another voice.":
    "{voice} tidak merespons saat ini. Coba lagi, atau pilih suara lain.",
  "There is nothing to read aloud on this page.": "Tidak ada yang bisa dibacakan di halaman ini.",
  "The voice service is slow right now. Still trying…":
    "Layanan suara sedang lambat. Masih mencoba…",
  "{voice} isn't answering right now, so your device's own voice is reading.":
    "{voice} tidak merespons saat ini, jadi suara bawaan perangkat Anda yang membacakan.",
  "None of your sources has a book that matches.":
    "Tidak ada sumber Anda yang punya buku yang cocok.",
  "Some sources did not answer.": "Beberapa sumber tidak merespons.",
  "nothing matching ({count} unrelated results hidden)":
    "tidak ada yang cocok ({count} hasil tak terkait disembunyikan)",
  "nothing found": "tidak ditemukan apa pun",
  "Open Library, Project Gutenberg, Unglue.it and the Internet Archive only carry free, mostly older books. Z-Library has most newer books.":
    "Open Library, Project Gutenberg, Unglue.it, dan Internet Archive hanya punya buku gratis yang kebanyakan lama. Z-Library punya sebagian besar buku yang lebih baru.",
  "Add Z-Library and search again": "Tambahkan Z-Library dan cari lagi",
  "Your library may have this book.": "Perpustakaan Anda mungkin punya buku ini.",
  "No free copy found.": "Tidak ada salinan gratis.",
  "Borrow from your library": "Pinjam dari perpustakaan Anda",
  "Buy on Apple Books": "Beli di Apple Books",
  "Watch two at once": "Tonton dua sekaligus",
  "{n} live now": "{n} sedang langsung",
  "{n} more today": "{n} lagi hari ini",
  "Next for you: {away} at {home}, {when}":
    "Berikutnya untuk Anda: {away} di kandang {home}, {when}",
  "Hide scores until I ask": "Sembunyikan skor sampai saya minta",
  "Scores and winners stay covered until you open a game and show them.":
    "Skor dan pemenang tetap tertutup sampai Anda membuka pertandingan dan menampilkannya.",
  "Market odds": "Odds pasar",
  "Hide odds": "Sembunyikan odds",
  "View market": "Lihat pasar",
  "Fetched {time}": "Diambil pukul {time}",
  "Market-implied probabilities. Prices can change; this is not a prediction.":
    "Peluang yang tersirat dari pasar. Harga dapat berubah; ini bukan prediksi.",
  Where: "Tempat",
  Crowd: "Penonton",
  Weather: "Cuaca",
  Officials: "Wasit",
  "Ones to watch": "Yang patut diperhatikan",
  "Top performers": "Penampil terbaik",
  Plays: "Jalannya laga",
  "Match facts": "Fakta pertandingan",
  "Key moments": "Momen penting",
  "Every play": "Semua kejadian",
  "Show the score": "Tampilkan skor",
  "Add to Multiview": "Tambahkan ke Multitampilan",
  "{name} is ready in Multiview": "{name} siap di Multitampilan",
  "Open on Polymarket": "Buka di Polymarket",
  "Your profiles, settings, themes, teams and lists stay the same on all your devices.":
    "Profil, pengaturan, tema, tim, dan daftar Anda tetap sama di semua perangkat.",
  "Turn it off here to give this device a look of its own.":
    "Matikan di sini agar perangkat ini punya tampilan sendiri.",
  "Everything stays on this device. It just stops following your other ones.":
    "Semuanya tetap ada di perangkat ini. Perangkat ini hanya berhenti mengikuti yang lain.",
  "Scan this, or open github.com/login/device, and enter the code.":
    "Pindai ini, atau buka github.com/login/device, lalu masukkan kodenya.",
  "Address of GitHub's sign-in page": "Alamat halaman masuk GitHub",
  "Waiting for GitHub": "Menunggu GitHub",
  "Pier goes on by itself once GitHub has said yes.":
    "Pier lanjut sendiri setelah GitHub menyetujui.",
  "Signing in works in the Pier app, not on this web page.":
    "Masuk hanya berfungsi di aplikasi Pier, bukan di halaman web ini.",
  "Shows a code to enter on your phone.": "Menampilkan kode untuk dimasukkan di ponsel Anda.",
  "Getting a code…": "Mengambil kode…",
  "Sign out of GitHub?": "Keluar dari GitHub?",
  "1 source hidden as fake, mismatched or outside your limits":
    "1 sumber disembunyikan karena palsu, tidak cocok, atau di luar batas Anda",
  "{n} sources hidden as fake, mismatched or outside your limits":
    "{n} sumber disembunyikan karena palsu, tidak cocok, atau di luar batas Anda",
  "Pier in a browser can't open torrents by itself. Add TorBox or another debrid service in Settings, or pick another source.":
    "Pier di browser tidak dapat membuka torrent sendiri. Tambahkan TorBox atau layanan debrid lain di Pengaturan, atau pilih sumber lain.",
  "Community": "Komunitas",
  "Enter this code at github.com/login/device": "Masukkan kode ini di github.com/login/device",
  "Copy code and open GitHub": "Salin kode dan buka GitHub",
  "Copied. Paste it on GitHub; Pier goes on by itself.":
    "Disalin. Tempel di GitHub; Pier lanjut sendiri.",
  "Sign in once on each device and your profiles, settings, themes, teams and lists stay the same on all of them.":
    "Masuk sekali di setiap perangkat, dan profil, pengaturan, tema, tim, serta daftar Anda tetap sama di semuanya.",
  "Everything is kept in a secret gist of your own GitHub account.":
    "Semuanya disimpan dalam gist rahasia di akun GitHub Anda sendiri.",
  "Only for public profiles and shared themes. This sign-in is run by harborcommunity.site and is separate from your Pier account.": "Hanya untuk profil publik dan tema yang dibagikan. Login ini dikelola oleh harborcommunity.site dan terpisah dari akun Pier Anda.",
  "Some recordings could not be moved to the Trash.":
    "Beberapa rekaman tidak dapat dipindahkan ke Sampah.",
  "Move {n} to the Trash": "Pindahkan {n} ke Sampah",
  "Move to the Trash": "Pindahkan ke Sampah",
  "A relay is optional: Watch Together works without one. Listen together needs one, and uses the public one if you have none.": "Relay bersifat opsional: Tonton Bersama berfungsi tanpa relay. Dengarkan bersama memerlukannya, dan memakai milik komunitas jika Anda tidak punya.",
  "Some recordings could not be moved to the Recycle Bin.":
    "Beberapa rekaman tidak dapat dipindahkan ke Keranjang Sampah.",
  "Move {n} to the Recycle Bin": "Pindahkan {n} ke Keranjang Sampah",
  "Move to the Recycle Bin": "Pindahkan ke Keranjang Sampah",
  "Apple TVs and AirPlay 2 TVs that ask for a code aren't listed here: Windows has no AirPlay. Use a Chromecast, Roku or DLNA TV, or Pier on the Apple TV.":
    "Apple TV dan TV AirPlay 2 yang meminta kode tidak tercantum di sini: Windows tidak punya AirPlay. Gunakan TV Chromecast, Roku, atau DLNA, atau Pier di Apple TV.",
  "This PC can't make subtitles from the sound.": "PC ini tidak dapat membuat subtitel dari suara.",
  "This PC can't turn {language} speech into text.":
    "PC ini tidak dapat mengubah ucapan {language} menjadi teks.",
  "To write subtitles from the sound, Pier needs the Whisper speech files. That is one download of about {size} MB, for all languages. The sound is turned into text on this PC and goes nowhere else. Download them now?":
    "Untuk menulis subtitel dari suara, Pier memerlukan file ucapan Whisper. Itu satu unduhan sekitar {size} MB untuk semua bahasa. Suara diubah menjadi teks di PC ini dan tidak dikirim ke mana pun. Unduh sekarang?",
  "When a video has no subtitles, Subling asks whether to write them from what is said. You can always start it yourself in Subling's subtitle menu. The sound never leaves this PC.":
    "Jika video tidak punya subtitel, Subling bertanya apakah perlu menulisnya dari yang diucapkan. Anda selalu bisa memulainya sendiri di menu subtitel Subling. Suara tidak pernah keluar dari PC ini.",
  "Delete the speech files ({size} MB)": "Hapus file ucapan ({size} MB)",
  "Subtitles are being made right now. Stop them first, then delete the files.":
    "Subtitel sedang dibuat. Hentikan dulu, lalu hapus filenya.",
  "The speech files couldn't be deleted.": "File ucapan tidak dapat dihapus.",
};

export default catchUp;
