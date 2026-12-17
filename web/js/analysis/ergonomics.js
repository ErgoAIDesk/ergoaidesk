// Mesin penilaian: titik tubuh 2D -> ukuran sudut -> status. Tanpa DOM, dapat diuji di Node.
// Prinsip: tidak pernah mengisi nilai yang tidak terdeteksi; membedakan
// "terdeteksi" / "perkiraan" / "dilaporkan" (diisi pengguna) / "tidak_dapat_dinilai".
import { LM } from "../pose/landmarks.js";
import { THRESHOLDS, fmtRange } from "./thresholds.js";
import { angle3, dist, mid, median, iqr, toDeg, round, lineTilt, axisDiff, dirDeg } from "./geometry.js";
import { RECOMMENDATIONS } from "./recommendations.js";

const SIDES = ["left", "right"];
const CHAIN = ["ear", "shoulder", "elbow", "wrist", "hip", "knee", "ankle"];

function pointOf(frame, idx) {
  const l = frame.landmarks[idx];
  if (!l) return null;
  const inFrame = l.x >= 0 && l.x <= 1 && l.y >= 0 && l.y <= 1;
  return { x: l.x * frame.width, y: l.y * frame.height, v: inFrame ? (l.visibility ?? 0) : 0, nx: l.x, ny: l.y };
}

/** Pilih sisi tubuh yang paling terlihat (kamera dari samping). */
export function pickSide(frame) {
  let best = "left", bestScore = -1;
  for (const s of SIDES) {
    const score = CHAIN.reduce((a, k) => a + (pointOf(frame, LM[k][s])?.v ?? 0), 0) / CHAIN.length;
    if (score > bestScore) { bestScore = score; best = s; }
  }
  return { side: best, score: bestScore };
}

/** Arah hadap: +1 menghadap kanan gambar, -1 menghadap kiri, 0 tidak diketahui. */
export function facingOf(frame, side) {
  const nose = pointOf(frame, LM.nose), ear = pointOf(frame, LM.ear[side]);
  if (nose && ear && nose.v > 0.5 && ear.v > 0.5 && Math.abs(nose.x - ear.x) > 0.01 * frame.width) return Math.sign(nose.x - ear.x);
  const hip = pointOf(frame, LM.hip[side]), knee = pointOf(frame, LM.knee[side]);
  if (hip && knee && hip.v > 0.5 && knee.v > 0.5 && Math.abs(knee.x - hip.x) > 0.01 * frame.width) return Math.sign(knee.x - hip.x);
  return 0;
}

/** Ukur nilai mentah per metrik dari satu frame. view: "lateral" (samping) | "superior" (atas). */
export function measure(frame, view = "lateral", { calib = null } = {}) {
  const r = view === "superior" ? measureSuperior(frame) : measureLateral(frame);
  if (calib) r.meta.calib = { method: calib.method, state: calib.state };
  return r;
}

