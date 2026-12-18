# Login, penyimpanan data, dan mode tamu

## Perilaku
Saat aplikasi (web atau APK, yang memuat situs yang sama) dibuka, pengguna **harus memilih** salah satu:

| Pilihan | Penyimpanan hasil | Lama |
|---|---|---|
| Masuk / Daftar | Riwayat akun disimpan, terpisah per akun | sampai dihapus pengguna |
| Lanjutkan sebagai tamu | `sessionStorage` (memori sesi peramban) | hilang saat tab/aplikasi ditutup; dibuang otomatis bila >12 jam; dibuang saat "Akhiri mode tamu" |

Mode tamu memperlihatkan banner kuning permanen dan tombol "Simpan sementara". Tamu yang kemudian masuk ditawari **memindahkan**
data sementara ke akun. Hasil yang belum disimpan di layar tetap ada saat pindah dari tamu ke akun (mis. analisis dulu, masuk kemudian).

Catatan tafsir: permintaan awal ("harus login" sekaligus "jika tidak login datanya sementara") dipadukan menjadi *gerbang login dengan jalur tamu*.
Bila jalur tamu tidak diinginkan, hapus tombol "Lanjutkan sebagai tamu" di `web/js/ui/auth-view.js`; selebihnya tidak berubah.

## Dua jenis akun
Aplikasi memeriksa `GET /api/v1/health` (batas 4 detik) lalu memilih:

1. **Akun server (cloud)**: bila backend FastAPI terjangkau. Pendaftaran/masuk lewat API, token JWT, hasil disinkronkan otomatis ke server (`saveCloud` aktif),
   riwayat dapat dibuka dari perangkat lain. Kata sandi di server di-hash scrypt.
2. **Akun di perangkat (local)**: bila server tidak ada (kondisi GitHub Pages saat ini). Kata sandi di-hash PBKDF2-SHA256 (210.000 iterasi, garam acak) lewat WebCrypto
   dan disimpan di `localStorage`; riwayat disimpan per akun.

### Batasan akun di perangkat (jujur)
- Tidak ikut ke perangkat/peramban lain; tidak ada pemulihan kata sandi; menghapus data situs menghapus akun.
- Ini **pemisahan data antar-pengguna di dalam aplikasi, bukan enkripsi**: orang yang menguasai perangkat dan membuka alat pengembang dapat membaca
  `localStorage`. Pembatas percobaan masuk (8 gagal/15 menit) berjalan di memori dan hanya memperlambat tebakan lewat antarmuka.
- Riwayat dari versi sebelum ada akun (`ergo.history.v1`) dipindahkan sekali ke akun pertama yang masuk di perangkat itu.
- "Keluar" tidak menghapus riwayat akun dari perangkat (agar akun lokal tidak kehilangan data). Di perangkat bersama, gunakan Riwayat > Hapus semua sebelum keluar,
  atau Profil > Hapus akun.

## Mengaktifkan akun server
GitHub Pages hanya hosting statis, jadi backend harus dipasang terpisah (Docker/VM/PaaS apa pun). `backend/Dockerfile` dan `docker-compose.yml` **belum diuji di lingkungan Docker**;
backend sendiri diuji dengan pytest dan dijalankan lewat `uvicorn` lokal.

1. Pasang backend dengan variabel lingkungan: `ENV=production`, `SECRET_KEY` (acak, ≥32 karakter), `DATABASE_URL` (mis. PostgreSQL),
   `CORS_ORIGINS=https://ergoaidesk.github.io` (dan `https://localhost` bila APK mode bundle). Wajib HTTPS.
2. Isi `DEFAULT_API_BASE` di `web/js/config.js` dengan alamat backend (mis. `https://api.contoh.id`), lalu push. APK tidak perlu dibangun ulang (memuat situs).
3. Pengguna yang sudah punya akun lokal **tidak otomatis pindah** ke akun server; akun server dibuat baru dan riwayat lokal lama tetap di perangkat.
4. Kebijakan privasi (`#/privasi`) dan `docs/PRIVASI.md` perlu disesuaikan dengan penyelenggara sebenarnya (UU PDP).

## Yang belum diverifikasi
- Perilaku `sessionStorage` pada WebView Android saat aplikasi dimatikan paksa/dipulihkan sistem (diharapkan terhapus; belum diuji di ponsel).
- Keamanan penyimpanan token di `localStorage` terhadap XSS (CSP ketat hanya berlaku bila dilayani backend; Pages tidak menambahkan header CSP).
- Ketahanan backend di bawah beban dan pembatas login multi-instance (pembatas ada di memori satu proses).
