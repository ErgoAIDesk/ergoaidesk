// Seragamkan label kiri/kanan untuk tampak atas.
// Konvensi aplikasi: kamera di atas dan di belakang pengguna, monitor di bagian atas gambar, sehingga sisi KIRI
// pengguna berada di sebelah KIRI gambar. Model pose menganggap orang menghadap kamera (kiri = kanan gambar) atau
// bisa terbalik pada foto yang diputar; label ditukar bila urutannya berlawanan agar keterangan "kiri/kanan" konsisten.
const PAIRS = [[1, 4], [2, 5], [3, 6], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24], [25, 26], [27, 28], [29, 30], [31, 32]];

export function normalizeSuperiorSides(frame) {
  const L = frame?.landmarks;
  if (!L || L.length < 33) return frame;
  const a = L[11], b = L[12];
  if (!(a?.visibility >= 0.5 && b?.visibility >= 0.5)) return frame;   // bahu tidak pasti: biarkan apa adanya
  if (a.x <= b.x) return frame;
  const out = L.slice();
  for (const [i, j] of PAIRS) { out[i] = L[j]; out[j] = L[i]; }
  return { ...frame, landmarks: out, sidesSwapped: true };
}
