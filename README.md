# Ergo AI Desk

Skrining awal ergonomi workstation untuk pengguna komputer. Kamera dari samping atau foto unggahan → titik tubuh (MediaPipe BlazePose, berjalan **di perangkat**) →
kerangka dinamis yang mengikuti gerakan + sudut siku, pinggul, lutut, leher, batang tubuh, dsb. → status berbasis rentang yang dapat dikonfigurasi, dengan alasan dan tingkat keyakinan.
Ini alat edukasi/skrining, **bukan** alat diagnosis dan tidak menggantikan penilaian ergonom/K3.

## Dua tampak foto
- **Tampak samping (lateral):** sudut siku, pinggul, lutut, kemiringan badan, kepala, lengan atas/bawah, pergelangan, paha, betis, kaki pada satu sisi tubuh.
- **Tampak atas (superior):** putaran garis bahu terhadap sumbu kamera, putaran kepala terhadap bahu, dan lengan atas mengembang ke samping. Sudut pada bidang vertikal (siku, pinggul, lutut) **tidak dapat** dinilai dari atas dan dinyatakan demikian.
- **Beranda interaktif dengan model 3D:** pekerja duduk dalam 3D (tanpa pustaka, kanvas), dapat diseret/diputar, tombol tampak Samping/Atas/Belakang/Depan, contoh postur (seimbang, membungkuk, layar terlalu rendah, papan ketik terlalu rendah) dan slider sudut siku/pinggul/lutut/badan/kepala dengan status yang memakai ambang aplikasi. Ini ilustrasi, bukan hasil analisis. Tema biru cerah dengan aksen pink, kuning, cyan, dan ungu.
- **Pembaruan otomatis:** setiap `git push` yang mengubah `web/` diterbitkan ke GitHub Pages dengan versi service worker dari hash commit; aplikasi (web/PWA/APK yang memuat Pages) memeriksa versi baru saat dibuka dan memuat ulang di layar yang aman.
- **Banyak foto sekaligus + tampak otomatis:** pilih beberapa foto di halaman Analisis (maks. 12). Aplikasi menebak tampak tiap foto (heuristik), Anda dapat mengubahnya per foto, lalu "Analisis semua foto" membuka ringkasan sesi yang **memisahkan hasil tampak samping dan tampak atas**. Sesi dapat disimpan ke Riwayat (`#/sesi/<id>`).
- **Asimetri kiri–kanan:** dalam satu foto atas (lengan mengembang, jarak siku, posisi tangan, pergeseran kepala) dan antar-foto samping kiri vs kanan. Selalu berstatus perkiraan.
- **Kalibrasi sudut kamera:** (a) penanda garis horizontal pada foto atau koreksi putaran numerik, yang memutar titik tubuh sebelum dihitung; (b) sensor orientasi ponsel (waterpass + peringatan) pada kamera langsung. Kemiringan ke atas/bawah tidak dapat dikoreksi dari foto; hanya ditandai.
- **Peta keterlihatan bagian tubuh:** di halaman Analisis (langsung), di Hasil, dan di PDF. Setiap bagian ditandai jelas / kurang jelas / tidak terlihat / tidak dinilai pada tampak ini, lengkap dengan alasan (di luar bingkai, tertutup, keyakinan rendah, sisi jauh dari kamera, atau sudutnya tidak terlihat dari tampak itu) dan aspek yang terdampak.

## Alamat publik (GitHub Pages)
- Situs: **https://ergoaidesk.github.io/ergoaidesk/** (membuka `web/`). Berkas `index.html` + `.nojekyll` di akar repo mengalihkan ke `web/`, jadi berfungsi dengan pengaturan Pages **Deploy from a branch → main → / (root)** maupun **GitHub Actions**.
- Dengan sumber **GitHub Actions**, aplikasi dilayani langsung di akar situs, dan versi service worker diganti hash commit sehingga aplikasi memuat ulang otomatis saat ada versi baru. Dengan sumber **branch**, pembaruan tetap tampil pada pembukaan berikutnya (berkas divalidasi ulang ke server), tetapi tanpa muat ulang otomatis.
- Folder `web/` mandiri: dapat diunggah apa adanya ke hosting statis mana pun (Netlify, Cloudflare Pages, Firebase Hosting, atau server sendiri) selama memakai **HTTPS** (kamera mewajibkannya).

