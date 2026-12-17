// Sesi multi-foto: kenali tampak (samping/atas) secara otomatis, analisis tiap foto, kelompokkan hasil per tampak,
// dan bandingkan sisi kiri–kanan. Tanpa DOM, dapat diuji di Node.
import { THRESHOLDS } from "./thresholds.js";
import { measure, aggregate } from "./ergonomics.js";
import { assessQuality } from "./quality.js";
import { buildCoverage } from "./coverage.js";
import { buildResult } from "./result.js";
import { calibrationSummary, rotateFrame } from "./calibration.js";
import { normalizeSuperiorSides } from "../pose/sides.js";
import { median } from "./geometry.js";

// Titik di luar bingkai dianggap tidak terlihat (model dapat "menebak" titik di luar gambar).
const vis = (f, i) => { const l = f.landmarks[i]; return !l || l.x < 0 || l.x > 1 || l.y < 0 || l.y > 1 ? 0 : (l.visibility ?? 0); };
const px = (f, i) => ({ x: f.landmarks[i].x * f.width, y: f.landmarks[i].y * f.height });
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Perkirakan tampak foto dari titik tubuh. HEURISTIK awal yang belum divalidasi: selalu dapat dikoreksi manual.
 * Mengembalikan { view: "lateral"|"superior"|null, confidence: "tinggi"|"sedang"|"rendah", why }.
 * null = tidak dikenali (mis. tampak depan/serong, atau titik terlalu sedikit) dan harus dipilih pengguna.
 */
export function classifyView(frame) {
  if (!frame?.landmarks) return { view: null, confidence: "rendah", why: "Tubuh tidak terdeteksi." };
  const lSh = vis(frame, 11) >= 0.5, rSh = vis(frame, 12) >= 0.5;
  const hips = Math.min(vis(frame, 23), vis(frame, 24)) >= 0.5;
  const oneHip = Math.max(vis(frame, 23), vis(frame, 24)) >= 0.5;
  const legs = Math.max(vis(frame, 25), vis(frame, 26), vis(frame, 27), vis(frame, 28)) >= 0.5;
  const span = Math.max(frame.width, frame.height);

  if (lSh && rSh && hips) {
    const sh = d2(px(frame, 11), px(frame, 12));
    const torso = d2({ x: (px(frame, 11).x + px(frame, 12).x) / 2, y: (px(frame, 11).y + px(frame, 12).y) / 2 }, { x: (px(frame, 23).x + px(frame, 24).x) / 2, y: (px(frame, 23).y + px(frame, 24).y) / 2 });
    const sideRatio = torso > 1 ? Math.abs(px(frame, 11).x - px(frame, 12).x) / torso : null;
    if (sideRatio != null && sideRatio <= THRESHOLDS.sideView.ok) return { view: "lateral", confidence: legs ? "tinggi" : "sedang", why: "Kedua bahu saling menutupi dan badan memanjang: ciri tampak samping." };
    if (sideRatio != null && sideRatio <= THRESHOLDS.sideView.doubtful) return { view: "lateral", confidence: "rendah", why: "Bahu agak terpisah: tampak samping serong." };
    if (sh > 1 && torso / sh <= THRESHOLDS.topView.doubtful) return { view: "superior", confidence: "rendah", why: "Badan tampak pendek dibanding lebar bahu, tetapi pinggul terlihat: tidak lazim untuk tampak atas." };
    return { view: null, confidence: "rendah", why: "Bahu terpisah lebar dan badan memanjang: tampak depan/serong, belum didukung. Pilih tampak secara manual bila yakin." };
  }
  if (lSh && rSh) {   // pinggul tidak terlihat
    const rel = d2(px(frame, 11), px(frame, 12)) / span;
    if (frame.rotatedBy) return { view: "superior", confidence: "sedang", why: "Orang hanya terdeteksi setelah foto diputar dan pinggul tidak terlihat: ciri foto dari atas/belakang." };
    if (rel >= 0.22 && !legs) return { view: "superior", confidence: "sedang", why: "Kedua bahu terpisah lebar, pinggul dan kaki tidak terlihat: ciri tampak atas." };
    if (rel <= 0.1 && legs) return { view: "lateral", confidence: "rendah", why: "Bahu saling menutupi dan kaki terlihat: kemungkinan tampak samping." };
    return { view: null, confidence: "rendah", why: "Pinggul tidak terlihat dan bentuk bahu tidak jelas: tampak tidak dapat dikenali." };
  }
  if ((lSh || rSh) && (oneHip || legs)) return { view: "lateral", confidence: "rendah", why: "Hanya satu bahu terlihat bersama pinggul/kaki: kemungkinan tampak samping." };
  return { view: null, confidence: "rendah", why: "Titik tubuh terlalu sedikit untuk mengenali tampak." };
}

/** Analisis satu foto pada tampak tertentu. Mengembalikan hasil lengkap + info kualitas. */
export function analyzeFrame({ frame, view, manual = {}, brightness = 120, line = null, manualRoll = null, attitude = null, provider, complexity = 1, source = "upload", id, now = new Date(), name = null }) {
  const f = view === "superior" ? normalizeSuperiorSides(frame) : frame;
  const calibration = calibrationSummary({ line, manualRoll, attitude, view });
  const roll = calibration.method === "penanda" ? calibration.rollDeg : 0;
  const meas = measure(roll ? rotateFrame(f, roll) : f, view, { calib: calibration });
  const quality = assessQuality(f, meas.meta, { brightness, jitter: null, isStatic: true, view });
  const agg = aggregate([meas], { manual });
  const coverage = buildCoverage(f, agg.meta);
  const result = buildResult({ id, agg, frame: f, source, provider, complexity, quality, manual, coverage, now });
  result.calibration = calibration;
  if (name) result.photoName = name;
  return { result, quality, canAnalyze: quality.canCapture, blockers: quality.blockers ?? [] };
}

