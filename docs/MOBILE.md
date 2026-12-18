# Aplikasi mobile (Android APK/AAB dan iOS)

Pendekatan: **PWA + Capacitor**. UI dan logika sama dengan web (`../web`), jadi satu basis kode. Model pose dan wasm sudah dibundel
lokal di `web/vendor`, sehingga aplikasi dapat berjalan offline setelah terpasang. **Build native belum dijalankan pada pengembangan awal ini**
(butuh Android Studio / Xcode); langkah berikut adalah prosedur standar Capacitor yang perlu Anda verifikasi di perangkat.

## Opsi tercepat: PWA
Sajikan `web/` lewat **https** (kamera mewajibkan konteks aman). Di Chrome Android pilih *Install app*; di Safari iOS *Share > Add to Home Screen*.

## APK Android yang tersinkron otomatis (alur A, default)
`mobile/capacitor.config.json` memakai `server.url = https://ergoaidesk.github.io/ergoaidesk/`: APK hanya cangkang yang memuat situs GitHub Pages. Akibatnya:
- **Perbaikan pada `web/`**: `git push` → alur "Terbitkan web ke GitHub Pages" → semua APK terpasang memuat versi baru pada pembukaan berikutnya. Tidak perlu membangun atau memasang ulang APK.
- **APK dibangun sekali**: Actions → "Bangun APK Android" → Run workflow. Hasilnya muncul di Releases (`apk-terbaru`) dan sebagai artifact. Alur ini juga berjalan otomatis bila folder `mobile/` berubah (mis. izin, ikon, versi), bukan saat `web/` berubah.
- **Tema dan beranda 3D ikut otomatis** karena APK memuat situs yang sama (ikon peluncur APK baru berubah setelah APK dibangun ulang).
- **Offline**: setelah sekali berhasil dibuka, service worker menyimpan cangkang dan model pose (cache-first) sehingga aplikasi dapat dibuka tanpa jaringan. Pembukaan pertama wajib online; bila gagal, tampil `mobile/fallback/offline.html`.
- **Dengan mesin lokal**: `cd mobile && npm install && npm run add:android && npm run build:apk` (butuh Node 24, JDK 21, Android SDK).

Batasan yang perlu Anda ketahui:
- Dokumentasi Capacitor menandai `server.url` dan `allowNavigation` "tidak ditujukan untuk produksi" (dirancang untuk live-reload). Untuk dibagikan langsung ini wajar, tetapi untuk Google Play Anda perlu memeriksa kebijakan toko; pertimbangkan mode bundle di bawah.
- Aplikasi bergantung pada GitHub Pages; bila situs tidak aktif, pengguna melihat halaman cadangan.
- APK debug memakai kunci debug sementara milik runner: setiap build bertanda tangan berbeda, jadi memasang di atas versi lama gagal (hapus dahulu). Untuk tanda tangan tetap, buat keystore sendiri dan simpan di Secrets (belum dibuatkan).
- Halaman `offline.html` lokal tidak memiliki akses plugin Capacitor (aplikasi ini tidak memakai plugin).
- **Belum pernah dibangun atau diuji pada perangkat.** Yang terverifikasi hanya: `npx cap add android` pada Node 24 menghasilkan proyek dengan `server.url` dan `offline.html` di aset, serta skrip izin kamera bekerja dan idempoten. Build Gradle, izin kamera di WebView, dan perilaku offline belum dicoba.

### Mode bundle (aplikasi berjalan dari berkas lokal)
Hapus `url`, `allowNavigation`, dan `errorPath` dari `server` di `capacitor.config.json`, lalu jalankan `npm run sync:bundle` (menyalin seluruh `web/` tanpa `sw.js`) sebelum `npx cap sync`. Perbaikan web baru sampai ke pengguna setelah APK dibangun dan dipasang ulang.

## Langkah manual di Android Studio (opsional)
Prasyarat: Node.js 24, JDK 21 dan Android SDK.
```bash
cd mobile
npm install
npm run add:android         # sekali saja (juga menambah izin kamera)
npm run sync
npm run open:android        # buka di Android Studio
```
Uji di perangkat nyata: izin kamera muncul saat "Mulai kamera", kerangka mengikuti gerakan, dan FPS memadai. Bila `getUserMedia` ditolak di WebView, periksa izin CAMERA dan konfigurasi WebChromeClient Capacitor. Simpan keystore di luar repo.

## iOS
Butuh macOS + Xcode. `npm run add:ios && npm run sync && npm run open:ios`. Tambahkan pada `Info.plist`:
`NSCameraUsageDescription` = "Kamera dipakai untuk membaca titik tubuh Anda di perangkat. Gambar tidak disimpan atau dikirim."
Verifikasi `getUserMedia` di WKWebView pada perangkat dan versi iOS yang Anda targetkan.

## Alamat server
Aplikasi native tidak memakai origin yang sama dengan server. Di Profil > Lanjutan isi **Alamat API** (mis. `https://api.contoh.id`)
dan tambahkan origin aplikasi (`https://localhost` untuk Android, `capacitor://localhost` untuk iOS) ke `CORS_ORIGINS` backend.
Fitur analisis tidak butuh server sama sekali. Login wajib (atau mode tamu) juga bekerja tanpa server memakai akun di perangkat; lihat `docs/AKUN.md`.

## Alternatif jika performa kurang
Model berjalan di WebView. Bila FPS tidak memadai pada ponsel kelas bawah, pertimbangkan MediaPipe Tasks native (Android/iOS) di balik antarmuka
`PoseProvider` yang sama (lihat `ARSITEKTUR.md`).
