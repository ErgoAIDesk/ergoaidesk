// Geometri 2D murni (tanpa DOM) agar dapat diuji di Node.
export const toDeg = (r) => (r * 180) / Math.PI;

/** Sudut dalam di titik b (0..180) untuk titik a-b-c. Mengembalikan null bila degenerat. */
export function angle3(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const n1 = Math.hypot(v1x, v1y), n2 = Math.hypot(v2x, v2y);
  if (n1 < 1e-6 || n2 < 1e-6) return null;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (n1 * n2)));
  return toDeg(Math.acos(cos));
}

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v ?? 1, b.v ?? 1) });

export function quantile(arr, q) {
  const a = arr.filter((v) => Number.isFinite(v)).sort((x, y) => x - y);
  if (!a.length) return null;
  const pos = (a.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return a[lo] + (a[hi] - a[lo]) * (pos - lo);
}
export const median = (arr) => quantile(arr, 0.5);
export const iqr = (arr) => {
  const a = quantile(arr, 0.25), b = quantile(arr, 0.75);
  return a == null || b == null ? null : b - a;
};
export const round = (v, d = 0) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);

/** Sudut garis tak-berarah p->q terhadap sumbu mendatar, terlipat ke 0..90 derajat. */
export function lineTilt(p, q) {
  const a = (((toDeg(Math.atan2(q.y - p.y, q.x - p.x)) % 180) + 180) % 180);
  return Math.min(a, 180 - a);
}
/** Selisih sudut antara dua garis tak-berarah (arah dalam derajat), terlipat ke 0..90. */
export function axisDiff(aDeg, bDeg) {
  const d = ((((aDeg - bDeg) % 180) + 180) % 180);
  return Math.min(d, 180 - d);
}
export const dirDeg = (p, q) => toDeg(Math.atan2(q.y - p.y, q.x - p.x));
