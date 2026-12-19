// Model 3D interaktif pekerja duduk untuk beranda. Tanpa pustaka: proyeksi perspektif sendiri di kanvas 2D.
// Ini ILUSTRASI, bukan hasil analisis. Status per sudut memakai rentang awal yang sama dengan aplikasi (THRESHOLDS,
// belum ditinjau ahli). Sumbu dunia (cm): x = arah depan/monitor, y = atas, z = kiri-kanan.
import { tr } from "../i18n/index.js";
import { THRESHOLDS } from "../analysis/thresholds.js";
import { h } from "./dom.js";

export const POSE_LIMITS = { elbow: [60, 160], hip: [60, 160], knee: [60, 160], trunk: [-40, 45], neck: [-10, 50] };
export const POSE_LABELS = { elbow: "Siku", hip: "Pinggul", knee: "Lutut", trunk: "Badan", neck: "Kepala" };
export const PRESETS = {
  ideal: { name: "Seimbang", elbow: 100, hip: 100, knee: 100, trunk: -10, neck: 8 },
  slouch: { name: "Membungkuk", elbow: 100, hip: 72, knee: 95, trunk: 34, neck: 40 },
  lowscreen: { name: "Layar terlalu rendah", elbow: 100, hip: 100, knee: 100, trunk: 12, neck: 38 },
  lowkeys: { name: "Papan ketik terlalu rendah", elbow: 148, hip: 100, knee: 100, trunk: 6, neck: 14 }
};
export const VIEW_PRESETS = {
  samping: { yaw: 0, pitch: 6, label: "Samping" },
  atas: { yaw: 90, pitch: 90, label: "Atas" },
  belakang: { yaw: 90, pitch: 8, label: "Belakang" },
  depan: { yaw: -90, pitch: 8, label: "Depan" }
};

const rad = (d) => (d * Math.PI) / 180;
const dir = (deg) => [Math.sin(rad(deg)), Math.cos(rad(deg))];   // dari vertikal ke atas; positif = ke depan (+x)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function statusOf(id, v) {
  const [a, b] = THRESHOLDS.metrics[id].ok;
  return v >= a && v <= b ? "sesuai" : "perlu_diperhatikan";
}

// Rangka dari lima sudut. Semua sudut sendi adalah sudut dalam (antara dua ruas), badan dan kepala dari tegak.
export function buildBody(p) {
  const P = [0, 50, 0];
  const dT = dir(p.trunk), S = [P[0] + 50 * dT[0], P[1] + 50 * dT[1], 0];
  const dH = dir(p.neck), H = [S[0] + 27 * dH[0], S[1] + 27 * dH[1], 0];
  const thighAng = p.trunk + p.hip, dK = dir(thighAng);
  const shinAng = thighAng + 180 - p.knee, dA = dir(shinAng);
  const side = (z) => {
    const hip = [P[0], P[1], z * 0.47];
    const K = [hip[0] + 42 * dK[0], hip[1] + 42 * dK[1], hip[2]];
    const A = [K[0] + 42 * dA[0], K[1] + 42 * dA[1], hip[2]];
    const T = [A[0] + 14, Math.max(0, A[1] - 8), hip[2]];
    const Sh = [S[0], S[1] - 2, z];
    const upAng = 176, dU = dir(upAng);
    const E = [Sh[0] + 28 * dU[0], Sh[1] + 28 * dU[1], z];
    const foreAng = upAng + 180 + p.elbow, dF = dir(foreAng);
    const W = [E[0] + 26 * dF[0], E[1] + 26 * dF[1], z];
    const Hd = [W[0] + 9 * dF[0], W[1] + 9 * dF[1], z];
    return { hip, K, A, T, Sh, E, W, Hd };
  };
  return { P, S, H, L: side(19), R: side(-19) };
}

export function angleAt(a, b, c) {   // sudut dalam di b (derajat) pada bidang x-y
  const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]];
  const d = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2));
  return (Math.acos(clamp(d, -1, 1)) * 180) / Math.PI;
}

export function makeCamera({ yaw, pitch, scale, dist = 330, target = [28, 70, 0] }) {
  const cy = Math.cos(rad(yaw)), sy = Math.sin(rad(yaw)), cp = Math.cos(rad(pitch)), sp = Math.sin(rad(pitch));
  return (p) => {
    const x = p[0] - target[0], y = p[1] - target[1], z = p[2] - target[2];
    const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
    const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
    const k = dist / (dist - z2);
    return { x: x1 * k * scale, y: -y2 * k * scale, z: z2, k };
  };
}

