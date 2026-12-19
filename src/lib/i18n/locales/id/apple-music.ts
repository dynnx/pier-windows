import { windowsTexts } from "../../windows";

// Apple Music, played through the Music app.
const appleMusic: Record<string, string> = {
  "music.appleMusic.title": "Perpustakaan Apple Music",
  "music.appleMusic.intro":
    "Jelajahi dan putar playlist, lagu, dan album dari app Musik di Mac ini. Tekan Hubungkan, lalu izinkan Pier mengontrol Musik saat macOS bertanya.",
  "music.appleMusic.audio":
    "Apple Music diputar melalui app Musik, jadi ekualiser, crossfade, speaker, dan unduhan Pier tidak berlaku.",
  "music.appleMusic.refresh": "Segarkan",
  "music.appleMusic.empty":
    "Perpustakaan Anda masih kosong. Tambahkan lagu atau playlist di app Musik, lalu segarkan.",
  "music.appleMusic.connecting":
    "Membaca perpustakaan Musik Anda. Jika macOS bertanya apakah Pier boleh mengontrol Musik, pilih Izinkan.",
  "music.appleMusic.missing": "App Musik tidak ditemukan di Mac ini.",
  "music.appleMusic.permission":
    "Pier tidak diizinkan mengontrol Musik. Buka Pengaturan Sistem, Privasi & Keamanan, Otomatisasi, aktifkan Musik di bawah Pier, lalu hubungkan lagi.",
  "music.appleMusic.unreachable":
    "Pier tidak dapat menjangkau app Musik. Buka Musik, lalu coba lagi.",
  "music.appleMusic.timeout":
    "App Musik terlalu lama merespons. Periksa apakah ada pesan yang tampil, lalu coba lagi.",
  "music.appleMusic.failed": "App Musik tidak dapat melakukannya. Coba lagi.",
  "music.appleMusic.gone": "Lagu ini tidak lagi ada di perpustakaan Anda. Segarkan Apple Music.",
  "music.appleMusic.notConnected": "Hubungkan Apple Music di Koneksi terlebih dahulu.",
  "music.appleMusic.wontStart":
    "Musik tidak memulai lagu ini. Buka Musik dan pastikan Anda sudah masuk, langganan aktif, dan lagu dapat diputar di sana.",
  "music.appleMusic.outside":
    "Apple Music diputar di dalam app Musik, jadi tidak dapat digunakan di sini.",
  "music.appleMusic.row.playlists": "Playlist Apple Music",
  "music.appleMusic.row.recent": "Baru ditambahkan di Apple Music",
  "music.appleMusic.row.favorites": "Favorit Apple Music",
  "music.appleMusic.row.albums": "Album Apple Music",
  "music.appleMusic.row.artists": "Artis Apple Music",
  "music.appleMusic.row.artist-albums": "Album",
  "music.cast.appleMusic":
    "Apple Music diputar di dalam app Musik dan tidak dapat dikirim dari Pier. Gunakan AirPlay di Musik.",
  "music.appleMusic.appOnly":
    "Pier dapat menampilkan dan mengontrol yang diputar app Apple Music. Windows tidak mengizinkannya membaca perpustakaan atau memulai lagu di sana. Untuk itu, musik Anda harus ada di iTunes untuk Windows.",
  "music.appleMusic.itunesEmpty":
    "Tidak ada lagu di iTunes. Jika Anda memakai app Apple Music, perpustakaan Anda dipindahkan ke sana dan Pier tidak dapat membacanya.",
  "music.appleMusic.app.title": "Diputar di app Apple Music",
  "music.appleMusic.app.nothing": "Tidak ada yang diputar di app Apple Music.",
  "music.appleMusic.app.failed": "App Apple Music tidak melakukannya. Coba lagi.",
  "music.appleMusic.app.open": "Buka Apple Music",
};

/** iTunes takes the place of the Music app there. */
export const onWindows: Record<string, string> = {
  "music.appleMusic.intro":
    "Jelajahi dan putar playlist, lagu, dan album dari iTunes di PC ini. Pier membuka iTunes untuk membacanya.",
  "music.appleMusic.audio":
    "Apple Music diputar melalui iTunes, jadi equalizer, crossfade, speaker, dan unduhan Pier tidak berlaku.",
  "music.appleMusic.empty":
    "Perpustakaan iTunes Anda masih kosong. Tambahkan lagu atau playlist di iTunes, lalu segarkan.",
  "music.appleMusic.connecting":
    "Membaca perpustakaan iTunes Anda. Jika besar, ini bisa memakan beberapa menit.",
  "music.appleMusic.missing":
    "iTunes tidak ditemukan di PC ini. Pier membaca dan memutar perpustakaan Apple Music Anda melalui iTunes untuk Windows.",
  "music.appleMusic.unreachable":
    "Pier tidak dapat menjangkau iTunes. Buka iTunes, lalu coba lagi.",
  "music.appleMusic.timeout":
    "iTunes terlalu lama merespons. Periksa apakah ada pesan yang ditampilkan, lalu coba lagi.",
  "music.appleMusic.failed": "iTunes tidak dapat melakukannya. Coba lagi.",
  "music.appleMusic.gone":
    "Lagu ini tidak ada lagi di perpustakaan iTunes Anda. Segarkan Apple Music.",
  "music.appleMusic.wontStart":
    "iTunes tidak memulai lagu ini. Buka iTunes dan pastikan Anda sudah masuk, langganan aktif, dan lagu dapat diputar di sana.",
  "music.appleMusic.outside":
    "Apple Music diputar di dalam iTunes, jadi tidak dapat digunakan di sini.",
  "music.cast.appleMusic":
    "Apple Music diputar di dalam iTunes dan tidak dapat dikirim dari Pier. Gunakan AirPlay di iTunes.",
};

export default { ...appleMusic, ...windowsTexts(onWindows) };
