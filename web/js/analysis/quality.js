// Penilaian kualitas pengambilan gambar. Menentukan apakah analisis boleh dimulai dan memberi petunjuk perbaikan.
import { LM } from "../pose/landmarks.js";
import { THRESHOLDS } from "./thresholds.js";
import { viewStateOf } from "./ergonomics.js";

const STATE = { baik: "baik", perlu: "perlu", buruk: "buruk", na: "na" };
export const QUALITY_STATE = STATE;

/**
 * @param frame  {landmarks,width,height} | null
 * @param meta   hasil measure().meta | null
 * @param env    { brightness:number|null, jitter:number|null, isStatic:boolean }
 */
export function assessQuality(frame, meta, env = {}, T = THRESHOLDS) {
  const Q = T.quality, C = T.confidence;
  const view = meta?.view ?? env.view ?? "lateral";
  const items = [];
  const blockers = [];

  // Pencahayaan
  if (env.brightness == null) items.push({ id: "light", state: STATE.na, text: "Pencahayaan belum diukur." });
  else if (env.brightness < Q.brightnessMin) { items.push({ id: "light", state: STATE.buruk, text: "Terlalu gelap. Tambah cahaya di depan atau samping badan." }); blockers.push("Pencahayaan terlalu gelap."); }
  else if (env.brightness > Q.brightnessMax) { items.push({ id: "light", state: STATE.perlu, text: "Terlalu terang/silau. Hindari cahaya langsung ke kamera." }); }
  else items.push({ id: "light", state: STATE.baik, text: "Pencahayaan cukup." });

  // Kestabilan (hanya untuk kamera langsung)
  if (env.isStatic || env.jitter == null) items.push({ id: "stability", state: STATE.na, text: env.isStatic ? "Tidak berlaku untuk foto unggahan." : "Kestabilan belum diukur." });
  else if (env.jitter > Q.jitterBad) { items.push({ id: "stability", state: STATE.buruk, text: "Banyak gerakan. Tahan kamera/ponsel pada penyangga dan duduk diam sejenak." }); blockers.push("Gambar terlalu banyak bergerak."); }
  else if (env.jitter > Q.jitterGood) items.push({ id: "stability", state: STATE.perlu, text: "Sedikit bergerak. Tahan posisi beberapa detik." });
  else items.push({ id: "stability", state: STATE.baik, text: "Stabil." });

  if (!frame || !meta) {
    items.push({ id: "body", state: STATE.buruk, text: view === "superior" ? "Tubuh belum terdeteksi. Pastikan kepala dan kedua bahu terlihat dari atas." : "Tubuh belum terdeteksi. Masuk ke bingkai dan duduk dari samping." });
    items.push({ id: "distance", state: STATE.na, text: "Jarak kamera belum dapat dinilai." });
    items.push({ id: "view", state: STATE.na, text: "Sudut kamera belum dapat dinilai." });
    blockers.push("Tubuh belum terdeteksi.");
    return { items, blockers, canCapture: false, missing: ["tubuh"] };
  }

  if (view === "superior") return assessSuperior(frame, meta, items, blockers, T);

  // Tubuh terlihat lengkap: titik inti pada sisi yang terlihat
  const side = meta.side;
  const core = [["ear", "telinga"], ["shoulder", "bahu"], ["hip", "pinggul"], ["knee", "lutut"]];
  const recommended = [["elbow", "siku"], ["wrist", "pergelangan tangan"], ["ankle", "pergelangan kaki"]];
  const vis = (k) => {
    const l = frame.landmarks[LM[k][side]];
    if (!l) return 0;
    const inFrame = l.x >= 0 && l.x <= 1 && l.y >= 0 && l.y <= 1;
    return inFrame ? l.visibility ?? 0 : 0;
  };
  const missingCore = core.filter(([k]) => vis(k) < C.coreVisible).map(([, n]) => n);
  const missingRec = recommended.filter(([k]) => vis(k) < C.estimated).map(([, n]) => n);
  if (missingCore.length) {
    items.push({ id: "body", state: STATE.buruk, text: `Belum terlihat: ${missingCore.join(", ")}. Mundurkan kamera atau ubah sudut agar bagian ini masuk bingkai.` });
    blockers.push(`Titik penting belum terlihat (${missingCore.join(", ")}).`);
  } else if (missingRec.length) {
    items.push({ id: "body", state: STATE.perlu, text: `Titik inti terlihat. Belum jelas: ${missingRec.join(", ")}; aspek terkait akan "belum dapat dinilai".` });
  } else items.push({ id: "body", state: STATE.baik, text: "Seluruh titik utama terlihat." });

  // Jarak kamera (tinggi tubuh di bingkai)
  if (meta.bbox) {
    const h = meta.bbox.y1 - meta.bbox.y0;
    if (h < Q.bodyHeightMin) items.push({ id: "distance", state: STATE.perlu, text: "Terlalu jauh. Dekatkan kamera agar tubuh mengisi sebagian besar bingkai." });
    else if (h > Q.bodyHeightMax) items.push({ id: "distance", state: STATE.perlu, text: "Terlalu dekat. Jauhkan kamera agar kepala hingga kaki masuk bingkai." });
    else items.push({ id: "distance", state: STATE.baik, text: "Jarak kamera sesuai." });
  } else items.push({ id: "distance", state: STATE.na, text: "Jarak kamera belum dapat dinilai." });

  // Sudut kamera (tampak samping)
  if (meta.sideRatio == null) items.push({ id: "view", state: STATE.na, text: "Sudut samping belum dapat dipastikan (bahu/pinggul sisi lain belum terlihat)." });
  else if (meta.sideRatio > T.sideView.doubtful) { items.push({ id: "view", state: STATE.buruk, text: "Tubuh tampak dari depan/serong. Putar posisi kamera agar mengambil dari samping." }); blockers.push("Tubuh tidak tampak dari samping."); }
  else if (meta.sideRatio > T.sideView.ok) items.push({ id: "view", state: STATE.perlu, text: "Agak serong. Putar kamera sedikit agar benar-benar dari samping." });
  else items.push({ id: "view", state: STATE.baik, text: "Tampak dari samping." });

  return { items, blockers, canCapture: blockers.length === 0, missing: missingCore };
}