const STATUS_COL = { sesuai: "#3df5a0", perlu_diperhatikan: "#ffc53d" };

function scene(p) {
  const b = buildBody(p);
  const st = (id) => STATUS_COL[statusOf(id, p[id])];
  const prims = [];
  const poly = (pts, fill, stroke) => prims.push({ t: "poly", pts, fill, stroke });
  const line = (a, c, w, col, glow) => prims.push({ t: "line", a, b: c, w, col, glow });
  const dot = (pt, r, col) => prims.push({ t: "dot", pt, r, col });
  // meja, papan ketik, monitor
  const deskY = 67;
  poly([[30, deskY, -58], [104, deskY, -58], [104, deskY, 58], [30, deskY, 58]], "rgba(255,255,255,.20)", "rgba(255,255,255,.55)");
  for (const [x, z] of [[34, -54], [100, -54], [34, 54], [100, 54]]) line([x, 0, z], [x, deskY, z], 2.2, "rgba(255,255,255,.35)");
  poly([[40, deskY + 1, -21], [66, deskY + 1, -21], [66, deskY + 1, 21], [40, deskY + 1, 21]], "rgba(0,194,255,.55)", "rgba(255,255,255,.7)");
  line([93, deskY, 0], [93, 88, 0], 3, "rgba(255,255,255,.6)");
  poly([[94, 88, -30], [94, 88, 30], [94, 120, 30], [94, 120, -30]], "rgba(8,24,70,.85)", "#00c2ff");
  poly([[93.5, 92, -26], [93.5, 92, 26], [93.5, 116, 26], [93.5, 116, -26]], "rgba(21,101,255,.55)", null);
  // kursi
  const seat = 46;
  poly([[-20, seat, -23], [22, seat, -23], [22, seat, 23], [-20, seat, 23]], "rgba(255,61,139,.45)", "rgba(255,255,255,.55)");
  poly([[-22, seat, -21], [-26, seat + 52, -21], [-26, seat + 52, 21], [-22, seat, 21]], "rgba(255,61,139,.35)", "rgba(255,255,255,.5)");
  line([0, 0, 0], [0, seat, 0], 3, "rgba(255,255,255,.5)");
  for (let i = 0; i < 5; i++) { const a = rad(72 * i + 18); line([0, 2, 0], [24 * Math.cos(a), 2, 24 * Math.sin(a)], 2.4, "rgba(255,255,255,.45)"); }
  // badan (volume tembus pandang)
  poly([b.L.Sh, b.R.Sh, [b.P[0], b.P[1], -9], [b.P[0], b.P[1], 9]], "rgba(124,92,255,.30)", "rgba(255,255,255,.35)");
  // tulang
  line(b.P, b.S, 6, st("trunk"), true);
  line(b.S, b.H, 5, st("neck"), true);
  line(b.L.Sh, b.R.Sh, 4, "rgba(255,255,255,.75)");
  line([b.P[0], b.P[1], -9], [b.P[0], b.P[1], 9], 4, "rgba(255,255,255,.75)");
  for (const s of [b.L, b.R]) {
    line(s.hip, s.K, 5, st("hip"), true); line(s.K, s.A, 5, st("knee"), true); line(s.A, s.T, 3.5, "rgba(255,255,255,.8)");
    line(s.Sh, s.E, 4.5, "rgba(255,255,255,.85)", true); line(s.E, s.W, 4.5, st("elbow"), true); line(s.W, s.Hd, 3, "rgba(255,255,255,.8)");
    for (const j of [s.hip, s.K, s.A, s.Sh, s.E, s.W]) dot(j, 3.6, "#fff");
  }
  dot(b.P, 4.2, "#fff"); dot(b.S, 4.2, "#fff");
  prims.push({ t: "head", c: b.H, r: 11.5, nose: [b.H[0] + 12.5, b.H[1] - 1, 0] });
  return { b, prims };
}

const lerp = (a, b, t) => a + (b - a) * t;
const shortest = (from, to) => from + ((((to - from) % 360) + 540) % 360) - 180;

