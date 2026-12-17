// Tampilan Analisis: kamera real-time + unggah foto, kerangka dinamis, indikator kualitas, perekaman 3 detik.
import { h, icon, toast } from "./dom.js";
import { t } from "../i18n/index.js";
import { getSettings, uid } from "../store.js";
import { MediaPipePoseProvider } from "../pose/mediapipe-provider.js";
import { DemoPoseProvider } from "../pose/demo-provider.js";
import { LandmarkSmoother } from "../pose/one-euro.js";
import { normalizeSuperiorSides } from "../pose/sides.js";
import { classifyView, analyzeFrame, buildSession } from "../analysis/session.js";
import { CAL, attitudeFromEuler, assessAttitude, medianAttitude, rollFromLine, rotateFrame, calibrationSummary } from "../analysis/calibration.js";
import { measure, evaluate, aggregate } from "../analysis/ergonomics.js";
import { assessQuality } from "../analysis/quality.js";
import { buildResult } from "../analysis/result.js";
import { drawPose } from "./skeleton.js";
import { THRESHOLDS, VIEWS } from "../analysis/thresholds.js";
import { buildCoverage, missingLabels } from "../analysis/coverage.js";
import { coverageView } from "./coverage-view.js";

const CAPTURE_MS = 3000;
const MIN_FRAMES = 8;
const providers = { mp: null, demo: null };
const manual = { distance_cm: "", monitor_height: "", back_contact: "", foot_support: "" };
let currentView = "lateral";   // pilihan tampak bertahan selama aplikasi terbuka

async function getProvider(kind, onStatus) {
  if (kind === "demo") { providers.demo ??= new DemoPoseProvider(); return providers.demo; }
  if (!providers.mp) {
    onStatus?.("Memuat model pose… (pertama kali dapat memakan beberapa detik)");
    const p = new MediaPipePoseProvider({ complexity: getSettings().complexity });
    await p.init();
    providers.mp = p;
  }
  providers.mp.setComplexity(getSettings().complexity);
  return providers.mp;
}

function guideSuperior() {
  const svg = `<svg viewBox="0 0 320 170" role="img" aria-label="Ilustrasi posisi: kamera di atas pengguna, menghadap tegak lurus ke bawah, sejajar dengan meja dan monitor; kepala dan kedua bahu terlihat dari atas.">
  <rect x="0" y="0" width="320" height="170" rx="12" fill="#0b1f33"/>
  <rect x="70" y="14" width="150" height="14" rx="3" fill="#1e3a5f" stroke="#3b82f6"/><text x="145" y="25" fill="#bfdbfe" font-size="10" text-anchor="middle" font-family="system-ui">monitor / meja</text>
  <rect x="55" y="34" width="180" height="34" rx="4" fill="none" stroke="#64748b" stroke-dasharray="4 3"/>
  <ellipse cx="145" cy="112" rx="58" ry="22" fill="none" stroke="#22c55e" stroke-width="5"/>
  <circle cx="145" cy="104" r="17" fill="rgba(34,197,94,.18)" stroke="#22c55e" stroke-width="3"/>
  <g stroke="#22c55e" stroke-width="5" stroke-linecap="round" fill="none"><path d="M92 112L76 84"/><path d="M198 112L214 84"/><path d="M76 84L100 66"/><path d="M214 84L190 66"/></g>
  <g fill="#fff" stroke="#0b1f33" stroke-width="2"><circle cx="92" cy="112" r="5"/><circle cx="198" cy="112" r="5"/><circle cx="76" cy="84" r="5"/><circle cx="214" cy="84" r="5"/><circle cx="145" cy="92" r="4"/></g>
  <path d="M20 112H270" stroke="#3b82f6" stroke-width="1.5" stroke-dasharray="5 4"/>
  <g transform="translate(262 126)"><rect width="34" height="24" rx="5" fill="#3b82f6"/><circle cx="17" cy="12" r="6" fill="#0b1f33"/><circle cx="17" cy="12" r="3" fill="#93c5fd"/></g>
  <text x="14" y="150" fill="#bfdbfe" font-size="11" font-family="system-ui">kamera di atas, menghadap ke bawah,</text><text x="14" y="164" fill="#bfdbfe" font-size="11" font-family="system-ui">sejajar meja/monitor</text></svg>`;
  return h("div", { class: "guide-illus", html: svg });
}

function guideIllustration(view = "lateral") {
  if (view === "superior") return guideSuperior();
  const svg = `<svg viewBox="0 0 320 170" role="img" aria-label="Ilustrasi posisi: kamera di samping, setinggi pinggul hingga dada, sekitar dua meter dari pengguna yang duduk menghadap monitor.">
  <rect x="0" y="0" width="320" height="170" rx="12" fill="#0b1f33"/>
  <rect x="196" y="82" width="86" height="5" rx="2" fill="#64748b"/><rect x="236" y="87" width="5" height="52" fill="#64748b"/>
  <rect x="262" y="40" width="8" height="42" rx="2" fill="#94a3b8"/><rect x="240" y="30" width="56" height="34" rx="4" fill="#1e3a5f" stroke="#3b82f6"/>
  <path d="M96 140V98h46" stroke="#64748b" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M84 66v40" stroke="#64748b" stroke-width="5" stroke-linecap="round"/>
  <g stroke="#22c55e" stroke-width="5" stroke-linecap="round" fill="none"><path d="M118 40l-2 30 2 28 36 2"/><path d="M116 70l26 22 22-4"/><path d="M154 100l4 38"/></g>
  <g fill="#fff" stroke="#0b1f33" stroke-width="2"><circle cx="118" cy="38" r="6"/><circle cx="116" cy="70" r="5"/><circle cx="142" cy="92" r="5"/><circle cx="164" cy="88" r="5"/><circle cx="118" cy="98" r="5"/><circle cx="154" cy="100" r="5"/><circle cx="158" cy="138" r="5"/></g>
  <g transform="translate(24 68)"><rect width="30" height="22" rx="5" fill="#3b82f6"/><circle cx="15" cy="11" r="6" fill="#0b1f33"/><circle cx="15" cy="11" r="3" fill="#93c5fd"/></g>
  <path d="M58 79H100" stroke="#3b82f6" stroke-width="2" stroke-dasharray="5 4"/>
  <text x="14" y="118" fill="#bfdbfe" font-size="11" font-family="system-ui">kamera ±2 m, setinggi</text><text x="14" y="132" fill="#bfdbfe" font-size="11" font-family="system-ui">pinggul–dada, dari samping</text></svg>`;
  return h("div", { class: "guide-illus", html: svg });
}

