# Aplikasi mobile (Android APK/AAB dan iOS)

Pendekatan: **PWA + Capacitor**. UI dan logika sama dengan web (`../web`), jadi satu basis kode. Model pose dan wasm sudah dibundel
lokal di `web/vendor`, sehingga aplikasi dapat berjalan offline setelah terpasang. **Build native belum dijalankan pada pengembangan awal ini**
(butuh Android Studio / Xcode); langkah berikut adalah prosedur standar Capacitor yang perlu Anda verifikasi di perangkat.

## Opsi tercepat: PWA
Sajikan `web/` lewat **https** (kamera mewajibkan konteks aman). Di Chrome Android pilih *Install app*; di Safari iOS *Share > Add to Home Screen*.

## APK/AAB Android
Prasyarat: Node.js, JDK dan Android Studio (SDK). Periksa persyaratan versi pada dokumentasi Capacitor 9 sebelum memulai.
```bash
cd mobile
npm install
npm run sync:web            # menyalin ../web ke www (tanpa sw.js)
npm run add:android         # sekali saja
npm run sync
npm run open:android        # buka di Android Studio
```
1. Pada `android/app/src/main/AndroidManifest.xml` pastikan ada `<uses-permission android:name="android.permission.CAMERA" />` dan
   `<uses-feature android:name="android.hardware.camera" android:required="false" />`.
2. Android Studio: *Build > Build Bundle(s)/APK(s) > Build APK(s)* untuk uji, atau *Generate Signed Bundle* (AAB) untuk Play Store. Simpan keystore di luar repo.
3. Uji di perangkat nyata: izin kamera muncul saat "Mulai kamera", kerangka mengikuti gerakan, dan FPS memadai. Bila `getUserMedia` ditolak di WebView, periksa izin CAMERA dan konfigurasi WebChromeClient Capacitor.

## iOS
Butuh macOS + Xcode. `npm run add:ios && npm run sync && npm run open:ios`. Tambahkan pada `Info.plist`:
`NSCameraUsageDescription` = "Kamera dipakai untuk membaca titik tubuh Anda di perangkat. Gambar tidak disimpan atau dikirim."
Verifikasi `getUserMedia` di WKWebView pada perangkat dan versi iOS yang Anda targetkan.

## Alamat server
Aplikasi native tidak memakai origin yang sama dengan server. Di Profil > Lanjutan isi **Alamat API** (mis. `https://api.contoh.id`)
dan tambahkan origin aplikasi (`https://localhost` untuk Android, `capacitor://localhost` untuk iOS) ke `CORS_ORIGINS` backend.
Fitur analisis tidak butuh server sama sekali.

## Alternatif jika performa kurang
Model berjalan di WebView. Bila FPS tidak memadai pada ponsel kelas bawah, pertimbangkan MediaPipe Tasks native (Android/iOS) di balik antarmuka
`PoseProvider` yang sama (lihat `ARSITEKTUR.md`).
