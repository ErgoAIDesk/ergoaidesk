// Pembentukan objek hasil sesi analisis (tanpa gambar/video).
import { THRESHOLDS } from "./thresholds.js";
import { JOINTS } from "../pose/landmarks.js";
import { packCoverage } from "./coverage.js";

const r3 = (v) => Math.round(v * 1000) / 1000;

/** Ambil subset titik untuk menggambar ulang kerangka (BUKAN foto). */
export function packKeypoints(frame) {
  if (!frame) return [];
  return JOINTS.concat([0]).map((i) => {
    const l = frame.landmarks[i];
    return { i, x: r3(l.x), y: r3(l.y), v: Math.round((l.visibility ?? 0) * 100) / 100 };
  });
}

export function unpackKeypoints(kps, width, height) {
  const L = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }));
  for (const k of kps || []) L[k.i] = { x: k.x, y: k.y, z: 0, visibility: k.v };
  return { landmarks: L, width, height };
}

export function buildResult({ id, agg, frame, source, provider, complexity, quality, manual, coverage = null, now = new Date() }) {
  return {
    id,
    createdAt: now.toISOString(),
    source,                                   // "camera" | "upload" | "demo"
    isDemo: !!provider.isSimulated,
    model: { name: provider.name, version: provider.version, complexity },
    thresholdsVersion: THRESHOLDS.version,
    thresholdsReview: THRESHOLDS.reviewStatus,
    view: agg.view ?? agg.meta.view ?? "lateral",
    side: agg.meta.side ?? "left",
    facing: agg.meta.facing,
    frames: agg.frames,
    frameSize: frame ? { w: frame.width, h: frame.height } : null,
    quality: (quality?.items || []).map(({ id: qid, state, text }) => ({ id: qid, state, text })),
    manual: { ...manual },
    overall: agg.overall,
    metrics: agg.metrics.map((m) => ({
      id: m.id, label: m.label, unit: m.unit, value: m.value, status: m.status, basis: m.basis,
      confidence: m.confidence, range: m.range, reason: m.reason, recommendation: m.recommendation
    })),
    coverage: packCoverage(coverage),
    keypoints: packKeypoints(frame)
  };
}

/** Bentuk payload untuk API backend (tanpa field lokal). */
export function toApiPayload(res) {
  return {
    client_id: res.id,
    source: res.source,
    is_demo: res.isDemo,
    created_at: res.createdAt,
    model_name: res.model.name,
    model_version: res.model.version,
    thresholds_version: res.thresholdsVersion,
    overall: res.overall,
    quality: res.quality,
    metrics: res.metrics,
    inputs: res.manual,
    view: res.view ?? "lateral",
    coverage: res.coverage ?? null,
    keypoints: res.keypoints
  };
}

export function recommendationsOf(res) {
  const seen = new Set();
  return res.metrics.filter((m) => m.recommendation && !seen.has(m.recommendation) && seen.add(m.recommendation)).map((m) => ({ id: m.id, text: m.recommendation }));
}