export function Hero3D() {
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const st = { p: { ...PRESETS.ideal }, tp: { ...PRESETS.ideal }, yaw: 28, pitch: 12, tween: null, auto: !reduce, resumeAt: 0, dragging: false, last: 0, visible: true, raf: 0, t0: performance.now() };
  const canvas = h("canvas", { class: "h3d-canvas", tabindex: "0", role: "img", "aria-label": "Model 3D pekerja duduk di meja komputer. Seret untuk memutar. Tombol panah memutar, tombol di bawah mengganti sudut pandang." });
  const ctx = canvas.getContext("2d");
  const summary = h("p", { class: "sr-only", "aria-live": "polite" });
  const viewBtns = {}, presetBtns = {}, rows = {};
  let W = 320, H = 260, dpr = 1;

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.round(r.width); H = Math.round(r.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    invalidate();
  };

  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const scale = Math.min(W / 215, H / 190);
    const cam = makeCamera({ yaw: st.yaw, pitch: st.pitch, scale });
    const cx = W / 2, cy = H * 0.52;
    const proj = (p) => { const q = cam(p); return { x: cx + q.x, y: cy + q.y, z: q.z, k: q.k }; };
    // lantai: kisi
    ctx.lineWidth = 1; ctx.strokeStyle = "rgba(255,255,255,.16)";
    for (let x = -60; x <= 120; x += 20) { const a = proj([x, 0, -70]), c = proj([x, 0, 70]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke(); }
    for (let z = -70; z <= 70; z += 20) { const a = proj([-60, 0, z]), c = proj([120, 0, z]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke(); }
    const { b, prims } = scene(st.p);
    const items = prims.map((it) => {
      if (it.t === "poly") { const pts = it.pts.map(proj); return { ...it, pts, d: pts.reduce((s, q) => s + q.z, 0) / pts.length }; }
      if (it.t === "line") { const a = proj(it.a), c = proj(it.b); return { ...it, a, b: c, d: (a.z + c.z) / 2 }; }
      if (it.t === "dot") { const q = proj(it.pt); return { ...it, q, d: q.z }; }
      const c = proj(it.c), n = proj(it.nose); return { ...it, c, n, d: c.z };
    }).sort((u, v) => u.d - v.d);
    const pulse = 0.5 + 0.5 * Math.sin((now - st.t0) / 420);
    for (const it of items) {
      const fade = clamp(0.62 + it.d / 260, 0.45, 1);
      ctx.globalAlpha = fade;
      if (it.t === "poly") {
        ctx.beginPath(); it.pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath();
        ctx.fillStyle = it.fill; ctx.fill(); if (it.stroke) { ctx.strokeStyle = it.stroke; ctx.lineWidth = 1.2; ctx.stroke(); }
      } else if (it.t === "line") {
        ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = it.col; ctx.lineWidth = Math.max(1, it.w * ((it.a.k + it.b.k) / 2) * scale * 0.42);
        if (it.glow) { ctx.shadowColor = it.col; ctx.shadowBlur = 9 + 5 * pulse; }
        ctx.beginPath(); ctx.moveTo(it.a.x, it.a.y); ctx.lineTo(it.b.x, it.b.y); ctx.stroke(); ctx.restore();
      } else if (it.t === "dot") {
        const r = it.r * it.q.k * scale * 0.42 * 1.5;
        ctx.beginPath(); ctx.arc(it.q.x, it.q.y, r, 0, 7); ctx.fillStyle = it.col; ctx.fill(); ctx.strokeStyle = "#0a2a6b"; ctx.lineWidth = 1.6; ctx.stroke();
      } else {
        const r = it.r * it.c.k * scale;
        const g = ctx.createRadialGradient(it.c.x - r * 0.3, it.c.y - r * 0.3, r * 0.2, it.c.x, it.c.y, r);
        g.addColorStop(0, "#ffe9a8"); g.addColorStop(1, "#ffb21f");
        ctx.beginPath(); ctx.arc(it.c.x, it.c.y, r, 0, 7); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(it.c.x, it.c.y); ctx.lineTo(it.n.x, it.n.y); ctx.strokeStyle = "#0a2a6b"; ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // label sudut pada sisi dekat kamera
    const near = (st.yaw > 90 || st.yaw < -90) ? b.R : b.L;
    const labels = [["elbow", near.E], ["hip", [b.P[0], b.P[1], near.Sh[2]]], ["knee", near.K], ["trunk", [(b.P[0] + b.S[0]) / 2, (b.P[1] + b.S[1]) / 2, 0]], ["neck", [(b.S[0] + b.H[0]) / 2, (b.S[1] + b.H[1]) / 2, 0]]];
    const fs = Math.max(11, Math.min(14, W / 30));
    ctx.font = `700 ${fs}px system-ui,sans-serif`; ctx.textBaseline = "middle";
    const boxes = labels.map(([id, pt]) => {
      const q = proj(pt), status = statusOf(id, st.p[id]);
      const text = `${tr(POSE_LABELS[id])} ${Math.round(st.p[id])}° ${status === "sesuai" ? "✓" : "!"}`;
      const tw = ctx.measureText(text).width + 14;
      return { q, text, tw, col: STATUS_COL[status], bx: q.x + (id === "neck" || id === "trunk" ? -tw - 12 : 14), by: q.y - (id === "hip" ? -16 : 14) };
    }).sort((u, v) => u.by - v.by);
    boxes.forEach((bx, i) => {            // geser ke bawah bila label saling menimpa
      bx.bx = clamp(bx.bx, 4, W - bx.tw - 4);
      for (let j = 0; j < i; j++) { const o = boxes[j]; if (bx.bx < o.bx + o.tw && o.bx < bx.bx + bx.tw && Math.abs(bx.by - o.by) < 22) bx.by = o.by + 22; }
      bx.by = clamp(bx.by, 12, H - 12);
    });
    for (const { q, text, tw, col, bx, by } of boxes) {
      ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(bx + (bx > q.x ? 0 : tw), by); ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = "rgba(6,22,70,.84)"; ctx.strokeStyle = col; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by - 10, tw, 20, 8) : ctx.rect(bx, by - 10, tw, 20); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.fillText(text, bx + 7, by);
    }
  }

  // ---- animasi
  const needsLoop = () => (st.auto && !reduce) || st.tween || paramsMoving() || st.dragging;
  const paramsMoving = () => Object.keys(st.p).some((k) => Math.abs(st.p[k] - st.tp[k]) > 0.05);
  function frame(now) {
    st.raf = 0;
    if (!canvas.isConnected) return;
    const dt = Math.min(0.05, (now - (st.last || now)) / 1000); st.last = now;
    if (st.tween) {
      const k = clamp((now - st.tween.t0) / st.tween.dur, 0, 1), e = 1 - Math.pow(1 - k, 3);
      st.yaw = lerp(st.tween.y0, st.tween.y1, e); st.pitch = lerp(st.tween.p0, st.tween.p1, e);
      if (k >= 1) st.tween = null;
    } else if (st.auto && !reduce && !st.dragging && now > st.resumeAt) st.yaw += 16 * dt;
    if (paramsMoving()) {
      const a = 1 - Math.exp(-dt * 9);
      for (const k of Object.keys(st.p)) st.p[k] = Math.abs(st.p[k] - st.tp[k]) <= 0.05 ? st.tp[k] : lerp(st.p[k], st.tp[k], a);
      syncInputs();
    }
    draw(now);
    if (st.visible && !document.hidden && needsLoop()) st.raf = requestAnimationFrame(frame);
  }
  function invalidate() { if (!st.raf && canvas.isConnected) { st.last = 0; st.raf = requestAnimationFrame(frame); } }

  function goView(name) {
    const v = VIEW_PRESETS[name]; if (!v) return;
    st.tween = { t0: performance.now(), dur: 650, y0: st.yaw, y1: shortest(st.yaw, v.yaw), p0: st.pitch, p1: v.pitch };
    st.auto = false; syncButtons(); invalidate();
  }
  function setPreset(key) {
    const pr = PRESETS[key]; for (const k of Object.keys(POSE_LIMITS)) st.tp[k] = pr[k];
    Object.entries(presetBtns).forEach(([n, b]) => b.setAttribute("aria-pressed", String(n === key)));
    announce(); invalidate();
  }
  function announce() {
    const bad = Object.keys(POSE_LIMITS).filter((k) => statusOf(k, st.tp[k]) !== "sesuai").map((k) => POSE_LABELS[k]);
    summary.textContent = bad.length ? `Perlu diperhatikan: ${bad.join(", ")}.` : "Semua sudut berada dalam rentang awal.";
  }

  // ---- kontrol
  const toggleAuto = () => { st.auto = !st.auto; st.tween = null; syncButtons(); invalidate(); };
  function syncButtons() {
    const cur = Object.entries(VIEW_PRESETS).find(([, v]) => !st.auto && !st.tween && Math.abs(shortest(st.yaw, v.yaw) - st.yaw) < 1 && Math.abs(st.pitch - v.pitch) < 1);
    for (const [n, b] of Object.entries(viewBtns)) b.setAttribute("aria-pressed", String(n === "auto" ? st.auto : cur?.[0] === n));
  }
  const viewBar = h("div", { class: "h3d-views", role: "group", "aria-label": "Sudut pandang" },
    ...Object.entries(VIEW_PRESETS).map(([n, v]) => (viewBtns[n] = h("button", { class: "h3d-chip", type: "button", "aria-pressed": "false", onclick: () => goView(n) }, v.label))),
    (viewBtns.auto = h("button", { class: "h3d-chip", type: "button", "aria-pressed": String(st.auto), onclick: toggleAuto }, "↻ Putar otomatis")));
  const presetBar = h("div", { class: "h3d-presets", role: "group", "aria-label": "Contoh postur" },
    ...Object.entries(PRESETS).map(([n, v]) => (presetBtns[n] = h("button", { class: "h3d-chip alt", type: "button", "aria-pressed": String(n === "ideal"), onclick: () => setPreset(n) }, v.name))));

  const sliderRows = Object.keys(POSE_LIMITS).map((id) => {
    const [lo, hi] = POSE_LIMITS[id], [ok0, ok1] = THRESHOLDS.metrics[id].ok;
    const out = h("output", { for: `h3d-${id}` }), chip = h("span", { class: "chip" });
    const input = h("input", { type: "range", id: `h3d-${id}`, min: lo, max: hi, step: 1, value: st.p[id],
      "aria-label": `${POSE_LABELS[id]} (derajat), rentang awal ${ok0} sampai ${ok1}`,
      oninput: (e) => { st.p[id] = st.tp[id] = Number(e.target.value); Object.values(presetBtns).forEach((b) => b.setAttribute("aria-pressed", "false")); announce(); invalidate(); syncInputs(); } });
    rows[id] = { input, out, chip };
    return h("div", { class: "h3d-row" }, h("label", { for: `h3d-${id}` }, POSE_LABELS[id]), input, out, chip);
  });
  function syncInputs() {
    for (const id of Object.keys(rows)) {
      const r = rows[id], v = Math.round(st.p[id]), ok = statusOf(id, st.p[id]) === "sesuai";
      if (document.activeElement !== r.input) r.input.value = String(v);
      r.out.textContent = `${v}°`;
      r.chip.className = `chip ${ok ? "st-sesuai" : "st-perlu_diperhatikan"}`; r.chip.textContent = ok ? "✓ Sesuai" : "! Perlu diperhatikan";
    }
  }

  // ---- pointer + papan ketik
  let lx = 0, ly = 0;
  canvas.addEventListener("pointerdown", (e) => { st.dragging = true; st.tween = null; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture?.(e.pointerId); invalidate(); });
  canvas.addEventListener("pointermove", (e) => {
    if (!st.dragging) return;
    st.yaw += (e.clientX - lx) * 0.5; if (e.pointerType === "mouse") st.pitch = clamp(st.pitch + (e.clientY - ly) * 0.4, -5, 90);
    lx = e.clientX; ly = e.clientY; st.resumeAt = performance.now() + 3500; syncButtons(); invalidate();
  });
  const endDrag = () => { st.dragging = false; st.resumeAt = performance.now() + 3500; invalidate(); };
  canvas.addEventListener("pointerup", endDrag); canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
    if (!step) return; e.preventDefault(); st.tween = null; st.yaw += step[0]; st.pitch = clamp(st.pitch + step[1], -5, 90); syncButtons(); invalidate();
  });

  const tune = h("details", { class: "h3d-tune" }, h("summary", {}, "Atur sudut sendiri"), h("div", { class: "h3d-rows" }, ...sliderRows));
  if (typeof matchMedia === "function" && matchMedia("(min-width: 960px)").matches) tune.open = true;
  const el = h("div", { class: "h3d", role: "group", "aria-label": "Jelajahi postur duduk dalam 3D" },
    h("div", { class: "h3d-stage" }, canvas, h("span", { class: "h3d-hint", "aria-hidden": "true" }, "Seret untuk memutar")),
    viewBar, presetBar, tune,
    h("p", { class: "h3d-note" }, "Ilustrasi, bukan hasil analisis. Rentang mengikuti ambang awal aplikasi yang belum ditinjau ahli."), summary);

  let ro = null, io = null;
  const onVis = () => { if (!document.hidden) invalidate(); };
  queueMicrotask(() => {
    resize(); syncInputs(); syncButtons(); announce();
    if (typeof ResizeObserver === "function") { ro = new ResizeObserver(resize); ro.observe(canvas); } else window.addEventListener("resize", resize);
    if (typeof IntersectionObserver === "function") { io = new IntersectionObserver((es) => { st.visible = es[0].isIntersecting; if (st.visible) invalidate(); }); io.observe(canvas); }
    document.addEventListener("visibilitychange", onVis);
    invalidate();
  });
  return { el, destroy() { cancelAnimationFrame(st.raf); st.raf = 0; ro?.disconnect(); io?.disconnect(); window.removeEventListener("resize", resize); document.removeEventListener("visibilitychange", onVis); } };
}
