// Ambang ergonomi Ergo AI Desk.
// PENTING: ini adalah NILAI AWAL yang dapat dikonfigurasi dan harus ditinjau oleh ahli
// (ergonom / petugas K3). Angka-angka ini bukan kebenaran universal dan bukan batas aman/tidak aman.
// Ubah berkas ini (atau muat konfigurasi dari server) tanpa menyentuh logika analisis.

export const THRESHOLDS = {
  version: "2026.12-awal-3",
  reviewStatus: "belum ditinjau ahli",

  // Kepercayaan deteksi titik tubuh (visibility 0..1 dari model pose).
  confidence: {
    detected: 0.6,   // >= ini : "terdeteksi"
    estimated: 0.4,  // antara estimated dan detected : "perkiraan"; di bawah estimated : "tidak dapat dinilai"
    coreVisible: 0.5 // titik inti yang wajib terlihat sebelum analisis dimulai
  },

  // Rasio jarak antar-bahu (horizontal) terhadap panjang badan. Kecil = tampak samping.
  sideView: { ok: 0.45, doubtful: 0.7 },

  // Tampak atas (superior): rasio panjang badan (bahu–pinggul) terhadap lebar bahu pada gambar 2D.
  // Dari atas, badan memendek (foreshortening), sehingga rasio kecil. Ini HEURISTIK awal yang belum divalidasi;
  // aplikasi tidak dapat memastikan posisi kamera dari titik tubuh saja.
  topView: { doubtful: 1.1, bad: 1.6 },

  // Kualitas gambar
  quality: {
    superiorSpanMin: 0.22, // lebar/tinggi sebaran titik tubuh atas terhadap sisi pendek bingkai
    superiorSpanMax: 0.98,
    brightnessMin: 55,
    brightnessMax: 215,
    jitterGood: 0.006,    // rata-rata gerak titik per frame (satuan ternormalisasi)
    jitterBad: 0.02,
    bodyHeightMin: 0.35,  // tinggi tubuh terdeteksi / tinggi bingkai
    bodyHeightMax: 0.98
  },

  // Rentang awal per metrik. ok = [min, maks] dalam derajat (kecuali dinyatakan lain).
  // basis: asal angka. verified=true hanya jika angkanya tertulis pada sumber yang sudah diperiksa.
  metrics: {
    elbow:   { label: "Sudut siku", ok: [90, 120], unit: "°", cap: null,
               basis: "OSHA Computer Workstations eTool: siku ditekuk antara 90 dan 120 derajat.", verified: true },
    hip:     { label: "Sudut pinggul (badan–paha)", ok: [90, 135], unit: "°", cap: null,
               basis: "OSHA: sudut paha–badan lebih dari 90°; duduk condong ke belakang 105–120°. Batas atas 135° adalah nilai awal.", verified: "sebagian" },
    knee:    { label: "Sudut lutut", ok: [90, 130], unit: "°", cap: null,
               basis: "OSHA tidak menyebut angka lutut (hanya lutut sekitar setinggi pinggul, kaki sedikit ke depan). Rentang ini nilai awal.", verified: false },
    trunk:   { label: "Kemiringan badan dari tegak", ok: [-30, 15], unit: "°", cap: null,
               basis: "OSHA: badan tegak atau sedikit condong ke belakang. Positif = condong ke depan. Nilai awal.", verified: "sebagian" },
    neck:    { label: "Posisi kepala terhadap bahu", ok: [-5, 25], unit: "°", cap: "perkiraan",
               basis: "OSHA: kepala sejajar dengan badan. Dihitung dari garis bahu–telinga terhadap tegak; positif = kepala maju. Nilai awal.", verified: "sebagian" },
    upperarm:{ label: "Lengan atas terhadap badan", ok: [0, 35], unit: "°", cap: null,
               basis: "OSHA: siku dekat dengan badan. Nilai awal.", verified: "sebagian" },
    forearm: { label: "Lengan bawah terhadap horizontal", ok: [-25, 25], unit: "°", cap: null,
               basis: "OSHA: lengan bawah kira-kira sejajar lantai. Toleransi ±25° adalah nilai awal.", verified: "sebagian" },
    wrist:   { label: "Pergelangan tangan (penyimpangan dari lurus)", ok: [0, 25], unit: "°", cap: "perkiraan",
               basis: "OSHA: tangan, pergelangan, dan lengan bawah lurus. Deteksi tangan oleh model kurang andal, sehingga paling tinggi 'perkiraan'.", verified: "sebagian" },
    thigh:   { label: "Kemiringan paha dari horizontal", ok: [-15, 30], unit: "°", cap: null,
               basis: "OSHA: paha kira-kira horizontal, lutut sekitar setinggi pinggul. Positif = lutut lebih rendah dari pinggul. Nilai awal.", verified: "sebagian" },
    shin:    { label: "Kemiringan betis dari tegak", ok: [-10, 35], unit: "°", cap: null,
               basis: "OSHA: kaki sedikit ke depan. Positif = pergelangan kaki lebih ke depan dari lutut. Nilai awal.", verified: "sebagian" },
    foot:    { label: "Telapak kaki (mendatar)", ok: [0, 20], unit: "°", cap: "perkiraan",
               basis: "Kemiringan tumit–ujung kaki. Tidak membuktikan telapak menapak lantai; hanya perkiraan postur kaki.", verified: false },
    // ---- Tampak atas (superior): sudut pada bidang datar (putaran), bukan bidang vertikal.
    // Semua rentang di bawah adalah NILAI AWAL yang belum diverifikasi pada sumber; OSHA hanya menyebut
    // postur netral dan siku dekat badan tanpa angka tampak atas.
    sh_rot:  { label: "Putaran garis bahu terhadap sumbu kamera", ok: [0, 15], unit: "°", cap: null, view: "superior",
               basis: "Nilai awal (belum diverifikasi): sudut garis bahu kiri–kanan terhadap garis mendatar gambar. Bermakna sebagai putaran badan hanya bila kamera sejajar dengan meja/monitor dan menghadap tegak lurus ke bawah.", verified: false },
    neck_rot:{ label: "Putaran kepala terhadap bahu", ok: [0, 20], unit: "°", cap: "perkiraan", view: "superior",
               basis: "Nilai awal (belum diverifikasi): selisih sudut garis telinga dan garis bahu. Titik telinga dari atas kurang andal, sehingga paling tinggi 'perkiraan'.", verified: false },
    upperarm_flare:{ label: "Lengan atas mengembang ke samping", ok: [0, 30], unit: "°", cap: "perkiraan", view: "superior",
               basis: "Nilai awal (belum diverifikasi): sudut lengan atas terhadap garis tegak lurus bahu (0° = sejajar badan, 90° = lurus ke samping). OSHA: siku dekat dengan badan, tanpa angka.", verified: false },
    // ---- Asimetri kiri–kanan (tampak atas, dalam satu foto). Nilai awal, belum diverifikasi pada sumber.
    asym_flare:{ label: "Asimetri lengan atas kiri–kanan", ok: [0, 10], unit: "°", cap: "perkiraan", view: "superior", kind: "asimetri",
               basis: "Nilai awal (belum diverifikasi): selisih sudut lengan atas kiri dan kanan terhadap tegak lurus bahu.", verified: false },
    asym_elbow:{ label: "Asimetri jarak siku dari garis tengah", ok: [0, 12], unit: "%", cap: "perkiraan", view: "superior", kind: "asimetri",
               basis: "Nilai awal (belum diverifikasi): selisih jarak siku kiri dan kanan dari titik tengah bahu, dalam persen lebar bahu.", verified: false },
    asym_wrist:{ label: "Asimetri posisi tangan kiri–kanan", ok: [0, 15], unit: "%", cap: "perkiraan", view: "superior", kind: "asimetri",
               basis: "Nilai awal (belum diverifikasi): selisih jarak pergelangan kiri dan kanan dari titik tengah bahu, dalam persen lebar bahu. Tangan bisa memang berbeda tugas (mis. mouse di satu sisi).", verified: false },
    head_shift:{ label: "Pergeseran kepala ke satu sisi", ok: [0, 10], unit: "%", cap: "perkiraan", view: "superior", kind: "asimetri",
               basis: "Nilai awal (belum diverifikasi): jarak titik tengah telinga dari titik tengah bahu, dalam persen lebar bahu.", verified: false },
    distance:{ label: "Jarak pandang ke monitor (diisi pengguna)", ok: [50, 100], unit: "cm", cap: null,
               basis: "Rentang awal umum; angka sumber belum diverifikasi pada proyek ini. Jarak tidak dapat diukur dari satu gambar tanpa kalibrasi.", verified: false }
  },

  // Urutan tampil
  order: ["elbow", "hip", "knee", "trunk", "neck", "upperarm", "forearm", "wrist", "thigh", "shin", "foot",
          "back_contact", "distance", "monitor_height", "foot_support"],

  // Urutan per tampak. Aspek isian pengguna berlaku pada kedua tampak.
  orders: {
    lateral: ["elbow", "hip", "knee", "trunk", "neck", "upperarm", "forearm", "wrist", "thigh", "shin", "foot",
              "back_contact", "distance", "monitor_height", "foot_support"],
    superior: ["sh_rot", "neck_rot", "upperarm_flare", "asym_flare", "asym_elbow", "asym_wrist", "head_shift", "back_contact", "distance", "monitor_height", "foot_support"]
  },
  // Asimetri antar-foto tampak samping (sisi kiri vs kanan): metrik yang dibandingkan dan batas selisih awal (derajat).
  lateralAsymmetry: { ids: ["elbow", "hip", "knee", "upperarm", "forearm", "thigh", "shin"], okDiff: 10,
    basis: "Nilai awal (belum diverifikasi). Dua foto diambil pada saat berbeda, sehingga selisih dapat berasal dari perubahan postur, bukan hanya asimetri tubuh." },
  // Metrik yang ditampilkan pada panel "nilai sementara" per tampak
  liveIds: {
    lateral: ["elbow", "hip", "knee", "trunk", "neck", "upperarm", "forearm", "thigh", "shin"],
    superior: ["sh_rot", "neck_rot", "upperarm_flare"]
  }
};

