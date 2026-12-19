// Penggambar kerangka dinamis bergaya referensi: kotak biru putus-putus berlabel, lingkaran kepala,
// tulang hijau, titik putih bercincin gelap, busur sudut dengan nilai, dan garis tinggi mata.
import { LM, BONES, JOINTS } from "../pose/landmarks.js";
import { angle3, axisDiff, dirDeg } from "../analysis/geometry.js";
import { tr } from "../i18n/index.js";

const COLORS = { bone: "#22c55e", boneAttn: "#f59e0b", boneNA: "#94a3b8", joint: "#ffffff", ring: "#0a2a6b", box: "#38bdf8", eye: "rgba(34,197,94,.65)" };

export function paintBackground(ctx, W, H) {
  const g = ctx.createRadialGradient(W * 0.5, H * 0.5, H * 0.05, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
  g.addColorStop(0, "#1457f5"); g.addColorStop(0.45, "#0e3fb0"); g.addColorStop(1, "#071a4a");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(255,255,255,.04)"; ctx.lineWidth = 1;
  const step = Math.round(Math.min(W, H) / 12);
  ctx.beginPath();
  for (let x = 0; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
}

const STATUS_COLOR = { sesuai: COLORS.bone, perlu_diperhatikan: COLORS.boneAttn, belum_dapat_dinilai: COLORS.boneNA };
const STATUS_MARK = { sesuai: "✓", perlu_diperhatikan: "!", belum_dapat_dinilai: "?" };

function arc(ctx, vertex, a, c, r, color, text, S) {
  const a1 = Math.atan2(a.y - vertex.y, a.x - vertex.x), a2 = Math.atan2(c.y - vertex.y, c.x - vertex.x);
  let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = 2.2 * S; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(vertex.x, vertex.y, r, a1, a1 + d, d < 0); ctx.stroke();
  const am = a1 + d / 2, lx = vertex.x + Math.cos(am) * (r + 22 * S), ly = vertex.y + Math.sin(am) * (r + 22 * S);
  ctx.font = `600 ${Math.round(13 * S)}px system-ui, sans-serif`;
  const w = ctx.measureText(tr(text)).width + 12 * S, h = 20 * S;
  ctx.fillStyle = "rgba(11,31,51,.82)"; roundRect(ctx, lx - w / 2, ly - h / 2, w, h, 6 * S); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 1.2 * S; ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(tr(text), lx, ly + 0.5);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}


function drawBox(ctx, W, H, S, pts, label) {
  if (pts.length < 4) return;
  const pad = 26 * S;
  const x0 = Math.max(2, Math.min(...pts.map((p) => p.x)) - pad), x1 = Math.min(W - 2, Math.max(...pts.map((p) => p.x)) + pad);
  const y0 = Math.max(2, Math.min(...pts.map((p) => p.y)) - pad * 1.6), y1 = Math.min(H - 2, Math.max(...pts.map((p) => p.y)) + pad);
  ctx.save();
  ctx.strokeStyle = COLORS.box; ctx.lineWidth = 1.6 * S; ctx.setLineDash([7 * S, 5 * S]);
  roundRect(ctx, x0, y0, x1 - x0, y1 - y0, 12 * S); ctx.stroke(); ctx.setLineDash([]);
  ctx.font = `600 ${Math.round(13 * S)}px system-ui,sans-serif`;
  const tw = ctx.measureText(tr(label)).width + 20 * S;
  ctx.fillStyle = COLORS.box; roundRect(ctx, x0 + 2 * S, y0 - 11 * S, tw, 22 * S, 7 * S); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(tr(label), x0 + 12 * S, y0 + 0.5 * S);
  ctx.restore();
}

function chip(ctx, x, y, text, color, S) {
  ctx.save();
  ctx.font = `600 ${Math.round(12 * S)}px system-ui, sans-serif`;
  const w = ctx.measureText(tr(text)).width + 12 * S, h = 19 * S;
  ctx.fillStyle = "rgba(11,31,51,.85)"; roundRect(ctx, x - w / 2, y - h / 2, w, h, 6 * S); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 1.2 * S; ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(tr(text), x, y + 0.5);
  ctx.restore();
}

/** Lapisan keterangan: bagian tubuh yang tidak terlihat (kiri atas) dan label tampak (kiri bawah). */
function drawNotes(ctx, W, H, S, opts) {
  ctx.save();
  ctx.font = `600 ${Math.round(11.5 * S)}px system-ui, sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  if (opts.missing?.length) {
    const head = tr("Tidak terlihat / tidak dapat dianalisis:");
    const lines = [head, ...opts.missing.slice(0, 5).map((m) => `• ${tr(m)}`), ...(opts.missing.length > 5 ? [tr(`• +${opts.missing.length - 5} lainnya`)] : [])];
    const lh = 16 * S, w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 16 * S, h = lines.length * lh + 10 * S;
    const y0 = H - h - (opts.viewLabel ? 36 : 10) * S;      // di kiri bawah, di atas label tampak, agar tidak menutup tubuh/label lain
    ctx.fillStyle = "rgba(11,31,51,.86)"; roundRect(ctx, 8 * S, y0, w, h, 8 * S); ctx.fill();
    ctx.strokeStyle = COLORS.boneAttn; ctx.lineWidth = 1.2 * S; ctx.stroke();
    lines.forEach((l, i) => { ctx.fillStyle = i ? "#fde68a" : "#fbbf24"; ctx.fillText(l, 16 * S, y0 + 5 * S + lh * (i + 0.5)); });
  }
  if (opts.viewLabel) {
    const w = ctx.measureText(tr(opts.viewLabel)).width + 16 * S, h = 20 * S;
    ctx.fillStyle = "rgba(11,31,51,.82)"; roundRect(ctx, 8 * S, H - h - 8 * S, w, h, 7 * S); ctx.fill();
    ctx.fillStyle = "#bfdbfe"; ctx.fillText(tr(opts.viewLabel), 16 * S, H - h / 2 - 8 * S);
  }
  ctx.restore();
}

/** Tampak atas: garis bahu, putaran bahu terhadap sumbu kamera, garis telinga, lengan atas mengembang. */
function drawSuperior(ctx, W, H, S, frame, opts) {
  const L = frame.landmarks;
  const P = (i) => ({ x: L[i].x * W, y: L[i].y * H, v: L[i].visibility ?? 0 });
  const vis = (i, th = 0.35) => L[i] && (L[i].visibility ?? 0) >= th && L[i].x >= -0.02 && L[i].x <= 1.02 && L[i].y >= -0.02 && L[i].y <= 1.02;
  const st = {}; (opts.metrics || []).forEach((m) => { st[m.id] = m; });
  const color = (id) => (st[id] ? STATUS_COLOR[st[id].status] : COLORS.bone);
  const mark = (id) => (st[id] ? STATUS_MARK[st[id].status] : "");

  drawBox(ctx, W, H, S, [0, 7, 8, 11, 12, 13, 14, 15, 16, 19, 20].filter((i) => vis(i)).map(P), opts.label || "Pekerja");

  const shoulders = vis(11) && vis(12);
  let mid = null;
  if (shoulders) {
    const a = P(11), b = P(12);
    mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    // sumbu kamera (garis mendatar) dan sumbu tegak lurus (arah depan–belakang badan bila kamera sejajar meja)
    ctx.save(); ctx.strokeStyle = COLORS.eye; ctx.lineWidth = 1.2 * S; ctx.setLineDash([3 * S, 5 * S]);
    ctx.beginPath(); ctx.moveTo(0, mid.y); ctx.lineTo(W, mid.y); ctx.moveTo(mid.x, 0); ctx.lineTo(mid.x, H); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = `500 ${Math.round(11 * S)}px system-ui,sans-serif`; ctx.fillStyle = "rgba(187,247,208,.85)"; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillText(tr("sumbu kamera"), 8 * S, mid.y - 3 * S); ctx.restore();
  }

  // tulang: bahu, lengan atas, lengan bawah, tangan
  const drawBone = (i, j, col, w = 5) => {
    if (!vis(i) || !vis(j)) return;
    const a = P(i), b = P(j);
    ctx.save(); ctx.lineCap = "round"; ctx.globalAlpha = Math.min(1, 0.35 + 0.65 * Math.min(a.v, b.v));
    ctx.strokeStyle = col; ctx.lineWidth = w * S; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
  };
  drawBone(11, 12, color("sh_rot"), 6);
  const range = st.upperarm_flare?.range;
  const flareCol = (val) => (st.upperarm_flare?.status === "belum_dapat_dinilai" ? COLORS.boneNA : range && (val < range[0] || val > range[1]) ? COLORS.boneAttn : COLORS.bone);
  let perp = null;
  if (shoulders) perp = dirDeg(P(11), P(12)) + 90;
  for (const [sh, el, wr, ix] of [[11, 13, 15, 19], [12, 14, 16, 20]]) {
    let col = COLORS.bone, val = null;
    if (perp != null && vis(sh) && vis(el) && Math.hypot(P(el).x - P(sh).x, P(el).y - P(sh).y) > 0.15 * Math.hypot(P(11).x - P(12).x, P(11).y - P(12).y)) {
      val = axisDiff(dirDeg(P(sh), P(el)), perp); col = flareCol(val);
    }
    drawBone(sh, el, col, 5); drawBone(el, wr, COLORS.bone, 4); drawBone(wr, ix, COLORS.bone, 3);
    if (val != null) { const a = P(sh), b = P(el); chip(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2 - 16 * S, `${Math.round(val)}° ${st.upperarm_flare ? STATUS_MARK[st.upperarm_flare.status] : ""}`.trim(), col, S); }
  }

  // putaran bahu: busur antara sumbu mendatar dan garis bahu
  if (shoulders && st.sh_rot) {
    const a = P(11), b = P(12), r = Math.min(70 * S, Math.hypot(a.x - b.x, a.y - b.y) * 0.35);
    const dir = b.x >= a.x ? 1 : -1, end = dir === 1 ? b : a;
    arc(ctx, mid, { x: mid.x + dir * r, y: mid.y }, end, r, color("sh_rot"), st.sh_rot.value != null ? `${st.sh_rot.value}° ${mark("sh_rot")}` : "?", S);
  }

  // kepala: lingkaran di sekitar telinga + garis telinga
  if (vis(7) && vis(8)) {
    const a = P(7), b = P(8), c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, r = Math.max(16 * S, Math.hypot(a.x - b.x, a.y - b.y) * 0.75);
    ctx.save(); ctx.fillStyle = "rgba(34,197,94,.14)"; ctx.strokeStyle = "rgba(34,197,94,.9)"; ctx.lineWidth = 1.6 * S;
    ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    drawBone(7, 8, color("neck_rot"), 4);
    if (st.neck_rot?.value != null) chip(ctx, c.x, c.y - r - 14 * S, `kepala ${st.neck_rot.value}° ${mark("neck_rot")}`, color("neck_rot"), S);
  } else if (vis(0)) {
    const n = P(0); ctx.save(); ctx.strokeStyle = "rgba(34,197,94,.9)"; ctx.lineWidth = 1.6 * S; ctx.setLineDash([4 * S, 4 * S]);
    ctx.beginPath(); ctx.arc(n.x, n.y, 22 * S, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }

  ctx.save();
  for (const i of [0, 7, 8, 11, 12, 13, 14, 15, 16, 19, 20]) {
    if (!vis(i)) continue;
    const p = P(i), big = i === 11 || i === 12 || i === 13 || i === 14;
    ctx.globalAlpha = Math.min(1, 0.4 + 0.6 * p.v); ctx.fillStyle = COLORS.joint; ctx.strokeStyle = COLORS.ring; ctx.lineWidth = 2.4 * S;
    ctx.beginPath(); ctx.arc(p.x, p.y, (big ? 6.5 : 4.5) * S, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  drawNotes(ctx, W, H, S, opts);
}

/**
 * @param opts { video?: CanvasImageSource, background:'video'|'dark', metrics?: array hasil evaluate(), side, label, simulated }
 */
export function drawPose(ctx, W, H, frame, opts = {}) {
  const S = Math.max(0.8, Math.min(W, H) / 480);
  ctx.clearRect(0, 0, W, H);
  if (opts.background === "video" && opts.video) {
    ctx.drawImage(opts.video, 0, 0, W, H);
    ctx.fillStyle = "rgba(11,31,51,.22)"; ctx.fillRect(0, 0, W, H);
  } else paintBackground(ctx, W, H);

  if (opts.simulated) {
    ctx.save(); ctx.font = `700 ${Math.round(12 * S)}px system-ui,sans-serif`; ctx.fillStyle = "#fbbf24"; ctx.textAlign = "right"; ctx.textBaseline = "top";
    ctx.fillText(tr("SIMULASI — BUKAN DATA PENGGUNA"), W - 10 * S, 10 * S); ctx.restore();
  }
  if (!frame) { drawNotes(ctx, W, H, S, opts); return; }

  const L = frame.landmarks, side = opts.side || "left";
  const P = (i) => ({ x: L[i].x * W, y: L[i].y * H, v: L[i].visibility ?? 0 });
  const vis = (i, th = 0.35) => L[i] && (L[i].visibility ?? 0) >= th && L[i].x >= -0.02 && L[i].x <= 1.02 && L[i].y >= -0.02 && L[i].y <= 1.02;
  const status = {};
  (opts.metrics || []).forEach((m) => { status[m.id] = m; });

  if (opts.view === "superior") { drawSuperior(ctx, W, H, S, frame, opts); return; }

  // kotak pembatas + label
  drawBox(ctx, W, H, S, JOINTS.concat([0]).filter((i) => vis(i)).map(P), opts.label || "Pekerja");

  // garis tinggi mata (perkiraan dari telinga)
  if (vis(LM.ear[side])) {
    const ey = P(LM.ear[side]).y;
    ctx.save(); ctx.strokeStyle = COLORS.eye; ctx.lineWidth = 1.2 * S; ctx.setLineDash([2 * S, 4 * S]);
    ctx.beginPath(); ctx.moveTo(0, ey); ctx.lineTo(W, ey); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = `500 ${Math.round(11 * S)}px system-ui,sans-serif`; ctx.fillStyle = "rgba(187,247,208,.85)"; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillText(tr("tinggi mata (perkiraan)"), 8 * S, ey - 3 * S); ctx.restore();
  }

  // tulang: sisi terlihat lebih tebal, sisi jauh lebih tipis
  const sideSet = new Set(Object.values(LM).flatMap((v) => (typeof v === "object" ? [v[side]] : [])));
  const boneColor = (a, b) => {
    const map = { "11-13": "upperarm", "13-15": "forearm", "11-23": "trunk", "23-25": "thigh", "25-27": "shin", "7-11": "neck", "15-19": "wrist", "27-29": "foot", "29-31": "foot", "27-31": "foot" };
    const m = status[map[`${a}-${b}`]];
    return m ? STATUS_COLOR[m.status] : COLORS.bone;
  };
  ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const [a, b] of BONES) {
    if (!vis(a) || !vis(b)) continue;
    const near = sideSet.has(a) && sideSet.has(b);
    const pa = P(a), pb = P(b);
    ctx.globalAlpha = Math.min(1, 0.35 + 0.65 * Math.min(pa.v, pb.v)) * (near ? 1 : 0.55);
    ctx.strokeStyle = boneColor(a, b); ctx.lineWidth = (near ? 5 : 3) * S;
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
  }
  ctx.restore();

  // lingkaran kepala
  if (vis(LM.ear[side]) && vis(LM.shoulder[side])) {
    const e = P(LM.ear[side]), s = P(LM.shoulder[side]);
    const r = Math.max(14 * S, Math.hypot(e.x - s.x, e.y - s.y) * 0.62);
    ctx.save(); ctx.fillStyle = "rgba(34,197,94,.16)"; ctx.strokeStyle = "rgba(34,197,94,.9)"; ctx.lineWidth = 1.6 * S;
    ctx.beginPath(); ctx.arc(e.x, e.y - r * 0.25, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
  }

  // busur sudut: siku, pinggul, lutut, leher
  const A = (name, i, j, k, key, fmt) => {
    if (!vis(i) || !vis(j) || !vis(k)) return;
    const a = P(i), b = P(j), c = P(k);
    const m = status[key];
    const col = m ? STATUS_COLOR[m.status] : COLORS.bone;
    const val = m && m.value != null ? m.value : null;
    const txt = val != null ? `${fmt ? fmt(val) : val}° ${STATUS_MARK[m.status]}` : `${Math.round(angle3({ x: a.x, y: a.y }, { x: b.x, y: b.y }, { x: c.x, y: c.y }) ?? 0)}°`;
    arc(ctx, b, a, c, 24 * S, col, txt, S);
  };
  A("siku", LM.shoulder[side], LM.elbow[side], LM.wrist[side], "elbow");
  A("pinggul", LM.shoulder[side], LM.hip[side], LM.knee[side], "hip");
  A("lutut", LM.hip[side], LM.knee[side], LM.ankle[side], "knee");

  // titik sendi
  ctx.save();
  for (const i of JOINTS) {
    if (!vis(i)) continue;
    const p = P(i), near = sideSet.has(i), r = (near ? 6.5 : 4.5) * S;
    ctx.globalAlpha = Math.min(1, 0.4 + 0.6 * p.v);
    ctx.fillStyle = COLORS.joint; ctx.strokeStyle = COLORS.ring; ctx.lineWidth = 2.4 * S;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  drawNotes(ctx, W, H, S, opts);
}