function bboxOf(frame) {
  const pts = frame.landmarks.map((l, i) => ({ l, i })).filter(({ l }) => (l.visibility ?? 0) > 0.3 && l.x >= -0.05 && l.x <= 1.05 && l.y >= -0.05 && l.y <= 1.05);
  if (pts.length < 4) return null;
  const xs = pts.map(({ l }) => l.x), ys = pts.map(({ l }) => l.y);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/**
 * Tampak atas: kamera di atas pengguna menghadap ke bawah. Sudut yang bermakna ada pada bidang datar (putaran),
 * bukan sudut siku/lutut. Syarat: kamera sejajar meja/monitor; aplikasi tidak dapat memverifikasinya dari titik tubuh.
 */
function measureSuperior(frame) {
  const P = (idx) => pointOf(frame, idx);
  const lSh = P(LM.shoulder.left), rSh = P(LM.shoulder.right);
  const lEar = P(LM.ear.left), rEar = P(LM.ear.right);
  const lEl = P(LM.elbow.left), rEl = P(LM.elbow.right);
  const lHip = P(LM.hip.left), rHip = P(LM.hip.right);
  const vmin = (...pts) => (pts.every(Boolean) ? Math.min(...pts.map((p) => p.v)) : 0);
  const m = {};
  const put = (id, conf, fn) => {
    let value = null;
    if (conf > 0) { try { value = fn(); } catch { value = null; } }
    m[id] = { value: Number.isFinite(value) ? value : null, conf: value == null ? 0 : conf };
  };
  const swid = lSh && rSh ? dist(lSh, rSh) : null;

  put("sh_rot", vmin(lSh, rSh), () => lineTilt(lSh, rSh));
  put("neck_rot", vmin(lSh, rSh, lEar, rEar), () => axisDiff(dirDeg(lEar, rEar), dirDeg(lSh, rSh)));

  // Lengan atas: sudut terhadap garis tegak lurus garis bahu, rata-rata sisi yang terlihat.
  // Bila proyeksi lengan atas sangat pendek (lengan hampir tegak lurus ke kamera), arahnya tidak dapat dipercaya.
  let flareSides = 0, shortArm = false;
  const flares = [], flareConf = [], flareBy = {};
  if (lSh && rSh && swid > 1) {
    const perp = dirDeg(lSh, rSh) + 90;
    for (const [key, sh, el] of [["l", lSh, lEl], ["r", rSh, rEl]]) {
      if (!el || Math.min(sh.v, el.v) <= 0) continue;
      if (dist(sh, el) < 0.15 * swid) { shortArm = true; continue; }
      const fl = axisDiff(dirDeg(sh, el), perp);
      flares.push(fl); flareConf.push(Math.min(sh.v, el.v)); flareBy[key] = { v: fl, c: Math.min(sh.v, el.v) };
    }
    flareSides = flares.length;
  }
  m.upperarm_flare = flareSides ? { value: flares.reduce((a, b) => a + b, 0) / flareSides, conf: Math.min(...flareConf, lSh.v, rSh.v), sides: flareSides } : { value: null, conf: 0, shortArm };

  // ---- Asimetri kiri–kanan (dalam satu foto atas). Semua dinyatakan terhadap lebar bahu agar tidak bergantung jarak kamera.
  // Garis tengah = titik tengah bahu; sumbu u = arah bahu kiri→kanan. "Keluar" = menjauh dari garis tengah.
  const nan = { value: null, conf: 0 };
  m.asym_flare = flareBy.l && flareBy.r ? { value: Math.abs(flareBy.l.v - flareBy.r.v), conf: Math.min(flareBy.l.c, flareBy.r.c) } : nan;
  m.asym_elbow = nan; m.asym_wrist = nan; m.head_shift = nan;
  if (lSh && rSh && swid > 1 && Math.min(lSh.v, rSh.v) > 0) {
    const c0 = mid(lSh, rSh), ux = (rSh.x - lSh.x) / swid, uy = (rSh.y - lSh.y) / swid;
    const along = (p) => ((p.x - c0.x) * ux + (p.y - c0.y) * uy) / swid;
    const outPair = (l, r) => (l && r && Math.min(l.v, r.v) > 0 ? { value: (Math.abs(-along(l) - along(r))) * 100, conf: Math.min(l.v, r.v, lSh.v, rSh.v) } : nan);
    m.asym_elbow = outPair(lEl, rEl);
    m.asym_wrist = outPair(P(LM.wrist.left), P(LM.wrist.right));
    const head = lEar && rEar && Math.min(lEar.v, rEar.v) > 0 ? { ...mid(lEar, rEar) } : null;
    if (head) m.head_shift = { value: Math.abs(along(head)) * 100, conf: Math.min(lEar.v, rEar.v, lSh.v, rSh.v) };
  }

  let topRatio = null, torsoLen = null;
  if (lSh && rSh && lHip && rHip && Math.min(lSh.v, rSh.v, lHip.v, rHip.v) > 0.3 && swid > 1) {
    torsoLen = dist(mid(lSh, rSh), mid(lHip, rHip));
    topRatio = torsoLen / swid;
  }
  return { meta: { view: "superior", side: null, facing: 0, sideRatio: null, topRatio, torsoLen, shoulderW: swid, bbox: bboxOf(frame), frameW: frame.width, frameH: frame.height, rotated: frame.rotatedBy ?? 0 }, m };
}

function measureLateral(frame) {
  const { side } = pickSide(frame);
  const P = (k) => pointOf(frame, LM[k][side]);
  const ear = P("ear"), sh = P("shoulder"), el = P("elbow"), wr = P("wrist"), ix = P("index"),
    hip = P("hip"), kn = P("knee"), an = P("ankle"), heel = P("heel"), toe = P("toe");
  const facing = facingOf(frame, side);
  const fs = facing || 1;

  const lSh = pointOf(frame, LM.shoulder.left), rSh = pointOf(frame, LM.shoulder.right);
  const lHip = pointOf(frame, LM.hip.left), rHip = pointOf(frame, LM.hip.right);
  let sideRatio = null, torsoLen = null;
  if (lSh && rSh && lHip && rHip && Math.min(lSh.v, rSh.v, lHip.v, rHip.v) > 0.3) {
    const sm = mid(lSh, rSh), hm = mid(lHip, rHip);
    torsoLen = dist(sm, hm);
    sideRatio = torsoLen > 1 ? Math.abs(lSh.x - rSh.x) / torsoLen : null;
  } else if (sh && hip) {
    torsoLen = dist(sh, hip);
  }
  // Fallback bila pinggul tidak terlihat: heuristik rasio jarak antar-bahu terhadap jarak telinga–bahu
  // (tampak depan ≈ 1; tampak samping ≈ 0–0.2). Hanya untuk mengenali tampak depan/serong, bukan untuk mengukur.
  if (sideRatio == null && lSh && rSh && ear && Math.min(lSh.v, rSh.v, ear.v) > 0.5) {
    const neck = dist(ear, sh);
    if (neck > 1) sideRatio = Math.abs(lSh.x - rSh.x) / (1.6 * neck);
  }

  const vmin = (...pts) => (pts.every(Boolean) ? Math.min(...pts.map((p) => p.v)) : 0);
  const m = {};
  const put = (id, pts, fn) => {
    const conf = vmin(...pts);
    let value = null;
    if (conf > 0) { try { value = fn(); } catch { value = null; } }
    m[id] = { value: Number.isFinite(value) ? value : null, conf: value == null ? 0 : conf };
  };

  put("elbow", [sh, el, wr], () => angle3(sh, el, wr));
  put("hip", [sh, hip, kn], () => angle3(sh, hip, kn));
  put("knee", [hip, kn, an], () => angle3(hip, kn, an));
  put("trunk", [sh, hip], () => toDeg(Math.atan2((sh.x - hip.x) * fs, -(sh.y - hip.y))));
  put("neck", [ear, sh], () => toDeg(Math.atan2((ear.x - sh.x) * fs, -(ear.y - sh.y))));
  put("upperarm", [hip, sh, el], () => angle3(hip, sh, el));
  put("forearm", [el, wr], () => toDeg(Math.atan2(el.y - wr.y, Math.max(1e-6, Math.abs(wr.x - el.x)))));
  put("wrist", [el, wr, ix], () => 180 - angle3(el, wr, ix));
  put("thigh", [hip, kn], () => toDeg(Math.atan2(kn.y - hip.y, Math.max(1e-6, Math.abs(kn.x - hip.x)))));
  put("shin", [kn, an], () => toDeg(Math.atan2((an.x - kn.x) * fs, an.y - kn.y)));
  put("foot", [heel, toe], () => Math.abs(toDeg(Math.atan2(toe.y - heel.y, Math.max(1e-6, Math.abs(toe.x - heel.x))))));

  // kotak pembatas titik yang cukup terlihat
  let bbox = null;
  const pts = frame.landmarks.map((l, i) => ({ l, i })).filter(({ l }) => (l.visibility ?? 0) > 0.3 && l.x >= -0.05 && l.x <= 1.05 && l.y >= -0.05 && l.y <= 1.05);
  if (pts.length >= 4) {
    const xs = pts.map(({ l }) => l.x), ys = pts.map(({ l }) => l.y);
    bbox = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  }

  return { meta: { view: "lateral", side, facing, sideRatio, torsoLen, bbox, frameW: frame.width, frameH: frame.height }, m };
}

/** Penilaian kecocokan sudut kamera dengan tampak yang dipilih: "ok" | "doubtful" | "bad" | null (belum diketahui). */
export function viewStateOf(meta, T = THRESHOLDS) {
  if (meta.view === "superior") {
    const r = meta.topRatio;
    // Foto yang baru terdeteksi setelah diputar: letak titik kurang pasti, tidak boleh lebih dari "perkiraan".
    if (r == null) return meta.rotated ? "doubtful" : null;
    const st = r > T.topView.bad ? "bad" : r > T.topView.doubtful ? "doubtful" : "ok";
    return st === "ok" && meta.rotated ? "doubtful" : st;
  }
  const r = meta.sideRatio;
  if (r == null) return null;
  return r > T.sideView.doubtful ? "bad" : r > T.sideView.ok ? "doubtful" : "ok";
}


function basisFor(conf, meta, T, cap, stat) {
  if (conf == null || conf < T.confidence.estimated) return { basis: "tidak_dapat_dinilai", cause: "conf" };
  const vs = viewStateOf(meta, T);
  if (vs === "bad") return { basis: "tidak_dapat_dinilai", cause: "view" };
  if (stat?.coverage != null && stat.coverage < 0.5) return { basis: "tidak_dapat_dinilai", cause: "coverage" };
  if (conf < T.confidence.detected) return { basis: "perkiraan", cause: "conf" };
  if (vs === "doubtful") return { basis: "perkiraan", cause: "view" };
  if (meta.calib?.method === "sensor" && meta.calib.state === "buruk") return { basis: "perkiraan", cause: "calib" };
  if (cap === "perkiraan") return { basis: "perkiraan", cause: "cap" };
  if (stat?.spread != null && stat.spread > 12) return { basis: "perkiraan", cause: "spread" };
  return { basis: "terdeteksi", cause: null };
}

const CAUSE_TEXT = {
  conf: "Keyakinan deteksi titik tubuh sedang.",
  view: "Sudut kamera belum ideal untuk tampak yang dipilih (lateral: agak serong; atas: badan tidak tampak memendek seperti dari atas).",
  cap: "Titik acuan ini kurang andal pada gambar 2D, sehingga paling tinggi berstatus perkiraan.",
  spread: "Nilai berubah cukup besar selama perekaman.",
  calib: "Sensor kemiringan menunjukkan kamera menyimpang jauh dari posisi target, sehingga sudut 2D kurang dapat dipercaya."
};

const DIR_TEXT = {
  elbow: ["siku tertekuk tajam", "siku cukup lurus"],
  hip: ["pinggul tertekuk tajam", "sudut badan–paha terbuka lebar"],
  knee: ["lutut tertekuk tajam", "lutut cukup lurus"],
  trunk: ["badan condong ke belakang", "badan condong ke depan"],
  neck: ["kepala tampak mundur terhadap bahu", "kepala tampak maju terhadap bahu"],
  upperarm: ["", "lengan atas menjauh dari badan"],
  forearm: ["lengan bawah mengarah ke bawah", "lengan bawah mengarah ke atas"],
  wrist: ["", "pergelangan tangan tampak menekuk"],
  thigh: ["lutut lebih tinggi dari pinggul", "lutut jauh lebih rendah dari pinggul"],
  shin: ["pergelangan kaki di belakang lutut", "kaki jauh di depan lutut"],
  foot: ["", "telapak kaki tampak miring"],
  sh_rot: ["", "garis bahu berputar dari sumbu kamera"],
  neck_rot: ["", "kepala berputar terhadap bahu"],
  upperarm_flare: ["", "lengan atas mengembang ke samping"],
  asym_flare: ["", "lengan kiri dan kanan mengembang tidak sama"],
  asym_elbow: ["", "jarak siku kiri dan kanan dari garis tengah tidak sama"],
  asym_wrist: ["", "posisi tangan kiri dan kanan tidak simetris terhadap garis tengah"],
  head_shift: ["", "kepala bergeser ke satu sisi terhadap garis tengah bahu"]
};

/** Evaluasi nilai terukur + isian manual menjadi daftar hasil. */
export function evaluate(measure_, { manual = {}, T = THRESHOLDS, stats = {} } = {}) {
  const { meta, m } = measure_;
  const out = [];
  const order = T.orders?.[meta.view ?? "lateral"] ?? T.order;
  for (const id of order) {
    const def = T.metrics[id];
    if (MANUAL_IDS.includes(id)) { out.push(evalManual(id, manual, T)); continue; }
    const v = m[id] ?? { value: null, conf: 0 };
    let { basis, cause } = basisFor(v.conf, meta, T, def.cap, stats[id]);
    if (v.value == null) { basis = "tidak_dapat_dinilai"; cause = "conf"; }

    const res = { id, label: def.label, unit: def.unit, range: def.ok, rangeSource: def.basis, rangeVerified: def.verified,
      value: null, confidence: round(v.conf, 2), basis, status: "belum_dapat_dinilai", reason: "", recommendation: null };

    if (basis === "tidak_dapat_dinilai") {
      res.reason = reasonUnassessable(id, v, meta, T);
      out.push(res); continue;
    }
    const val = round(v.value, 0);
    res.value = val;
    const [lo, hi] = def.ok;
    const inside = v.value >= lo && v.value <= hi;
    res.status = inside ? "sesuai" : "perlu_diperhatikan";
    if (inside) {
      res.reason = `${def.label} ${val}${def.unit} berada dalam rentang awal ${fmtRange(def.ok, def.unit)}.`;
    } else {
      const dir = v.value < lo ? 0 : 1;
      const note = DIR_TEXT[id]?.[dir];
      res.reason = `${def.label} ${val}${def.unit} di luar rentang awal ${fmtRange(def.ok, def.unit)}${note ? ` (${note})` : ""}.`;
      res.recommendation = RECOMMENDATIONS[id]?.[dir] ?? null;
    }
    if (basis === "perkiraan") res.reason += ` Perkiraan: ${CAUSE_TEXT[cause]}`;
    out.push(res);
  }
  return out;
}

export const MANUAL_IDS = ["back_contact", "monitor_height", "foot_support", "distance"];

function reasonUnassessable(id, v, meta, T) {
  const vs = viewStateOf(meta, T);
  if (vs === "bad" && meta.view === "superior") return "Panjang badan tampak jauh lebih besar dari lebar bahu, sehingga gambar kemungkinan bukan diambil dari atas dan putaran 2D tidak dapat dipercaya.";
  if (vs === "bad") return "Tubuh tidak tampak dari samping, sehingga sudut 2D tidak dapat dipercaya.";
  if (id === "upperarm_flare" && v.shortArm) return "Lengan atas hampir tegak lurus terhadap kamera sehingga arahnya tidak terlihat dari atas.";
  if (v.value == null && v.conf === 0) return "Titik tubuh yang diperlukan tidak terdeteksi atau berada di luar bingkai.";
  return "Keyakinan deteksi titik tubuh terlalu rendah untuk dinilai.";
}

function evalManual(id, manual, T) {
  const base = { id, unit: "", range: null, value: null, confidence: null, basis: "dilaporkan", status: "belum_dapat_dinilai", reason: "", recommendation: null };
  if (id === "back_contact") {
    const v = manual.back_contact;
    base.label = "Punggung bersandar pada kursi";
    if (v === "ya") return { ...base, value: "Ya", status: "sesuai", reason: "Dilaporkan pengguna: punggung bersandar. Aplikasi tidak dapat memverifikasi kontak dari gambar." };
    if (v === "tidak") return { ...base, value: "Tidak", status: "perlu_diperhatikan", reason: "Dilaporkan pengguna: punggung tidak bersandar.", recommendation: RECOMMENDATIONS.back_contact[1] };
    return { ...base, basis: "tidak_dapat_dinilai", reason: "Kontak punggung–sandaran tidak dapat dipastikan dari kedekatan visual. Isi manual jika ingin dicatat." };
  }
  if (id === "distance") {
    const def = T.metrics.distance; const cm = Number(manual.distance_cm);
    base.label = def.label; base.unit = def.unit; base.range = def.ok; base.rangeSource = def.basis; base.rangeVerified = def.verified;
    if (!Number.isFinite(cm) || cm <= 0) return { ...base, basis: "tidak_dapat_dinilai", reason: "Belum dapat diukur dari gambar. Masukkan jarak mata–layar secara manual (cm) bila diketahui." };
    const inside = cm >= def.ok[0] && cm <= def.ok[1];
    return { ...base, value: Math.round(cm), status: inside ? "sesuai" : "perlu_diperhatikan",
      reason: `Dilaporkan pengguna: ${Math.round(cm)} cm, ${inside ? "dalam" : "di luar"} rentang awal ${fmtRange(def.ok, def.unit)}.`,
      recommendation: inside ? null : RECOMMENDATIONS.distance[cm < def.ok[0] ? 0 : 1] };
  }
  if (id === "monitor_height") {
    base.label = "Tinggi layar terhadap mata";
    const v = manual.monitor_height;
    if (v === "sejajar") return { ...base, value: "Sejajar/sedikit di bawah mata", status: "sesuai", reason: "Dilaporkan pengguna: tepi atas layar sejajar atau sedikit di bawah mata." };
    if (v === "terlalu_rendah") return { ...base, value: "Terlalu rendah", status: "perlu_diperhatikan", reason: "Dilaporkan pengguna: layar terlalu rendah.", recommendation: RECOMMENDATIONS.monitor_height[0] };
    if (v === "terlalu_tinggi") return { ...base, value: "Terlalu tinggi", status: "perlu_diperhatikan", reason: "Dilaporkan pengguna: layar terlalu tinggi.", recommendation: RECOMMENDATIONS.monitor_height[1] };
    return { ...base, basis: "tidak_dapat_dinilai", reason: "Posisi monitor tidak dapat dinilai karena monitor tidak dideteksi. Isi manual bila diketahui." };
  }
  if (id === "foot_support") {
    base.label = "Penyangga telapak kaki";
    const v = manual.foot_support;
    if (v === "lantai" || v === "footrest") return { ...base, value: v === "lantai" ? "Menapak lantai" : "Footrest", status: "sesuai", reason: "Dilaporkan pengguna: kaki ditopang." };
    if (v === "menggantung") return { ...base, value: "Menggantung", status: "perlu_diperhatikan", reason: "Dilaporkan pengguna: kaki tidak menapak.", recommendation: RECOMMENDATIONS.foot_support[0] };
    return { ...base, basis: "tidak_dapat_dinilai", reason: "Lantai/penyangga kaki tidak dapat dipastikan dari gambar. Isi manual bila diketahui." };
  }
  return base;
}

/** Gabungkan banyak frame (jendela rekam) -> median per metrik, lalu evaluasi. */
export function aggregate(measures, { manual = {}, T = THRESHOLDS } = {}) {
  if (!measures.length) return null;
  const ids = Object.keys(measures[0].m);
  const med = { meta: null, m: {} };
  const stats = {};
  for (const id of ids) {
    const vals = measures.map((x) => x.m[id]?.value).filter((v) => v != null);
    const confs = measures.map((x) => x.m[id]?.conf ?? 0);
    stats[id] = { coverage: vals.length / measures.length, spread: iqr(vals) };
    med.m[id] = { value: median(vals), conf: median(confs.filter((c, i) => measures[i].m[id]?.value != null)) ?? 0 };
    if (measures.some((x) => x.m[id]?.shortArm)) med.m[id].shortArm = true;
  }
  const ratios = measures.map((x) => x.meta.sideRatio).filter((v) => v != null);
  const tops = measures.map((x) => x.meta.topRatio).filter((v) => v != null);
  const last = measures[measures.length - 1].meta;
  med.meta = { ...last, sideRatio: ratios.length ? median(ratios) : null, topRatio: tops.length ? median(tops) : null };
  const metrics = evaluate(med, { manual, T, stats });
  return { metrics, meta: med.meta, frames: measures.length, overall: summarize(metrics), view: med.meta.view ?? "lateral" };
}

export function summarize(metrics) {
  const count = { sesuai: 0, perlu_diperhatikan: 0, belum_dapat_dinilai: 0 };
  metrics.forEach((r) => count[r.status]++);
  const assessed = count.sesuai + count.perlu_diperhatikan;
  const text = assessed === 0
    ? "Skrining awal belum dapat dibuat: belum ada aspek yang cukup jelas untuk dinilai."
    : `Skrining awal: ${count.sesuai} aspek sesuai rentang awal, ${count.perlu_diperhatikan} aspek perlu diperhatikan, dan ${count.belum_dapat_dinilai} aspek belum dapat dinilai.`;
  return { ...count, text };
}