export function AnalysisView(app) {
  const root = h("section", { class: "view analysis" });
  let view = currentView;
  let mode = "idle";                // idle | starting | live | image | error
  let providerKind = "mp";
  let provider = null, stream = null, raf = 0, busy = false, running = false;
  let facingMode = "user", showVideo = true, source = "camera";
  const smoother = new LandmarkSmoother({ minCutoff: 1.4, beta: 0.04 });
  let rawPrev = null, jitterBuf = [], brightness = null, lastBrightAt = 0;
  let lastFrame = null, lastMeasure = null, lastQuality = null, lastMetrics = [], lastPanelAt = 0, lastCoverage = null;
  let capture = null;               // { start, buf, quality, frame }
  let staticSource = null, staticFrame = null;
  // sesi foto (unggahan), kalibrasi
  let photos = [], curIdx = -1, autoView = true, markerMode = false, markerPts = [];
  let sensorOn = false, lastAtt = null, lastAttAt = 0, sensorListener = null, lastAttPaint = 0, lastCal = null;
  const MAX_PHOTOS = 12;
  const photoView = (p) => (p.viewMode === "auto" ? p.autoInfo?.view ?? null : p.viewMode);
  const curPhoto = () => photos[curIdx] ?? null;

  // ---- elemen
  const video = h("video", { playsinline: true, muted: true, autoplay: true, "aria-hidden": "true", class: "sr-video" });
  const canvas = h("canvas", { class: "stage-canvas", width: 640, height: 480, role: "img", "aria-label": "Tampilan kerangka tubuh hasil deteksi pose" });
  const ctx = canvas.getContext("2d");
  const msg = h("div", { class: "stage-msg", "aria-live": "polite" });
  const progress = h("div", { class: "progress", hidden: true }, h("div", { class: "bar" }));
  const stage = h("div", { class: "stage" }, video, canvas, msg, progress);
  const qualityBox = h("ul", { class: "quality", "aria-label": "Indikator kualitas pengambilan gambar" });
  const liveBox = h("ul", { class: "live-metrics", "aria-label": "Nilai sementara" });
  const rotNote = h("p", { class: "view-note rot-note", role: "note", hidden: true });
  const covBox = h("div", { class: "cov-box", "aria-live": "polite" });
  const leadEl = h("p", { class: "lead" });
  const viewNote = h("div", { class: "view-note", role: "note" });
  const guideRow = h("div", { class: "guide-row" });
  const guideTitle = h("h2", { class: "h3" }, "Panduan posisi kamera");
  const seg = h("div", { class: "seg", role: "radiogroup", "aria-label": "Pilih tampak foto" },
    ...Object.entries(VIEWS).map(([id, v]) => h("div", {},
      h("input", { type: "radio", name: "view", id: `view-${id}`, value: id, checked: id === view, onchange: () => setView(id) }),
      h("label", { for: `view-${id}` }, h("strong", {}, v.label), h("span", {}, v.hint)))));
  const fileInput = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true, "aria-label": "Pilih satu atau beberapa foto untuk dianalisis", onchange: (e) => { const fs = [...(e.target.files || [])]; onFiles(fs); } });

  const btn = (label, ic, onclick, cls = "btn") => h("button", { type: "button", class: cls, onclick }, icon(ic, 18), h("span", {}, label));
  const bCamera = btn(t("btn.camera"), "camera", () => startCamera(), "btn primary");
  const bUpload = btn(t("btn.upload"), "upload", () => guardedUpload());
  const bCapture = btn(t("btn.capture"), "check", () => startCapture(), "btn primary");
  const bStop = btn(t("btn.stop"), "stop", () => reset(), "btn");
  const bRetry = btn(t("btn.retry"), "refresh", () => reset(), "btn");
  const bAdd = btn("Tambah foto", "upload", () => guardedUpload());
  const bAnalyzeAll = btn("Analisis semua foto", "check", () => analyzeAll(), "btn primary");
  const bMark = btn("Tandai garis horizontal", "check", () => toggleMarker(), "btn");
  const bFlip = btn("Ganti kamera", "refresh", () => { facingMode = facingMode === "user" ? "environment" : "user"; if (mode === "live") { stopStream(); startCamera(); } }, "btn ghost");
  const bToggle = btn("Hanya kerangka", "shield", () => { showVideo = !showVideo; bToggle.querySelector("span").textContent = showVideo ? "Hanya kerangka" : "Tampilkan kamera"; if (mode === "image") redrawStatic(); }, "btn ghost");
  const bDemo = btn(t("btn.demo"), "help", () => startDemo(), "btn ghost");
  const controls = h("div", { class: "controls" });

  const autoToggle = h("label", { class: "toggle auto-toggle" },
    h("input", { type: "checkbox", checked: autoView, onchange: (e) => { autoView = e.target.checked; } }),
    h("span", {}, "Kenali tampak (samping/atas) foto unggahan secara otomatis. Disarankan saat mengunggah banyak foto; heuristik ini dapat dikoreksi per foto."));
  const autoNote = h("p", { class: "view-note auto-note", role: "note", hidden: true });
  const photoBox = h("div", { class: "card photo-panel", hidden: true });
  // kalibrasi sudut kamera
  const attBox = h("div", { class: "att-box", "aria-live": "polite" });
  const calNote = h("p", { class: "muted small cal-note" });
  const bSensor = btn("Aktifkan sensor kemiringan", "refresh", () => toggleSensor(), "btn");
  const rollInput = h("input", { type: "number", min: -CAL.markerMax, max: CAL.markerMax, step: "0.5", inputmode: "decimal", placeholder: "0", "aria-label": "Koreksi putaran foto dalam derajat",
    oninput: (e) => { const p = curPhoto(); if (!p) return; const v = parseFloat(e.target.value); p.manualRoll = Number.isFinite(v) ? Math.max(-CAL.markerMax, Math.min(CAL.markerMax, v)) : null; calChanged(); } });
  const bClearCal = btn("Hapus kalibrasi foto ini", "trash", () => { const p = curPhoto(); if (!p) return; p.line = null; p.manualRoll = null; markerPts = []; markerMode = false; rollInput.value = ""; calChanged(); }, "btn ghost");
  const calCard = h("div", { class: "card cal-card" }, h("h2", { class: "h3" }, "Kalibrasi sudut kamera"),
    h("p", { class: "muted small" }, "Sudut 2D hanya benar bila kamera lurus. Gunakan sensor ponsel (kamera langsung) atau tandai garis yang seharusnya mendatar pada foto (tepi meja, garis lantai, dasar monitor)."),
    h("h3", { class: "h4" }, "Sensor kemiringan ponsel"), attBox, bSensor,
    h("h3", { class: "h4" }, "Penanda sejajar lantai (foto)"),
    h("div", { class: "controls" }, bMark, bClearCal),
    h("label", { class: "field" }, h("span", {}, "atau masukkan kemiringan foto (° searah jarum jam, −25 s.d. 25)"), rollInput), calNote);

  const manualSel = (key, label, options) => h("label", { class: "field" }, h("span", {}, label),
    h("select", { onchange: (e) => { manual[key] = e.target.value; photos.forEach((x) => { x.an = null; }); renderPhotoPanel(); refreshPanel(true); } },
      options.map(([v, l]) => h("option", { value: v, selected: manual[key] === v }, l))));
  const manualBox = h("details", { class: "manual card" },
    h("summary", {}, "Data tambahan (opsional) — hal yang tidak dapat diukur dari gambar"),
    h("p", { class: "muted" }, "Isi bila Anda tahu. Nilai ini ditandai “dilaporkan pengguna”, bukan hasil pengukuran aplikasi."),
    h("div", { class: "grid2" },
      h("label", { class: "field" }, h("span", {}, "Jarak mata ke layar (cm)"),
        h("input", { type: "number", min: "10", max: "300", inputmode: "numeric", value: manual.distance_cm, placeholder: "mis. 60",
          oninput: (e) => { manual.distance_cm = e.target.value; photos.forEach((x) => { x.an = null; }); refreshPanel(true); } })),
      manualSel("monitor_height", "Tepi atas layar terhadap mata", [["", "Tidak tahu"], ["sejajar", "Sejajar / sedikit di bawah mata"], ["terlalu_rendah", "Terlalu rendah"], ["terlalu_tinggi", "Terlalu tinggi"]]),
      manualSel("back_contact", "Punggung bersandar pada kursi", [["", "Tidak yakin"], ["ya", "Ya"], ["tidak", "Tidak"]]),
      manualSel("foot_support", "Telapak kaki", [["", "Tidak yakin"], ["lantai", "Menapak lantai"], ["footrest", "Di penyangga kaki"], ["menggantung", "Menggantung"]])));

  root.append(
    h("header", { class: "view-head" }, h("h1", {}, "Analisis postur"), leadEl),
    seg, autoToggle, viewNote,
    h("div", { class: "analysis-grid" },
      h("div", { class: "col-main" }, stage, controls, autoNote, rotNote, photoBox, fileInput),
      h("aside", { class: "col-side" },
        h("div", { class: "card" }, h("h2", { class: "h3" }, "Kualitas pengambilan"), qualityBox),
        h("div", { class: "card" }, h("h2", { class: "h3" }, "Nilai sementara"), liveBox, h("p", { class: "muted small" }, "Nilai sementara berubah mengikuti gerakan. Hasil resmi diambil dari median selama 3 detik.")),
        calCard
      )),
    h("div", { class: "card" }, h("h2", { class: "h3" }, "Bagian tubuh yang terlihat dan alasannya"),
      h("p", { class: "muted small" }, "Keterangan bagian mana yang tidak dapat dianalisis, apakah karena tidak terlihat, tertutup, di luar bingkai, atau memang tidak dinilai pada tampak ini."), covBox),
    h("div", { class: "card guide" }, guideTitle, guideRow),
    manualBox,
    h("p", { class: "muted small" }, t("privacy.short"))
  );

  const GUIDE_TIPS = {
    lateral: ["Tubuh terlihat dari samping, kepala sampai kaki masuk bingkai.", "Duduk seperti biasa, tidak dibuat-buat.", "Kamera stabil (penyangga/tripod atau disandarkan).", "Cahaya cukup, tidak membelakangi jendela.", "Siku, lutut, dan pergelangan tidak tertutup pakaian longgar."],
    superior: ["Kamera di atas pengguna, menghadap tegak lurus ke bawah, dan sejajar arah meja/monitor.", "Kepala dan kedua bahu terlihat; lengan dan tangan sebaiknya masuk bingkai.", "Pinggul, lutut, dan kaki umumnya tertutup meja: bagian itu memang tidak dinilai pada tampak atas.", "Kamera stabil dan cahaya cukup; hindari bayangan kepala menutupi bahu.", "Model pose tidak dilatih khusus untuk tampak atas, sehingga deteksi dapat gagal atau kurang akurat."]
  };
  function renderViewCopy() {
    leadEl.textContent = view === "superior" ? "Foto dari atas pengguna. Aplikasi menilai putaran bahu dan kepala serta lengan yang mengembang; sudut siku, pinggul, dan lutut hanya dapat dinilai dari tampak samping."
      : "Duduk menyamping dari kamera, seperti saat bekerja. Kerangka akan mengikuti gerakan Anda.";
    viewNote.replaceChildren(icon("info", 18), h("span", {}, view === "superior"
      ? "Tampak atas lebih terbatas: aplikasi tidak dapat memastikan kamera benar-benar tegak lurus ke bawah, dan rentang awalnya belum diverifikasi pada sumber ilmiah. Anggap hasilnya sebagai gambaran kasar."
      : "Tampak samping menilai sudut siku, pinggul, lutut, badan, dan kepala pada satu sisi tubuh. Putaran bahu/kepala tidak dapat dinilai dari samping."));
    guideRow.replaceChildren(guideIllustration(view), h("ul", { class: "checks" }, GUIDE_TIPS[view].map((x) => h("li", {}, icon("check", 16), h("span", {}, x)))));
    seg.querySelectorAll("input").forEach((i) => { i.checked = i.value === view; });
  }
  function setView(v) {
    if (v === view) return;
    if (capture) { capture = null; progress.hidden = true; }
    view = v; currentView = v; smoother.reset(); jitterBuf = []; rawPrev = null;
    lastMeasure = null; lastQuality = null; lastMetrics = []; lastCoverage = null;
    const cp = curPhoto();
    if (mode === "image" && cp) { cp.viewMode = v; cp.an = null; photos.forEach((p) => { p.an = null; }); }
    renderViewCopy(); setControls(); renderPhotoPanel();
    if (mode === "image") redrawStatic();
    else if (mode === "idle" || mode === "error") paintIdle();
    refreshPanel(true);
  }

  // ---- UI state
  function setControls() {
    const c = [];
    if (mode === "idle" || mode === "error") c.push(bCamera, bUpload, bDemo);
    if (mode === "starting") c.push(btn("Menyiapkan…", "refresh", () => {}, "btn"));
    if (mode === "live") c.push(bCapture, bStop, bFlip, bToggle);
    if (mode === "image") c.push(photos.length > 1 ? bAnalyzeAll : bCapture, bAdd, bMark, bRetry, bToggle);
    controls.replaceChildren(...c);
    bCapture.disabled = !!capture;
    if (capture) bCapture.querySelector("span").textContent = "Merekam…";
    else bCapture.querySelector("span").textContent = mode === "image" ? "Analisis foto ini" : t("btn.capture");
  }
  function showMsg(text, kind = "info", actions = []) {
    msg.replaceChildren(h("div", { class: `msg ${kind}` }, h("p", {}, text), actions.length ? h("div", { class: "row" }, ...actions) : null));
    msg.hidden = !text;
  }
  const hideMsg = () => { msg.hidden = true; msg.replaceChildren(); };

  function paintIdle() {
    canvas.width = 640; canvas.height = 480;
    drawPose(ctx, 640, 480, null, { background: "dark" });
    showMsg(`Kamera belum aktif. Pilih “Mulai kamera”, atau unggah foto ${VIEWS[view].short === "atas" ? "tampak atas" : "tampak samping"}.`, "info");
  }

  function renderQuality() {
    const items = lastQuality?.items ?? ["light", "stability", "distance", "body", "view"].map((id) => ({ id, state: "na", text: "Menunggu kamera atau foto." }));
    qualityBox.replaceChildren(...items.map((q) => h("li", { class: `q q-${q.state}` },
      h("span", { class: "q-ic", "aria-hidden": "true" }, q.state === "baik" ? "✓" : q.state === "na" ? "–" : "!"),
      h("div", {}, h("strong", {}, `${t(`q.${q.id}`)}: `), h("span", { class: "q-state" }, t(`q.${q.state}`)), h("div", { class: "q-text" }, q.text)))));
  }

  function refreshPanel(force = false) {
    const now = performance.now();
    if (!force && now - lastPanelAt < 220) return;
    lastPanelAt = now;
    if (lastMeasure) lastMetrics = evaluate(lastMeasure, { manual });
    renderQuality();
    covBox.replaceChildren(coverageView(lastCoverage));
    const live = THRESHOLDS.liveIds[view];
    const shown = lastMetrics.filter((m) => live.includes(m.id));
    liveBox.replaceChildren(...(shown.length ? shown : []).map((m) => h("li", { class: `lm st-${m.status}` },
      h("span", { class: "lm-label" }, m.label),
      h("span", { class: "lm-val" }, m.value != null ? `${m.value}${m.unit}` : "—"),
      h("span", { class: `chip st-${m.status}` }, statusMark(m.status), t(`status.${m.status}`)))));
    if (!shown.length) liveBox.replaceChildren(h("li", { class: "muted" }, "Belum ada nilai: tubuh belum terdeteksi."));
  }
  const statusMark = (s) => h("span", { "aria-hidden": "true" }, s === "sesuai" ? "✓ " : s === "perlu_diperhatikan" ? "! " : "? ");

  // ---- pemrosesan frame
  function sampleBrightness(src, w, h_) {
    const now = performance.now();
    if (now - lastBrightAt < 500 && brightness != null) return;
    lastBrightAt = now;
    try {
      const c = sampleBrightness.c ??= document.createElement("canvas"); c.width = 32; c.height = 24;
      const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(src, 0, 0, 32, 24);
      const d = x.getImageData(0, 0, 32, 24).data; let s = 0;
      for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      brightness = s / (d.length / 4);
    } catch { brightness = null; }
  }

  function handleDetection(f, drawSource, isStatic) {
    if (f && view === "superior") f = normalizeSuperiorSides(f);
    const W = f?.width ?? drawSource.videoWidth ?? drawSource.width, H = f?.height ?? drawSource.videoHeight ?? drawSource.height;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; stage.style.aspectRatio = `${W} / ${H}`; }
    if (provider.isSimulated) brightness = 120; else sampleBrightness(drawSource, W, H);
    const bg = showVideo && !provider.isSimulated ? "video" : "dark";
    if (!f) {
      lastFrame = null; lastMeasure = null; smoother.reset(); rawPrev = null;
      lastQuality = assessQuality(null, null, { brightness, jitter: null, isStatic, view });
      lastCoverage = null;
      drawPose(ctx, W, H, null, { background: bg, video: drawSource, simulated: provider.isSimulated, view, viewLabel: VIEWS[view].label });
      showMsg(view === "superior" ? "Tubuh belum terdeteksi. Pastikan kepala dan kedua bahu terlihat dari atas." : "Tubuh belum terdeteksi. Masuk ke bingkai dan duduk dari samping.", "warn");
      refreshPanel();
      return;
    }
    hideMsg();
    // kestabilan: gerak rata-rata titik inti antar frame (data mentah)
    if (!isStatic) {
      const idx = [11, 12, 23, 24, 25, 26];
      if (rawPrev) {
        let s = 0, n = 0;
        for (const i of idx) { if ((f.landmarks[i].visibility ?? 0) > 0.5) { s += Math.hypot(f.landmarks[i].x - rawPrev[i].x, f.landmarks[i].y - rawPrev[i].y); n++; } }
        if (n) { jitterBuf.push(s / n); if (jitterBuf.length > 20) jitterBuf.shift(); }
      }
      rawPrev = f.landmarks;
    }
    const jitter = jitterBuf.length >= 5 ? jitterBuf.reduce((a, b) => a + b, 0) / jitterBuf.length : null;
    const smoothed = isStatic ? f : { ...f, landmarks: smoother.apply(f.landmarks, performance.now() / 1000) };
    lastFrame = smoothed;
    const cp = isStatic ? curPhoto() : null;
    const att = !isStatic && sensorOn && lastAtt && performance.now() - lastAttAt < 1500 ? lastAtt : null;
    lastCal = calibrationSummary({ line: cp?.line ?? null, manualRoll: cp?.manualRoll ?? null, attitude: att, view });
    const roll = lastCal.method === "penanda" ? lastCal.rollDeg : 0;
    lastMeasure = measure(roll ? rotateFrame(smoothed, roll) : smoothed, view, { calib: lastCal });
    lastQuality = assessQuality(smoothed, lastMeasure.meta, { brightness, jitter, isStatic, view });
    lastQuality.items.push(lastCal.method === "tidak"
      ? { id: "calib", state: "na", text: isStatic ? "Belum dikalibrasi. Tandai garis yang seharusnya mendatar pada foto (panel Kalibrasi sudut kamera) bila foto terlihat miring." : "Sensor kemiringan belum aktif. Aktifkan di panel Kalibrasi sudut kamera (ponsel)." }
      : { id: "calib", state: lastCal.state === "na" ? "na" : lastCal.state, text: lastCal.note });
    lastCoverage = buildCoverage(smoothed, lastMeasure.meta);
    const metrics = evaluate(lastMeasure, { manual });
    drawPose(ctx, W, H, smoothed, { background: bg, video: drawSource, metrics, side: lastMeasure.meta.side ?? "left", simulated: provider.isSimulated, view, viewLabel: VIEWS[view].label, missing: missingLabels(lastCoverage) });
    if (isStatic) drawMarker(W, H);
    refreshPanel();

    if (capture) {
      const ok = lastQuality.canCapture || provider.isSimulated;
      if (ok) { capture.buf.push(lastMeasure); capture.frame = smoothed; capture.quality = lastQuality; capture.att.push(att); }
      const pct = Math.min(1, (performance.now() - capture.start) / CAPTURE_MS);
      progress.firstChild.style.width = `${Math.round(pct * 100)}%`;
      if (pct >= 1) finishCapture();
    }
  }

  async function tick() {
    if (!running) return;
    if (!busy && (provider.isSimulated || video.readyState >= 2)) {
      busy = true;
      try {
        const f = await provider.detect(provider.isSimulated ? canvas : video, { view });
        if (running) handleDetection(f, provider.isSimulated ? canvas : video, false);
      } catch (e) { running = false; fail(`Deteksi pose gagal: ${e.message}`); }
      busy = false;
    }
    if (running) raf = requestAnimationFrame(tick);
  }

  // ---- siklus hidup
  function stopStream() { running = false; cancelAnimationFrame(raf); stream?.getTracks().forEach((tr) => tr.stop()); stream = null; video.srcObject = null; }
  function reset() {
    stopStream(); capture = null; progress.hidden = true; mode = "idle"; lastFrame = null; lastMeasure = null; lastQuality = null; lastMetrics = [];
    jitterBuf = []; rawPrev = null; brightness = null; smoother.reset(); staticSource = null; staticFrame = null; lastCoverage = null;
    photos = []; curIdx = -1; markerMode = false; markerPts = []; autoNote.hidden = true; rotNote.hidden = true; lastCal = null;
    setControls(); paintIdle(); renderPhotoPanel(); updateCalUI(); refreshPanel(true);
  }
  function fail(text) { stopStream(); capture = null; progress.hidden = true; mode = "error"; setControls(); showMsg(text, "error", [bUploadAlt(), bDemoAlt()]); }
  const bUploadAlt = () => btn("Unggah foto", "upload", () => guardedUpload());
  const bDemoAlt = () => btn("Coba mode simulasi", "help", () => startDemo(), "btn ghost");

  async function startCamera() {
    if (!(await app.ensureConsent())) return;
    providerKind = "mp"; source = "camera"; mode = "starting"; setControls();
    if (!window.isSecureContext) return fail("Kamera hanya dapat dipakai pada koneksi aman (https) atau localhost. Buka aplikasi lewat https, atau unggah foto.");
    if (!navigator.mediaDevices?.getUserMedia) return fail("Peramban ini tidak mendukung akses kamera. Anda tetap dapat mengunggah foto.");
    showMsg("Meminta izin kamera… Setujui pada jendela peramban.", "info");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    } catch (e) {
      if (e.name === "NotAllowedError" || e.name === "SecurityError") return fail("Izin kamera ditolak. Aktifkan izin kamera di pengaturan peramban untuk situs ini lalu coba lagi, atau unggah foto sebagai gantinya.");
      if (e.name === "NotFoundError" || e.name === "OverconstrainedError") return fail("Kamera tidak ditemukan pada perangkat ini. Anda dapat mengunggah foto.");
      if (e.name === "NotReadableError") return fail("Kamera sedang dipakai aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.");
      return fail(`Kamera tidak dapat dibuka: ${e.message}`);
    }
    try {
      provider = await getProvider("mp", (s) => showMsg(s, "info"));
    } catch (e) { return fail(`Model pose tidak dapat dimuat: ${e.message} Anda dapat mencoba mode simulasi untuk melihat tampilan aplikasi.`); }
    video.srcObject = stream;
    try { await video.play(); } catch { /* autoplay dapat ditolak; frame tetap berjalan setelah interaksi */ }
    provider.reset?.(); smoother.reset(); jitterBuf = []; rawPrev = null;
    mode = "live"; running = true; hideMsg(); setControls(); raf = requestAnimationFrame(tick);
  }

  async function startDemo() {
    providerKind = "demo"; source = "demo"; mode = "starting"; setControls();
    provider = await getProvider("demo");
    canvas.width = 640; canvas.height = 480; smoother.reset(); jitterBuf = []; rawPrev = null; brightness = 120;
    mode = "live"; running = true; hideMsg(); setControls();
    toast("Mode simulasi aktif: data bukan milik pengguna.", "warn");
    raf = requestAnimationFrame(tick);
  }

  async function guardedUpload() { if (await app.ensureConsent()) fileInput.click(); }

  function meanBrightness(src) {
    try {
      const c = document.createElement("canvas"); c.width = 32; c.height = 24;
      const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(src, 0, 0, 32, 24);
      const d = x.getImageData(0, 0, 32, 24).data; let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      return sum / (d.length / 4);
    } catch { return null; }
  }

  async function loadPhoto(file) {
    const failed = (reason) => ({ id: uid(), name: file.name, canvas: null, frame: null, viewMode: autoView ? "auto" : view, autoInfo: { view: null, confidence: "rendah", why: reason }, line: null, manualRoll: null, brightness: null, failReason: reason });
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { return failed("Foto tidak dapat dibaca."); }
    const max = 1280, sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
    const viewMode = autoView ? "auto" : view;
    let f = null;
    try { f = await provider.detect(c, { isStatic: true, view: viewMode }); } catch (e) { return { ...failed(`Deteksi pose gagal: ${e.message}`), canvas: c }; }
    return { id: uid(), name: file.name, canvas: c, frame: f, viewMode, autoInfo: f ? classifyView(f) : { view: null, confidence: "rendah", why: "Tubuh tidak terdeteksi pada foto ini." },
      line: null, manualRoll: null, brightness: meanBrightness(c), failReason: f ? null : "Tubuh tidak terdeteksi pada foto ini." };
  }

  async function onFiles(files) {
    fileInput.value = "";
    if (!files.length) return;
    let ok = files.filter((f) => f.type.startsWith("image/") && f.size <= 15 * 1024 * 1024);
    if (ok.length < files.length) toast(`${files.length - ok.length} berkas dilewati (bukan gambar atau lebih dari 15 MB).`, "warn");
    const room = MAX_PHOTOS - photos.length;
    if (ok.length > room) { toast(`Maksimal ${MAX_PHOTOS} foto per sesi. ${ok.length - room} foto tidak diproses.`, "warn"); ok = ok.slice(0, Math.max(0, room)); }
    if (!ok.length) return;
    stopStream(); mode = "starting"; setControls(); showMsg("Memuat model pose…", "info");
    try { provider = await getProvider("mp", (m) => showMsg(m, "info")); }
    catch (e) { mode = photos.length ? "image" : "error"; setControls(); return showMsg(`Model pose tidak dapat dimuat: ${e.message}`, "error"); }
    providerKind = "mp"; source = "upload";
    const first = photos.length;
    for (let i = 0; i < ok.length; i++) {
      showMsg(`Memproses foto ${i + 1} dari ${ok.length}: ${ok[i].name}…`, "info");
      photos.push(await loadPhoto(ok[i]));
    }
    mode = "image"; setControls();
    selectPhoto(first);
  }

  function autoText(p) {
    if (p.viewMode !== "auto") return "";
    const v = p.autoInfo?.view;
    return v ? `Tampak dikenali otomatis: ${VIEWS[v].label} (keyakinan ${p.autoInfo.confidence}). ${p.autoInfo.why} Ini heuristik yang belum divalidasi; ubah pilihan tampak bila salah.`
      : `Tampak belum dapat dikenali: ${p.autoInfo?.why ?? ""} Pilih tampak secara manual pada daftar foto.`;
  }

  function selectPhoto(i) {
    const p = photos[i]; if (!p) return;
    curIdx = i; markerMode = false; markerPts = [];
    staticSource = p.canvas; staticFrame = p.frame; brightness = p.brightness; smoother.reset();
    rollInput.value = p.manualRoll != null ? String(p.manualRoll) : "";
    const v = photoView(p);
    if (v && v !== view) { view = v; currentView = v; renderViewCopy(); }
    rotNote.hidden = true;
    const txt = autoText(p); autoNote.textContent = txt; autoNote.hidden = !txt;
    if (!p.canvas) {                       // foto gagal dibaca
      canvas.width = 640; canvas.height = 480; drawPose(ctx, 640, 480, null, { background: "dark" });
      lastFrame = null; lastMeasure = null; lastQuality = null; lastCoverage = null; lastMetrics = [];
      showMsg(p.failReason || "Foto tidak dapat dianalisis.", "warn", [btn("Pilih foto lain", "upload", () => guardedUpload())]);
    } else if (!p.frame || !v) {           // tidak terdeteksi / tampak belum dikenali: gambar saja, jangan analisis
      canvas.width = p.canvas.width; canvas.height = p.canvas.height; stage.style.aspectRatio = `${p.canvas.width} / ${p.canvas.height}`;
      lastFrame = null; lastMeasure = null; lastQuality = null; lastCoverage = null; lastMetrics = [];
      drawPose(ctx, p.canvas.width, p.canvas.height, null, { background: showVideo ? "video" : "dark", video: p.canvas, view });
      showMsg(!p.frame ? "Tubuh tidak terdeteksi pada foto ini. Coba foto lain dengan kepala dan bahu jelas."
        : "Tampak foto ini belum dapat dikenali otomatis (mis. tampak depan/serong). Pilih “Samping” atau “Atas” pada daftar foto bila Anda yakin.", "warn");
    } else {
      canvas.width = p.canvas.width; canvas.height = p.canvas.height;
      handleDetection(p.frame, p.canvas, true);
      if (p.frame.rotatedBy) { rotNote.textContent = `Catatan: tubuh baru terdeteksi setelah foto diputar ${p.frame.rotatedBy}° secara internal (hanya untuk deteksi; foto Anda tidak diubah). Titik pada foto terpotong atau kepala tampak dari belakang dapat kurang tepat, jadi periksa kerangkanya.`; rotNote.hidden = false; }
    }
    renderPhotoPanel(); updateCalUI(); refreshPanel(true);
  }

  // ---- analisis per foto (dipakai panel daftar dan "Analisis semua")
  function analyzeP(p) {
    if (p.an) return p.an;
    const v = photoView(p);
    if (!p.frame || !v) return null;
    p.an = analyzeFrame({ frame: p.frame, view: v, manual, brightness: p.brightness ?? 120, line: p.line, manualRoll: p.manualRoll, provider, complexity: getSettings().complexity, source: "upload", id: uid(), name: p.name });
    return p.an;
  }
  function photoStatus(p) {
    if (!p.canvas || !p.frame) return { text: p.failReason || "Tubuh tidak terdeteksi", cls: "st-belum_dapat_dinilai" };
    const v = photoView(p);
    if (!v) return { text: "Tampak belum dikenali", cls: "st-belum_dapat_dinilai" };
    const a = analyzeP(p);
    if (!a.canAnalyze) return { text: `Belum memadai: ${a.blockers[0] ?? "kualitas"}`, cls: "st-perlu_diperhatikan" };
    const o = a.result.overall;
    return { text: `✓ ${o.sesuai} · ! ${o.perlu_diperhatikan} · ? ${o.belum_dapat_dinilai}`, cls: "st-sesuai" };
  }

  function renderPhotoPanel() {
    photoBox.hidden = photos.length === 0;
    if (!photos.length) return photoBox.replaceChildren();
    const rows = photos.map((p, i) => {
      const st = photoStatus(p);
      const sel = h("select", { "aria-label": `Tampak untuk ${p.name}`, disabled: !p.canvas,
        onchange: (e) => { p.viewMode = e.target.value; p.an = null; selectPhoto(i); setControls(); } },
        h("option", { value: "auto", selected: p.viewMode === "auto" }, `Otomatis${p.viewMode === "auto" ? `: ${p.autoInfo?.view ? VIEWS[p.autoInfo.view].short : "belum dikenali"}` : ""}`),
        h("option", { value: "lateral", selected: p.viewMode === "lateral" }, "Samping"),
        h("option", { value: "superior", selected: p.viewMode === "superior" }, "Atas"));
      return h("li", { class: `pitem${i === curIdx ? " cur" : ""}` },
        h("div", { class: "pname" }, h("strong", { title: p.name }, p.name), h("span", { class: `chip ${st.cls}` }, st.text),
          p.line || p.manualRoll ? h("span", { class: "chip basis" }, "dikalibrasi") : null),
        sel,
        h("div", { class: "prow-btns" },
          h("button", { class: "btn ghost", type: "button", disabled: i === curIdx, onclick: () => selectPhoto(i) }, i === curIdx ? "Ditampilkan" : "Tampilkan"),
          h("button", { class: "btn ghost icon-only", type: "button", "aria-label": `Hapus ${p.name}`, onclick: () => removePhoto(i) }, icon("trash", 18))));
    });
    photoBox.replaceChildren(
      h("h2", { class: "h3" }, `Foto dalam sesi (${photos.length})`),
      h("p", { class: "muted small" }, "Hasil dipisahkan otomatis per tampak. Ubah “Tampak” bila pengenalan otomatis keliru. Untuk membandingkan sisi kiri dan kanan, unggah foto samping dari kedua sisi."),
      h("ul", { class: "plist" }, rows));
  }
  function removePhoto(i) {
    photos.splice(i, 1);
    if (!photos.length) return reset();
    selectPhoto(Math.min(i, photos.length - 1)); setControls();
  }
  function analyzeAll() {
    const items = photos.map((p) => {
      const v = photoView(p);
      if (!p.canvas || !p.frame) return { name: p.name, result: null, reason: p.failReason || "Tubuh tidak terdeteksi pada foto ini." };
      if (!v) return { name: p.name, result: null, reason: "Tampak foto tidak dapat dikenali otomatis (mis. tampak depan/serong). Pilih tampak secara manual." };
      const a = analyzeP(p);
      if (!a.canAnalyze) return { name: p.name, result: null, reason: `Kualitas belum memadai: ${a.blockers.join(" ")}` };
      return { name: p.name, result: a.result };
    });
    if (!items.some((x) => x.result)) {
      showMsg(`Belum ada foto yang dapat dianalisis. ${items.map((x) => `${x.name}: ${x.reason}`).join(" ")}`, "warn");
      return toast("Tidak ada foto yang dapat dianalisis.", "warn");
    }
    app.setPendingSession(buildSession(items, { id: uid() }));
    stopStream();
    app.navigate("#/sesi/baru");
  }

  // ---- kalibrasi
  function calChanged() {
    const p = curPhoto(); if (p) p.an = null;
    if (mode === "image") redrawStatic();
    renderPhotoPanel(); updateCalUI();
  }
  function updateCalUI() {
    const p = curPhoto();
    const imageMode = mode === "image" && !!p?.canvas;
    bMark.disabled = !imageMode; bClearCal.disabled = !imageMode || !(p?.line || p?.manualRoll); rollInput.disabled = !imageMode;
    bSensor.querySelector("span").textContent = sensorOn ? "Matikan sensor kemiringan" : "Aktifkan sensor kemiringan";
    bMark.querySelector("span").textContent = markerMode ? `Ketuk titik ${markerPts.length + 1} dari 2…` : "Tandai garis horizontal";
    calNote.textContent = !imageMode ? "Penanda dan koreksi putaran tersedia setelah foto diunggah."
      : p.line || p.manualRoll ? `Koreksi aktif: ${(p.manualRoll ?? rollFromLine(p.line[0], p.line[1])).toFixed(1)}°. Titik tubuh diputar kembali sebelum sudut dihitung; kemiringan ke atas/bawah tidak dapat dikoreksi dari foto.`
        : "Belum dikalibrasi: aplikasi menganggap foto sudah lurus.";
    paintAtt(true);
  }
  function paintAtt(force = false) {
    const now = performance.now();
    if (!force && now - lastAttPaint < 120) return;
    lastAttPaint = now;
    if (!sensorOn) return attBox.replaceChildren(h("p", { class: "muted small" }, "Sensor mati. Hanya untuk ponsel dengan kamera langsung; laptop/PC umumnya tidak punya sensor. Nilai sensor belum diuji pada perangkat nyata di lingkungan pengembangan ini."));
    if (!lastAtt) return attBox.replaceChildren(h("p", { class: "muted small" }, "Menunggu data sensor… Bila tidak muncul, perangkat ini tidak memiliki sensor orientasi."));
    const a = assessAttitude(view, lastAtt), superior = view === "superior";
    const dy = (superior ? 90 : 0) - lastAtt.pitchDown, dx = superior ? 0 : lastAtt.roll;
    const clamp = (v) => Math.max(-1, Math.min(1, v / 15));
    const dot = h("span", { class: `lvl-dot lvl-${a.state}`, style: `left:${50 + clamp(dx) * 45}%;top:${50 + clamp(-dy) * 45}%` });
    attBox.replaceChildren(h("div", { class: "lvl", role: "img", "aria-label": `Waterpass kamera: ${a.text}` }, h("span", { class: "lvl-h" }), h("span", { class: "lvl-v" }), dot),
      h("p", { class: `small att-${a.state}` }, h("strong", {}, `${t(`q.${a.state}`)}. `), a.text));
  }
  async function toggleSensor() {
    if (sensorOn) { window.removeEventListener("deviceorientation", sensorListener); sensorOn = false; lastAtt = null; updateCalUI(); return; }
    const DOE = window.DeviceOrientationEvent;
    if (!DOE) { attBox.replaceChildren(h("p", { class: "small" }, "Peramban ini tidak menyediakan sensor orientasi.")); return; }
    if (typeof DOE.requestPermission === "function") {
      try { if ((await DOE.requestPermission()) !== "granted") { attBox.replaceChildren(h("p", { class: "small" }, "Izin sensor ditolak. Aktifkan di pengaturan peramban lalu coba lagi.")); return; } }
      catch (e) { attBox.replaceChildren(h("p", { class: "small" }, `Izin sensor gagal: ${e.message}`)); return; }
    }
    sensorListener = (e) => {
      if (e.beta == null || e.gamma == null) return;
      lastAtt = attitudeFromEuler(e.beta, e.gamma, { front: source === "camera" && facingMode === "user" }); lastAttAt = performance.now(); paintAtt();
    };
    window.addEventListener("deviceorientation", sensorListener);
    sensorOn = true; lastAtt = null; updateCalUI();
    setTimeout(() => { if (sensorOn && !lastAtt) attBox.replaceChildren(h("p", { class: "small" }, "Tidak ada data sensor. Perangkat ini kemungkinan tidak punya sensor orientasi; gunakan penanda garis pada foto.")); }, 1800);
  }
  function toggleMarker() {
    if (mode !== "image" || !curPhoto()?.canvas) return;
    markerMode = !markerMode; markerPts = [];
    if (markerMode) showMsg("Ketuk dua titik pada garis yang seharusnya mendatar (tepi meja, garis lantai, dasar monitor). Makin berjauhan makin akurat.", "info");
    else hideMsg();
    updateCalUI(); redrawStatic();
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (!markerMode || mode !== "image") return;
    const r = canvas.getBoundingClientRect(), sc = Math.min(r.width / canvas.width, r.height / canvas.height);
    const ox = (r.width - canvas.width * sc) / 2, oy = (r.height - canvas.height * sc) / 2;
    const pt = { x: (e.clientX - r.left - ox) / sc, y: (e.clientY - r.top - oy) / sc };
    if (pt.x < 0 || pt.y < 0 || pt.x > canvas.width || pt.y > canvas.height) return;
    markerPts.push(pt);
    if (markerPts.length < 2) { updateCalUI(); redrawStatic(); return; }
    const deg = rollFromLine(markerPts[0], markerPts[1]);
    markerPts_done(deg);
  });
  function markerPts_done(deg) {
    const p = curPhoto();
    if (deg == null || Math.abs(deg) > CAL.markerMax) {
      toast(`Garis terlalu miring (${deg == null ? "titik sama" : deg.toFixed(0) + "°"}). Pilih garis yang seharusnya mendatar, lalu ulangi.`, "warn");
      markerPts = []; updateCalUI(); redrawStatic(); return;
    }
    p.line = [markerPts[0], markerPts[1]]; p.manualRoll = null; rollInput.value = "";
    markerMode = false; markerPts = []; hideMsg(); calChanged();
  }
  function drawMarker(W, H) {
    const p = curPhoto(); const S = Math.max(1, H / 480);
    const pts = markerMode ? markerPts : p?.line;
    if (!pts?.length) return;
    ctx.save(); ctx.strokeStyle = "#facc15"; ctx.fillStyle = "#facc15"; ctx.lineWidth = 2.5 * S; ctx.setLineDash([8 * S, 5 * S]);
    if (pts.length === 2) { ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[1].x, pts[1].y); ctx.stroke(); }
    ctx.setLineDash([]); for (const q of pts) { ctx.beginPath(); ctx.arc(q.x, q.y, 5 * S, 0, 7); ctx.fill(); }
    if (pts.length === 2) { ctx.font = `${600} ${13 * S}px system-ui`; ctx.fillText(`garis acuan ${rollFromLine(pts[0], pts[1]).toFixed(1)}°`, Math.min(pts[0].x, pts[1].x) + 6 * S, Math.min(pts[0].y, pts[1].y) - 8 * S); }
    ctx.restore();
  }
  function redrawStatic() {
    const p = curPhoto();
    if (p && (!p.frame || !photoView(p))) return;
    if (staticSource) handleDetection(staticFrame, staticSource, true);
  }

  // ---- pengambilan hasil
  function startCapture() {
    if (mode === "image") {
      if (!staticFrame || !lastQuality?.canCapture) return explainBlock();
      const agg = aggregate([lastMeasure], { manual });
      return finish(agg, lastFrame, lastQuality, lastCal, curPhoto()?.name);
    }
    if (mode !== "live") return;
    if (!provider.isSimulated && !lastQuality?.canCapture) return explainBlock();
    capture = { start: performance.now(), buf: [], frame: null, quality: null, att: [] };
    progress.hidden = false; progress.firstChild.style.width = "0%"; setControls();
    toast("Tahan posisi duduk Anda selama 3 detik…");
  }
  function explainBlock() {
    const reasons = lastQuality?.blockers?.length ? lastQuality.blockers : ["Tubuh belum terdeteksi."];
    showMsg(`Analisis belum dapat dimulai: ${reasons.join(" ")} Ikuti petunjuk pada panel kualitas.`, "warn");
    toast("Analisis belum dapat dimulai. Lihat panel kualitas.", "warn");
  }
  function finishCapture() {
    const c = capture; capture = null; progress.hidden = true; setControls();
    if (c.buf.length < MIN_FRAMES) { showMsg(`Hanya ${c.buf.length} frame yang valid terekam (minimal ${MIN_FRAMES}). Perbaiki kualitas pengambilan lalu ulangi.`, "warn"); return; }
    finish(aggregate(c.buf, { manual }), c.frame, c.quality, calibrationSummary({ attitude: medianAttitude(c.att), view }));
  }
  function finish(agg, frame, quality, cal = null, name = null) {
    const coverage = frame ? buildCoverage(frame, agg.meta) : null;
    const res = buildResult({ id: uid(), agg, frame, source: providerKind === "demo" ? "demo" : source, provider, complexity: getSettings().complexity, quality, manual, coverage });
    res.calibration = cal ?? calibrationSummary({ view });
    if (name) res.photoName = name;
    stopStream();
    app.setPending(res);
    app.navigate("#/hasil/baru");
  }

  const onVis = () => { if (document.hidden && running) { stopStream(); mode = "idle"; setControls(); paintIdle(); toast("Kamera dihentikan karena aplikasi tidak terlihat."); } };
  document.addEventListener("visibilitychange", onVis);

  renderViewCopy(); setControls(); paintIdle(); renderPhotoPanel(); updateCalUI(); refreshPanel(true);
  return { el: root, destroy() { document.removeEventListener("visibilitychange", onVis); if (sensorListener) window.removeEventListener("deviceorientation", sensorListener); stopStream(); } };
}
