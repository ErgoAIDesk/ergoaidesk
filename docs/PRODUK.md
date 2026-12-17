# Ringkasan kebutuhan produk dan asumsi

**Produk:** Ergo AI Desk, skrining awal kesesuaian workstation bagi pengguna komputer, memakai pose estimation real-time (kamera) atau dari foto unggahan.
**Pengguna:** pekerja kantor, mahasiswa/pekerja jarak jauh, petugas K3/ergonom (ringkasan skrining).
**Bahasa:** Indonesia (utama); Inggris tersedia sebagian (`web/js/i18n/en.js`), kunci yang belum diterjemahkan otomatis jatuh ke Indonesia.

## Asumsi yang saya ambil (silakan koreksi)
1. Platform: web responsif (PWA) sebagai basis, backend FastAPI, mobile via Capacitor (satu basis kode).
2. Pemrosesan pose di perangkat pengguna; gambar tidak pernah disimpan atau dikirim. Server hanya menyimpan angka hasil, itu pun opsional.
3. Kamera dari samping; hanya sisi tubuh yang paling terlihat yang dianalisis.
4. Rentang ergonomi adalah nilai awal yang dapat dikonfigurasi dan ditinjau ahli, bukan batas aman/tidak aman.
5. Jarak monitor, tinggi monitor, kontak punggung, dan penyangga kaki tidak dapat diukur dari satu gambar; diisi manual.
6. Tidak ada login pihak ketiga; akun hanya email + kata sandi, bersifat opsional.

## Tampak foto dan keterangan bagian tubuh
Pengguna memilih **tampak samping** atau **tampak atas** pada halaman Analisis. Tiap tampak punya aspek, panduan posisi kamera, dan gerbang kualitas sendiri.
Bagian tubuh yang tidak dapat dianalisis dijelaskan alasannya: di luar/terpotong bingkai, kemungkinan tertutup atau keyakinan rendah, sisi jauh dari kamera (hanya satu sisi dinilai dari samping), atau memang tidak dapat dinilai dari tampak itu (mis. sudut siku dari atas). Keterangan tampil langsung saat analisis, di Hasil, dan di PDF.

## Banyak foto, kalibrasi, asimetri
Unggah beberapa foto sekaligus; tampak dikenali otomatis dan dapat dikoreksi per foto. Hasil sesi dipisahkan per tampak. Asimetri kiri–kanan dinilai dalam satu foto atas dan antar-foto samping. Kalibrasi sudut kamera lewat penanda garis/koreksi putaran (foto) atau sensor ponsel (kamera langsung). Semua berstatus perkiraan dan belum divalidasi (lihat `VALIDASI.md`).

## Peta halaman
`#/` Beranda · `#/analisis` Analisis (kamera/unggah, panduan posisi, kualitas, nilai sementara, data tambahan) · `#/hasil/<id|baru>` Hasil ·
`#/riwayat` Riwayat (daftar, perbandingan 2 sesi, hapus) · `#/edukasi` Edukasi · `#/profil` Profil (akun, pengaturan, hapus akun) · `#/privasi` Pemberitahuan privasi.
Navigasi utama: Beranda, Analisis, Riwayat, Edukasi, Profil (bar bawah di ponsel, sisi kiri di desktop).

## Alur pengguna
Beranda (tujuan, privasi, batasan) → Analisis → dialog persetujuan privasi → panduan posisi → izin kamera (hanya saat tombol ditekan) →
indikator kualitas langsung (cahaya, kestabilan, jarak, tubuh terlihat, sudut samping) → analisis diblokir dengan alasan bila syarat belum terpenuhi →
rekam 3 detik (median) atau analisis foto → Hasil (status, alasan, keyakinan, rekomendasi, keterbatasan) → Simpan / cetak PDF / ulang / hapus.

## Kriteria penerimaan → status
| Kriteria | Status |
|---|---|
| Tujuan & batas dipahami sebelum kamera | ✔ dialog persetujuan + beranda |
| Alur analisis dari perangkat yang didukung | ✔ web (diuji headless); mobile belum diuji di perangkat |
| Tidak menampilkan jarak/kontak sebagai fakta bila tak terukur | ✔ diuji unit |
| Hasil menyebut dinilai/tidak dinilai & keyakinan | ✔ |
| Hapus sesi & data tersimpan | ✔ lokal & server (diuji) |
| Halaman utama dapat dipakai di ponsel & desktop | ✔ diperiksa pada 390 px dan 1280 px |
| Semua tombol & navigasi berfungsi | ✔ alur utama diuji; belum audit penuh pembaca layar |
| Data demo berlabel | ✔ "SIMULASI" pada kanvas, hasil, riwayat, PDF |
| Tanpa diagnosis/klaim efektivitas | ✔ |