const SIDE_NAME = { left: "kiri", right: "kanan" };

/** Asimetri antar-foto tampak samping: bandingkan sisi kiri dan kanan bila ada foto dari kedua sisi. */
export function lateralAsymmetry(results, T = THRESHOLDS) {
  const cfg = T.lateralAsymmetry;
  const lat = results.filter((r) => r.view === "lateral");
  const by = { left: lat.filter((r) => r.side === "left"), right: lat.filter((r) => r.side === "right") };
  const base = { basis: cfg.basis, okDiff: cfg.okDiff, counts: { left: by.left.length, right: by.right.length } };
  if (lat.length === 0) return { ...base, state: "tidak_ada", rows: [], reason: "Tidak ada foto tampak samping pada sesi ini." };
  if (!by.left.length || !by.right.length) {
    const only = by.left.length ? "kiri" : "kanan";
    return { ...base, state: "belum_dapat_dinilai", rows: [], reason: `Semua foto samping menampilkan sisi ${only}. Tambahkan foto tampak samping dari sisi ${only === "kiri" ? "kanan" : "kiri"} agar kedua sisi dapat dibandingkan.` };
  }
  const val = (list, id) => median(list.map((r) => r.metrics.find((m) => m.id === id)).filter((m) => m && m.value != null && typeof m.value === "number" && m.basis !== "tidak_dapat_dinilai").map((m) => m.value));
  const rows = cfg.ids.map((id) => {
    const label = T.metrics[id].label, unit = T.metrics[id].unit;
    const l = val(by.left, id), r = val(by.right, id);
    if (l == null || r == null) return { id, label, unit, left: l, right: r, diff: null, status: "belum_dapat_dinilai", reason: `Nilai ${l == null ? "sisi kiri" : "sisi kanan"} tidak tersedia pada foto yang ada.` };
    const diff = Math.abs(l - r);
    const ok = diff <= cfg.okDiff;
    return { id, label, unit, left: Math.round(l), right: Math.round(r), diff: Math.round(diff), status: ok ? "sesuai" : "perlu_diperhatikan",
      reason: `${label}: kiri ${Math.round(l)}${unit}, kanan ${Math.round(r)}${unit}, selisih ${Math.round(diff)}${unit} (${ok ? "dalam" : "di luar"} batas awal ${cfg.okDiff}${unit}).` };
  });
  return { ...base, state: rows.some((x) => x.status !== "belum_dapat_dinilai") ? "dinilai" : "belum_dapat_dinilai", rows, reason: null };
}

/** Asimetri dalam satu foto tampak atas: ambil metrik jenis "asimetri" dari hasil tiap foto. */
export function superiorAsymmetry(results, T = THRESHOLDS) {
  const ids = Object.entries(T.metrics).filter(([, m]) => m.kind === "asimetri").map(([id]) => id);
  return results.filter((r) => r.view === "superior").map((r) => ({
    resultId: r.id, name: r.photoName ?? null,
    rows: ids.map((id) => r.metrics.find((m) => m.id === id)).filter(Boolean).map((m) => ({ id: m.id, label: m.label, unit: m.unit, value: m.value, status: m.status, basis: m.basis, reason: m.reason }))
  }));
}

const sumOverall = (results) => {
  const o = { sesuai: 0, perlu_diperhatikan: 0, belum_dapat_dinilai: 0 };
  results.forEach((r) => { for (const k of Object.keys(o)) o[k] += r.overall?.[k] ?? 0; });
  const assessed = o.sesuai + o.perlu_diperhatikan;
  return { ...o, text: assessed ? `Sesi ${results.length} foto: ${o.sesuai} aspek sesuai, ${o.perlu_diperhatikan} perlu diperhatikan, ${o.belum_dapat_dinilai} belum dapat dinilai (jumlah dari semua foto).` : "Belum ada aspek yang cukup jelas untuk dinilai pada sesi ini." };
};

/**
 * Susun sesi dari daftar foto. items: [{ name, result|null, view|null, reason|null }].
 * Hasil dikelompokkan otomatis per tampak; foto yang tidak dapat dianalisis dicatat beserta alasannya.
 */
export function buildSession(items, { id, now = new Date(), isDemo = false } = {}) {
  const results = items.filter((x) => x.result).map((x) => x.result);
  const group = (v) => results.filter((r) => r.view === v);
  return {
    id, kind: "session", createdAt: now.toISOString(), source: "upload", isDemo, view: null,
    thresholdsVersion: THRESHOLDS.version,
    groups: { lateral: group("lateral"), superior: group("superior") },
    unanalyzed: items.filter((x) => !x.result).map((x) => ({ name: x.name, reason: x.reason || "Tidak dapat dianalisis." })),
    asymmetry: { lateral: lateralAsymmetry(results), superior: superiorAsymmetry(results) },
    overall: sumOverall(results),
    metrics: []
  };
}

export { SIDE_NAME };