export const VIEWS = {
  lateral: { label: "Tampak samping (lateral)", short: "samping", hint: "Kamera di samping, setinggi pinggul–dada, sekitar 2 meter." },
  superior: { label: "Tampak atas (superior)", short: "atas", hint: "Kamera di atas pengguna, menghadap tegak lurus ke bawah, sejajar arah meja/monitor." }
};

export const SOURCES = [
  { title: "OSHA — Computer Workstations eTool: Good Working Positions",
    url: "https://osha.gov/etools/computer-workstations/positions",
    note: "Dasar rentang siku 90–120° dan sudut paha–badan." },
  { title: "Cal/OSHA (DIR California) — Computer Ergonomics booklet",
    url: "https://www.dir.ca.gov/dosh/dosh_publications/computerErgo.pdf",
    note: "Panduan umum pengaturan workstation komputer." },
  { title: "Zhang, Nieuwenhuys, Boocock, Zhang — Concurrent validity of markerless motion capture for occupational lifting (OpenCap & MediaPipe vs Vicon)",
    url: "https://openrepository.aut.ac.nz/bitstreams/33a246d6-3e40-450d-bffd-aea55a299f74/download",
    note: "Studi angkat beban, bukan duduk di meja kerja. Dipakai hanya untuk menunjukkan bahwa akurasi sudut pose monokular perlu divalidasi per konteks." }
];

/** Format rentang yang tidak ambigu untuk angka negatif. */
export const fmtRange = (r, unit = "") => (r[0] < 0 ? `${r[0]}${unit} s.d. ${r[1]}${unit}` : `${r[0]}–${r[1]}${unit}`);
