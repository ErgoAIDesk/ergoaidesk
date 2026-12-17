# Arsitektur

```
Peramban / WebView (Capacitor)                          Server (opsional)
┌───────────────────────────────────────────┐           ┌──────────────────────────┐
│ UI (vanilla ES modules, tanpa build)      │           │ FastAPI  /api/v1         │
│  ├ analysis-view  kamera / unggah         │  hasil    │  auth (scrypt + JWT)     │
│  ├ PoseProvider ──► MediaPipe BlazePose   │  angka    │  sessions (CRUD, PDF)    │
│  │      (wasm + tflite lokal, WebGL)      │ ───────►  │ SQLAlchemy → PostgreSQL  │
│  ├ analysis/  geometri, ergonomi, kualitas│  (tanpa   │ (SQLite untuk dev/tes)   │
│  ├ skeleton.js  render kerangka dinamis   │   foto)   │ serve ../web (opsional)  │
│  └ store.js  localStorage (hasil, bukan foto)│        └──────────────────────────┘
└───────────────────────────────────────────┘
```

## Tampak dan peta keterlihatan
`measure(frame, view)` bercabang ke `measureLateral` atau `measureSuperior` (`analysis/ergonomics.js`); urutan aspek per tampak ada di `THRESHOLDS.orders`, aspek langsung di `THRESHOLDS.liveIds`, dan kecocokan sudut kamera di `viewStateOf()` (lateral: rasio jarak bahu; superior: rasio panjang badan/lebar bahu).
`analysis/coverage.js` (`buildCoverage`) menghasilkan peta keterlihatan per bagian tubuh kiri/kanan beserta alasan dan aspek terdampak; `ui/coverage-view.js` menampilkannya, dan hasilnya disimpan pada `result.coverage` serta dikirim ke API (`view`, `coverage`).
**Beranda 3D.** `ui/hero3d.js`: `buildBody` (kinematika dari lima sudut), `makeCamera` (proyeksi perspektif; yaw/pitch), `Hero3D` (kanvas, seret/keyboard, tampak, preset, slider). Status memakai `THRESHOLDS.metrics[id].ok`. Berhenti menggambar saat tidak terlihat/tab tersembunyi; gerak berkurang dihormati (`prefers-reduced-motion`). Diuji geometrinya di `tests/analysis.test.mjs`.
**Pembaruan otomatis.** `sw.js` memvalidasi ulang berkas aplikasi (`cache: "no-cache"`), model/wasm cache-first. Workflow Pages mengganti `VERSION` dengan hash commit; `main.js` memeriksa pembaruan saat aplikasi kembali ke depan dan memuat ulang sekali bila SW baru mengambil alih, kecuali saat `#/analisis`, `#/hasil`, `#/sesi` terbuka (menunggu perpindahan halaman).
**Sesi & banyak foto.** `analysis/session.js`: `classifyView` (heuristik tampak), `analyzeFrame` (kalibrasi → ukur → kualitas → agregat → hasil), `buildSession` (mengelompokkan per tampak + asimetri antar-foto). Sesi disimpan sebagai satu rekaman `kind:"session"` di localStorage (hasil per foto tertanam, tanpa gambar), dibuka di `#/sesi/<id>` oleh `ui/session-view.js`. **Kalibrasi** (`analysis/calibration.js`): `rollFromLine`/`rotateFrame` untuk penanda, `attitudeFromEuler`/`assessAttitude` untuk sensor. Data `calibration` hanya lokal; payload API tidak berubah. Ambang di `CAL` dan `THRESHOLDS.lateralAsymmetry`.
Menambah tampak baru: tambahkan metrik + urutan di `thresholds.js`, cabang pengukuran, aturan `viewStateOf`, `APPLIES`/`SUPERIOR_SKIP` setara di `coverage.js`, dan gambar di `skeleton.js`.

## Modul pose yang dapat diganti
`web/js/pose/mediapipe-provider.js` mendefinisikan antarmuka:
`name, version, isSimulated, init(), detect(source,{isStatic}) → {landmarks[33], width, height} | null, setComplexity(), reset(), dispose()`.
Titik memakai indeks BlazePose 33 titik dan koordinat ternormalisasi (`landmarks.js`). Untuk mengganti model (mis. MediaPipe Tasks `PoseLandmarker`,
MoveNet, atau model server): buat kelas provider baru yang memetakan keluarannya ke format itu, lalu ganti satu baris di `analysis-view.js`
(`getProvider`). UI, penilaian, dan backend tidak berubah. `demo-provider.js` adalah contoh provider paling kecil.
Model yang dibundel: pose-js 0.5.1675469404 (Apache-2.0) dengan `pose_landmark_lite` dan `full`.
Catatan: solusi JS "legacy" ini tidak lagi dikembangkan aktif oleh Google; provider `PoseLandmarker` Tasks adalah jalur peningkatan yang dianjurkan.

## Alur data satu frame
`detect` → One-Euro smoothing (`one-euro.js`) → `measure` (sudut mentah + keyakinan per metrik, pilih sisi terlihat, arah hadap, rasio sudut samping) →
`assessQuality` (gerbang) → `evaluate` (status, basis, alasan, rekomendasi) → `drawPose`. Perekaman 3 detik mengumpulkan `measure` lalu `aggregate` (median, cakupan, sebaran).
Status: `sesuai | perlu_diperhatikan | belum_dapat_dinilai`; basis: `terdeteksi | perkiraan | dilaporkan | tidak_dapat_dinilai`.
Nilai tidak terdeteksi tidak pernah diisi (`value: null`).

## Konfigurasi ambang
`web/js/analysis/thresholds.js` (satu berkas, berversi): rentang per metrik, ambang keyakinan, sudut samping, kualitas. Tiap metrik membawa `basis` dan `verified`
(angka tertulis pada sumber atau bukan). Rekomendasi di `recommendations.js`. Edukasi di `content/education.js`.

## Keamanan
- Kata sandi: scrypt (N=2^14, r=8, p=1) + salt; verifikasi waktu-konstan; hash tiruan agar waktu respons tidak membocorkan akun.
- JWT HS256 dengan `exp` wajib; `SECRET_KEY` wajib (≥32 karakter) pada `ENV=production`, tidak ada rahasia di frontend.
- Kontrol akses: semua query sesi difilter `user_id`; pengguna lain mendapat 404.
- Validasi Pydantic ketat (enum status, batas panjang/jumlah, rentang angka); batas ukuran badan 128 KB; maks 1000 sesi/pengguna; idempoten via `client_id`.
- Pembatas percobaan login dalam memori (untuk multi-instance gunakan Redis/WAF).
- Header: CSP ketat (`script-src 'self' 'wasm-unsafe-eval'`, tanpa `unsafe-eval`), `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(self)`, `Cache-Control: no-store` pada API.
- Semua teks dinamis di UI dibuat lewat DOM (`textContent`), bukan `innerHTML`; teks PDF di-escape.
- Token disimpan di localStorage (risiko bila ada XSS; CSP dan DOM-aman mengurangi). Alternatif: cookie HttpOnly + CSRF bila diperlukan.
- Risiko yang diketahui: rate limit tidak terdistribusi; tidak ada verifikasi email, reset kata sandi, atau MFA; tidak ada audit log. Tambahkan sebelum produksi.