## Status jujur
| Bagian | Status |
|---|---|
| Web app (kamera real-time, unggah foto, hasil, riwayat, PDF, edukasi, profil) | Dibangun, diuji headless Chrome (model sungguhan di foto; kamera palsu) |
| Logika sudut/status + tampak atas + peta keterlihatan | 44 uji unit lolos |
| Login wajib + mode tamu (data sementara) + akun server/akun di perangkat | 13 uji unit (akun, pemisahan data, tamu) + alur peramban headless (daftar, masuk, keluar, simpan, tamu, pindah data, akun server lewat FastAPI lokal). Belum diuji di ponsel nyata |
| Backend FastAPI (auth, sesi, PDF, hapus akun, tampak + keterlihatan, migrasi kolom) | 16 uji pytest; uji integrasi UI sebelum fitur tampak atas |
| Tampak atas pada orang nyata dari kamera di atas | **Belum diuji**: tidak ada foto atas nyata; model pose tidak dilatih khusus untuk tampak atas; rentangnya nilai awal tanpa sumber |
| Akurasi sudut duduk dari samping pada foto/orang nyata | **Belum divalidasi** (lihat `docs/VALIDASI.md`) |
| APK Android (debug) | Dibangun oleh GitHub Actions dan dimuat dari situs Pages; **belum diuji di ponsel nyata**. AAB/IPA belum dibangun (`docs/MOBILE.md`) |
| Docker / docker-compose | **Belum diuji** |
| Ambang ergonomi | Nilai awal; siku/paha-badan merujuk OSHA, sisanya belum diverifikasi dan belum ditinjau ahli |
| Bahasa Inggris | Sebagian |

## Menjalankan (lokal)
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --port 8000          # lalu buka http://localhost:8000
```
Kamera hanya jalan di `localhost` atau HTTPS. Tanpa backend (hanya front-end): `cd web && python3 -m http.server 8080`.
Tidak punya kamera/sedang uji? Pilih **Mode simulasi** di halaman Analisis (data berlabel SIMULASI).

Produksi: atur `ENV=production`, `SECRET_KEY` (≥32 karakter acak), `DATABASE_URL` (PostgreSQL), `CORS_ORIGINS`; pasang di belakang HTTPS. Lihat `.env.example`, `db/schema.sql`, `docker-compose.yml`.

## Tes
```bash
npm test                      # 57 uji (analisis + akun/penyimpanan; Node ≥ 20)
cd backend && python3 -m pytest -q   # 16 uji API
```

## Struktur
```
web/        PWA tanpa build (ES modules); analysis/ = logika, pose/ = penyedia model, ui/ = tampilan; vendor/ = model MediaPipe lokal
backend/    FastAPI + SQLAlchemy (app/, tests/)
mobile/     pembungkus Capacitor (APK/IPA)
db/         skema PostgreSQL
docs/       PRODUK, ARSITEKTUR, API, PRIVASI, VALIDASI, MOBILE, AKUN, BAHASA (ID/EN dan efek tampilan)
```

## Mengubah hal penting
- **Ambang/rentang:** `web/js/analysis/thresholds.js` (naikkan `version`, isi `reviewStatus` setelah ditinjau ahli).
- **Ganti model pose:** buat `PoseProvider` baru (`docs/ARSITEKTUR.md`).
- **Teks edukasi/rekomendasi:** `web/js/content/education.js`, `web/js/analysis/recommendations.js`.

## Aturan produk yang ditegakkan di kode
Jarak monitor dan kontak punggung tidak pernah disimpulkan dari gambar; nilai yang tak terdeteksi tidak diisi; leher/pergelangan/kaki dibatasi "perkiraan";
tidak ada label mutlak aman/tidak aman; foto tidak disimpan/dikirim/dipakai melatih; data demo selalu berlabel; tanpa rahasia di front-end.

Lisensi model: MediaPipe (Apache-2.0). Tentukan lisensi proyek sendiri sebelum distribusi.
