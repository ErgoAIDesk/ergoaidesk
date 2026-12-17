// Peta keterlihatan bagian tubuh: bagian mana yang terlihat, mana yang tidak, dan MENGAPA tidak dapat dianalisis.
// Tanpa DOM, dapat diuji di Node. Tidak mengisi nilai: hanya menjelaskan apa yang terlihat dan apa dampaknya.
import { LM } from "../pose/landmarks.js";
import { THRESHOLDS } from "./thresholds.js";

// Bagian tubuh, titik model yang mewakilinya, dan aspek (id metrik) yang bergantung padanya per tampak.
const PARTS = [
  { id: "head", label: "Kepala dan leher", sided: false,
    // tampak samping: hidung dan telinga sisi dekat; tampak atas: hidung dan kedua telinga
    pts: (_s, near, view) => (view === "superior" ? [LM.nose, LM.ear.left, LM.ear.right] : [LM.nose, LM.ear[near]]),
    hide: "Wajah/telinga tertutup rambut, topi, masker, atau kepala menunduk/terlalu dekat kamera.",
    affects: { lateral: ["neck"], superior: ["neck_rot", "head_shift"] } },
  { id: "shoulder", label: "Bahu", sided: true, pts: (s) => [LM.shoulder[s]],
    hide: "Bahu tertutup sandaran, pakaian tebal, atau bagian tubuh lain.",
    affects: { lateral: ["trunk", "neck", "upperarm", "elbow", "hip"], superior: ["sh_rot", "neck_rot", "upperarm_flare", "asym_elbow", "asym_wrist", "asym_flare", "head_shift"] } },
  { id: "elbow", label: "Siku", sided: true, pts: (s) => [LM.elbow[s]],
    hide: "Siku tertutup badan, sandaran lengan, atau pakaian longgar.",
    affects: { lateral: ["elbow", "upperarm", "forearm"], superior: ["upperarm_flare", "asym_flare", "asym_elbow"] } },
  { id: "wrist", label: "Pergelangan dan tangan", sided: true, pts: (s) => [LM.wrist[s]],
    hide: "Tangan tertutup meja, keyboard, atau monitor.",
    affects: { lateral: ["elbow", "forearm", "wrist"], superior: ["asym_wrist"] } },
  { id: "hip", label: "Pinggul", sided: true, pts: (s) => [LM.hip[s]],
    hide: "Pinggul tertutup meja, sandaran kursi, atau pakaian longgar.",
    affects: { lateral: ["hip", "trunk", "thigh"], superior: [] } },
  { id: "knee", label: "Lutut", sided: true, pts: (s) => [LM.knee[s]],
    hide: "Lutut tertutup meja atau kolong meja.",
    affects: { lateral: ["hip", "knee", "thigh", "shin"], superior: [] } },
  { id: "ankle", label: "Pergelangan kaki", sided: true, pts: (s) => [LM.ankle[s]],
    hide: "Kaki tertutup kolong meja atau di luar bingkai bawah.",
    affects: { lateral: ["knee", "shin", "foot"], superior: [] } },
  { id: "foot", label: "Telapak kaki", sided: true, pts: (s) => [LM.heel[s], LM.toe[s]],
    hide: "Telapak kaki tertutup kolong meja, sepatu gelap, atau di luar bingkai.",
    affects: { lateral: ["foot"], superior: [] } }
];

const SIDE_LABEL = { left: "kiri", right: "kanan" };

// Bagian yang tidak dianalisis pada tampak atas: sudutnya terjadi pada bidang vertikal.
const SUPERIOR_SKIP = new Set(["hip", "knee", "ankle", "foot"]);

/** Nilai terburuk dari titik-titik sebuah bagian: kondisi tiap titik dan mengapa. */
function inspect(frame, idxs, T) {
  const C = T.confidence;
  let worst = { state: "ok", vis: 1, why: null };
  const rank = { ok: 0, partial: 1, none: 2 };
  for (const i of idxs) {
    const l = frame.landmarks[i];
    let state = "none", why = "absent", vis = 0;
    if (l) {
      const v = l.visibility ?? 0;
      const out = l.x < 0 || l.x > 1 || l.y < 0 || l.y > 1;
      const edge = l.x < 0.02 || l.x > 0.98 || l.y < 0.02 || l.y > 0.98;
      vis = out ? 0 : v;
      if (out) { state = "none"; why = "out"; }
      else if (v < C.estimated) { state = "none"; why = edge ? "out" : "hidden"; }
      else if (v < C.detected) { state = "partial"; why = "mid"; }
      else { state = "ok"; why = null; }
    }
    if (rank[state] > rank[worst.state] || (rank[state] === rank[worst.state] && vis < worst.vis)) worst = { state, vis, why };
  }
  return worst;
}

