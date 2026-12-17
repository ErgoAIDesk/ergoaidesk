# Privasi dan penanganan data (untuk penyelenggara)

Teks yang dilihat pengguna ada di `#/privasi` dan dialog persetujuan. **Itu templat awal**: sesuaikan dengan kebijakan organisasi dan hukum yang berlaku
(mis. UU Pelindungan Data Pribadi) dan tinjau oleh pihak hukum/DPO sebelum rilis. Data kesehatan/kerja dapat tergolong sensitif.

| Data | Di mana | Berapa lama | Cara hapus |
|---|---|---|---|
| Frame kamera / foto | hanya memori peramban saat dianalisis | dibuang segera | otomatis; kamera dimatikan saat berhenti/pindah halaman/tab tersembunyi |
| Hasil analisis (angka, status, titik kerangka, isian manual) | localStorage perangkat bila pengguna menekan Simpan | sampai dihapus | Riwayat > hapus sesi / hapus semua |
| Hasil di server | PostgreSQL bila pengguna masuk **dan** mengaktifkan sinkronisasi | sampai dihapus | hapus sesi, atau Profil > Hapus akun (menghapus semua sesi) |
| Email, hash kata sandi | server, bila membuat akun | sampai akun dihapus | Hapus akun |
| Persetujuan privasi | localStorage (versi + waktu) | sampai dicabut | Profil > Cabut persetujuan |

- Foto/video **tidak pernah** dikirim ke server, tidak disimpan, tidak disertakan dalam PDF, dan **tidak** dipakai untuk melatih model. Tidak ada opsi untuk itu; bila kelak ditambahkan harus berupa persetujuan terpisah, eksplisit, default mati.
- Izin kamera hanya diminta saat pengguna menekan "Mulai kamera".
- Tidak ada analitik pihak ketiga, font/CDN eksternal, atau skrip jarak jauh: seluruh aset (termasuk model) dilayani dari origin sendiri.
- Titik kerangka tersimpan adalah koordinat ternormalisasi 21 titik; wajah tidak direkonstruksi, tetapi data pose dapat tetap bersifat pribadi. Perlakukan sebagai data pribadi.
- Produksi: pakai HTTPS, enkripsi disk/basis data, pencadangan terenkripsi, batas retensi, dan prosedur permintaan hak subjek data.
