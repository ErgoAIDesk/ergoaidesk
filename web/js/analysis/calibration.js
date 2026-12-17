// Kalibrasi sudut kamera. Tanpa DOM, dapat diuji di Node.
//
// Dua cara, dengan keterbatasan yang berbeda:
// 1) SENSOR ORIENTASI ponsel (DeviceOrientation: beta/gamma): mengukur kemiringan kamera terhadap gravitasi.
//    Dipakai untuk memandu (indikator waterpass) dan menurunkan status ke "perkiraan" bila kamera miring jauh.
//    Tidak dipakai untuk memutar gambar otomatis, karena tanda arah (+/-) berbeda antar perangkat dan belum diuji di sini.
// 2) PENANDA SEJAJAR LANTAI pada foto: pengguna menandai dua titik pada garis yang seharusnya mendatar
//    (tepi meja, garis lantai, dasar monitor). Sudut garis itu dipakai mengoreksi putaran gambar (roll) pada titik tubuh.
//    Kemiringan ke atas/bawah (pitch) TIDAK dapat dikoreksi dari satu foto 2D.
//
// Ambang di bawah adalah NILAI AWAL (bukan standar) dan belum divalidasi.
export const CAL = {
  pitchOk: 4, pitchWarn: 8,       // derajat penyimpangan arah kamera dari target
  rollOk: 3, rollWarn: 6,         // derajat putaran gambar (hanya tampak samping)
  markerMax: 25                   // garis acuan lebih miring dari ini dianggap salah pilih
};

const RAD = Math.PI / 180, DEG = 180 / Math.PI;
const fold90 = (a) => { let x = ((a % 90) + 90) % 90; if (x > 45) x -= 90; return x; };

/**
 * Arah kamera dari sudut Euler W3C (beta, gamma dalam derajat).
 * Vektor "atas" dalam kerangka perangkat = (-cosβ·sinγ, sinβ, cosβ·cosγ).
 * pitchDown: sudut arah pandang kamera di bawah horizontal (0 = lurus ke depan, 90 = tegak lurus ke bawah).
 * roll: putaran gambar terhadap garis tegak (dilipat ke kelipatan 90° terdekat, jadi sama untuk potret/lanskap).
 */
export function attitudeFromEuler(beta, gamma, { front = false } = {}) {
  if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return null;
  const b = beta * RAD, g = gamma * RAD;
  const ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b), uz = Math.cos(b) * Math.cos(g);
  const pitchDown = (front ? -1 : 1) * Math.asin(Math.max(-1, Math.min(1, uz))) * DEG;
  const roll = fold90(Math.atan2(ux, uy) * DEG);
  return { pitchDown, roll };
}

/** Nilai kamera terhadap target tampak: samping = kamera mendatar (0°); atas = tegak lurus ke bawah (90°). */
export function assessAttitude(view, att) {
  if (!att) return { state: "na", pitchErr: null, rollErr: null, text: "Sensor kemiringan belum aktif atau tidak tersedia." };
  const superior = view === "superior";
  const pitchErr = Math.abs((superior ? 90 : 0) - att.pitchDown);
  const rollErr = superior ? null : Math.abs(att.roll);
  let state = "baik";
  if (pitchErr > CAL.pitchWarn || (rollErr != null && rollErr > CAL.rollWarn)) state = "buruk";
  else if (pitchErr > CAL.pitchOk || (rollErr != null && rollErr > CAL.rollOk)) state = "perlu";
  const target = superior ? "tegak lurus ke bawah" : "mendatar";
  const parts = [`kamera menyimpang ${pitchErr.toFixed(0)}° dari posisi ${target}`];
  if (rollErr != null) parts.push(`gambar berputar ${rollErr.toFixed(0)}°`);
  const hint = state === "baik" ? "Posisi kamera sesuai target."
    : superior ? "Luruskan ponsel agar menghadap tegak lurus ke bawah (layar menghadap ke atas)." : "Tegakkan ponsel agar kamera menghadap mendatar dan tidak miring ke samping.";
  return { state, pitchErr, rollErr, text: `${parts.join("; ")}. ${hint}` };
}

/** Median dari beberapa sampel attitude (untuk jendela rekam). */
export function medianAttitude(samples) {
  const ok = samples.filter(Boolean);
  if (!ok.length) return null;
  const med = (a) => { const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  return { pitchDown: med(ok.map((s) => s.pitchDown)), roll: med(ok.map((s) => s.roll)) };
}

/** Sudut garis p→q terhadap mendatar gambar (derajat; positif = ujung kanan lebih rendah, searah jarum jam di layar). */
export function rollFromLine(p, q) {
  let dx = q.x - p.x, dy = q.y - p.y;
  if (Math.hypot(dx, dy) < 1e-6) return null;
  if (dx < 0) { dx = -dx; dy = -dy; }
  return Math.atan2(dy, dx) * DEG;
}

/** Putar semua titik tubuh sebesar -roll di sekitar pusat gambar (ruang piksel) agar garis acuan menjadi mendatar. */
export function rotateFrame(frame, rollDeg) {
  if (!frame || !rollDeg) return frame;
  const W = frame.width, H = frame.height, a = -rollDeg * RAD, c = Math.cos(a), s = Math.sin(a);
  const landmarks = frame.landmarks.map((l) => {
    const px = l.x * W - W / 2, py = l.y * H - H / 2;
    return { ...l, x: (px * c - py * s + W / 2) / W, y: (px * s + py * c + H / 2) / H };
  });
  return { ...frame, landmarks };
}

/** Ringkasan kalibrasi untuk disimpan pada hasil dan ditampilkan. */
export function calibrationSummary({ line = null, manualRoll = null, attitude = null, view = "lateral" } = {}) {
  if (line || (manualRoll != null && manualRoll !== 0)) {
    const roll = manualRoll != null && manualRoll !== 0 ? manualRoll : rollFromLine(line[0], line[1]);
    return { method: "penanda", rollDeg: Math.round(roll * 10) / 10, pitchErr: null, state: "baik",
      note: `Gambar dikoreksi ${Math.round(roll * 10) / 10}° berdasarkan ${manualRoll ? "sudut yang dimasukkan" : "garis acuan yang Anda tandai"}. Kemiringan kamera ke atas/bawah tidak dapat dikoreksi dari foto.` };
  }
  if (attitude) {
    const a = assessAttitude(view, attitude);
    return { method: "sensor", rollDeg: attitude.roll != null ? Math.round(attitude.roll * 10) / 10 : null, pitchErr: a.pitchErr != null ? Math.round(a.pitchErr * 10) / 10 : null, state: a.state, note: a.text };
  }
  return { method: "tidak", rollDeg: null, pitchErr: null, state: "na", note: "Sudut kamera tidak dikalibrasi: aplikasi menganggap gambar sudah lurus dan kamera sudah pada posisi yang benar." };
}
