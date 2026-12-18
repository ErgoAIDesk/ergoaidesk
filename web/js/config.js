// Konfigurasi publik (bukan rahasia). Isi DEFAULT_API_BASE dengan alamat backend setelah backend dipasang,
// mis. "https://api.contoh.id". Kosong = deteksi server yang sama; bila tidak ada, aplikasi memakai akun di perangkat.
export const DEFAULT_API_BASE = "";
export const GUEST_TTL_MS = 12 * 60 * 60 * 1000;   // data tamu lebih tua dari ini dibuang saat aplikasi dibuka
export const MIN_PASSWORD = 10;