const pct = (v) => `${Math.round(v * 100)}%`;

function reasonOf(part, w) {
  if (w.why === "out") return "Berada di luar atau terpotong tepi bingkai. Mundurkan kamera atau geser posisi agar bagian ini masuk bingkai.";
  if (w.why === "hidden" || w.why === "absent") return `Tidak terdeteksi jelas (keyakinan ${pct(w.vis)}). Kemungkinan tertutup atau pencahayaan kurang: ${part.hide}`;
  if (w.why === "mid") return `Terdeteksi dengan keyakinan sedang (${pct(w.vis)}); nilai yang bergantung padanya paling tinggi berstatus perkiraan.`;
  return "";
}

/**
 * @param frame {landmarks,width,height}
 * @param meta  hasil measure().meta (view, side)
 * @returns {view, cells[], notApplicable[], summary}
 */
export function buildCoverage(frame, meta, T = THRESHOLDS) {
  const view = meta?.view ?? "lateral";
  const near = meta?.side ?? "left";
  const cells = [];
  for (const part of PARTS) {
    const sides = part.sided ? ["left", "right"] : [null];
    for (const s of sides) {
      const labelParts = [part.label, s ? `(${SIDE_LABEL[s]})` : ""].filter(Boolean).join(" ");
      const affects = (part.affects[view] || []).map((id) => T.metrics[id]?.label).filter(Boolean);
      const base = { part: part.id, side: s, label: labelParts, affects };
      if (view === "superior" && SUPERIOR_SKIP.has(part.id)) {
        cells.push({ ...base, state: "skip", reason: "Tidak dinilai pada tampak atas: sudut bagian ini terjadi pada bidang vertikal dan sendinya umumnya tertutup meja. Gunakan tampak samping." });
        continue;
      }
      if (view === "lateral" && part.sided && s !== near) {
        cells.push({ ...base, state: "skip", reason: `Sisi ${SIDE_LABEL[s]} jauh dari kamera: pada tampak samping hanya sisi ${SIDE_LABEL[near]} yang dinilai (sisi ini tetap digambar bila terlihat).` });
        continue;
      }
      if (!frame) { cells.push({ ...base, state: "none", reason: "Tubuh belum terdeteksi." }); continue; }
      const w = inspect(frame, part.pts(s, near, view), T);
      cells.push({ ...base, state: w.state, reason: reasonOf(part, w) });
    }
  }

  const notApplicable = view === "lateral"
    ? [{ label: "Putaran bahu, putaran kepala, dan lengan mengembang ke samping", reason: "Gerakan pada bidang datar tidak terlihat dari samping. Gunakan tampak atas." },
       { label: "Perbandingan sisi kiri dan kanan", reason: "Hanya satu sisi tubuh yang dianalisis dari satu foto samping. Unggah foto sisi kiri dan sisi kanan sekaligus agar dibandingkan, atau gunakan tampak atas." }]
    : [{ label: "Sudut siku, pinggul, lutut, kemiringan badan, kepala maju, sudut pergelangan tangan, dan telapak kaki", reason: "Sudut ini terjadi pada bidang vertikal sehingga tidak dapat diukur dari atas. Gunakan tampak samping." },
       { label: "Pose duduk bersandar atau membungkuk", reason: "Kedalaman (maju–mundur) hanya tampak sebagai perspektif dari atas dan tidak dapat diukur dari gambar 2D." }];

  const counted = cells.filter((c) => c.state !== "skip");
  const summary = {
    ok: counted.filter((c) => c.state === "ok").length,
    partial: counted.filter((c) => c.state === "partial").length,
    none: counted.filter((c) => c.state === "none").length,
    total: counted.length,
    skipped: cells.length - counted.length
  };
  return { view, cells, notApplicable, summary };
}

/** Ringkas untuk disimpan (tanpa teks panjang berulang) dan dikirim ke API. */
export function packCoverage(cov) {
  if (!cov) return null;
  return {
    view: cov.view,
    summary: cov.summary,
    cells: cov.cells.map((c) => ({ part: c.part, side: c.side, label: c.label, state: c.state, reason: c.reason, affects: c.affects })),
    notApplicable: cov.notApplicable
  };
}

/** Teks singkat nama bagian yang tidak terlihat, untuk lapisan pada kanvas. */
export function missingLabels(cov) {
  if (!cov) return [];
  return cov.cells.filter((c) => c.state === "none").map((c) => c.label.toLowerCase());
}