// Tampak atas: titik inti = hidung dan kedua bahu; disarankan telinga, siku, dan pergelangan kedua sisi.
function assessSuperior(frame, meta, items, blockers, T) {
  const Q = T.quality, C = T.confidence;
  const vis = (idx) => {
    const l = frame.landmarks[idx];
    if (!l) return 0;
    return l.x >= 0 && l.x <= 1 && l.y >= 0 && l.y <= 1 ? l.visibility ?? 0 : 0;
  };
  const core = [["kepala (hidung)", [LM.nose]], ["bahu kiri", [LM.shoulder.left]], ["bahu kanan", [LM.shoulder.right]]];
  const rec = [["kedua telinga", [LM.ear.left, LM.ear.right]], ["kedua siku", [LM.elbow.left, LM.elbow.right]], ["kedua pergelangan tangan", [LM.wrist.left, LM.wrist.right]]];
  const missingCore = core.filter(([, ids]) => ids.some((i) => vis(i) < C.coreVisible)).map(([n]) => n);
  const missingRec = rec.filter(([, ids]) => ids.some((i) => vis(i) < C.estimated)).map(([n]) => n);
  if (missingCore.length) {
    items.push({ id: "body", state: STATE.buruk, text: `Belum terlihat: ${missingCore.join(", ")}. Geser kamera agar kepala dan kedua bahu masuk bingkai.` });
    blockers.push(`Titik penting belum terlihat (${missingCore.join(", ")}).`);
  } else if (missingRec.length) {
    items.push({ id: "body", state: STATE.perlu, text: `Kepala dan kedua bahu terlihat. Belum jelas: ${missingRec.join(", ")}; aspek terkait akan "belum dapat dinilai".` });
  } else items.push({ id: "body", state: STATE.baik, text: "Kepala, bahu, siku, dan pergelangan tampak." });

  if (meta.bbox) {
    const span = Math.max(meta.bbox.x1 - meta.bbox.x0, meta.bbox.y1 - meta.bbox.y0);
    if (span < Q.superiorSpanMin) items.push({ id: "distance", state: STATE.perlu, text: "Terlalu jauh. Dekatkan kamera atau perbesar bingkai agar tubuh bagian atas mengisi lebih banyak ruang." });
    else if (span > Q.superiorSpanMax) items.push({ id: "distance", state: STATE.perlu, text: "Terlalu dekat. Jauhkan kamera agar kedua bahu dan lengan masuk bingkai." });
    else items.push({ id: "distance", state: STATE.baik, text: "Jarak kamera sesuai." });
  } else items.push({ id: "distance", state: STATE.na, text: "Jarak kamera belum dapat dinilai." });

  const vs = viewStateOf(meta, T);
  if (meta.rotated && vs === "doubtful") items.push({ id: "view", state: STATE.perlu, text: "Foto baru terdeteksi setelah diputar secara internal, sehingga letak titik kurang pasti dan semua nilai hanya perkiraan. Foto dengan kepala dan kedua bahu utuh di dalam bingkai memberi hasil lebih baik." });
  else if (vs == null) items.push({ id: "view", state: STATE.na, text: "Posisi kamera di atas tidak dapat dipastikan dari titik tubuh (pinggul belum terlihat). Pastikan sendiri kamera menghadap tegak lurus ke bawah dan sejajar meja/monitor." });
  else if (vs === "bad") { items.push({ id: "view", state: STATE.buruk, text: "Badan tampak panjang dibanding lebar bahu: ini lebih mirip foto dari depan/samping, bukan dari atas. Ambil foto dari atas kepala." }); blockers.push("Gambar kemungkinan bukan tampak atas."); }
  else if (vs === "doubtful") items.push({ id: "view", state: STATE.perlu, text: "Badan belum tampak memendek seperti dari atas. Pastikan kamera di atas pengguna dan menghadap tegak lurus ke bawah." });
  else items.push({ id: "view", state: STATE.baik, text: "Bentuk badan konsisten dengan tampak atas (heuristik; belum menjamin kamera tegak lurus)." });

  return { items, blockers, canCapture: blockers.length === 0, missing: missingCore };
}
