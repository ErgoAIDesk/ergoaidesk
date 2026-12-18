// Halaman hasil: ringkasan, kerangka (tanpa foto), nilai sudut, status, alasan, rekomendasi, keterbatasan.
import { h, icon, toast, modal, fmtDate } from "./dom.js";
import { t } from "../i18n/index.js";
import { drawPose } from "./skeleton.js";
import { unpackKeypoints, recommendationsOf, toApiPayload } from "../analysis/result.js";
import { isGuest } from "../auth.js";
import { saveResult, getResult, deleteResult, getSettings, getToken } from "../store.js";
import { api } from "../api.js";
import { THRESHOLDS, SOURCES, VIEWS, fmtRange } from "../analysis/thresholds.js";
import { coverageView } from "./coverage-view.js";
import { metricRow, mark, CALIB_LABEL } from "./metric-row.js";


export function ResultView(app, idParam) {
  const pending = idParam === "baru";
  const res = pending ? app.getPending() : getResult(idParam);
  const root = h("section", { class: "view result" });
  if (!res) {
    root.append(h("div", { class: "card empty" }, h("h1", {}, "Hasil tidak ditemukan"), h("p", {}, "Sesi ini mungkin sudah dihapus atau belum diambil. Mulai analisis baru."),
      h("a", { class: "btn primary", href: "#/analisis" }, "Ke halaman analisis")));
    return { el: root };
  }
  let saved = !pending && !!getResult(res.id);

  const canvas = h("canvas", { class: "result-canvas", width: 640, height: 480, role: "img",
    "aria-label": `Kerangka tubuh hasil analisis. ${res.metrics.filter((m) => m.value != null && typeof m.value === "number").map((m) => `${m.label} ${m.value}${m.unit}`).join(", ")}.` });
  const w = res.frameSize?.w || 640, hh = res.frameSize?.h || 480;
  canvas.width = w; canvas.height = hh;
  const frame = unpackKeypoints(res.keypoints, w, hh);
  const view = res.view || "lateral";
  const missing = (res.coverage?.cells || []).filter((c) => c.state === "none").map((c) => c.label.toLowerCase());
  drawPose(canvas.getContext("2d"), w, hh, res.keypoints.length ? frame : null, { background: "dark", metrics: res.metrics, side: res.side, simulated: res.isDemo, label: res.isDemo ? "Simulasi" : "Pekerja", view, viewLabel: VIEWS[view].label, missing });

  const o = res.overall;
  const chips = [["sesuai", o.sesuai], ["perlu_diperhatikan", o.perlu_diperhatikan], ["belum_dapat_dinilai", o.belum_dapat_dinilai]]
    .map(([s, n]) => h("div", { class: `stat st-${s}` }, h("span", { class: "stat-n" }, n), h("span", { class: "stat-l" }, mark(s) + " " + t(`status.${s}`))));

  const row = metricRow;

  const isAsym = (m) => THRESHOLDS.metrics[m.id]?.kind === "asimetri";
  const asymRows = res.metrics.filter(isAsym);
  const measured = res.metrics.filter((m) => !isAsym(m) && m.basis !== "dilaporkan" && !(m.basis === "tidak_dapat_dinilai" && ["back_contact", "distance", "monitor_height", "foot_support"].includes(m.id)));
  const reported = res.metrics.filter((m) => !measured.includes(m) && !isAsym(m));
  const cal = res.calibration;
  const recos = recommendationsOf(res);
  const notAssessed = res.metrics.filter((m) => m.status === "belum_dapat_dinilai");

  const actions = h("div", { class: "controls result-actions" });
  const bSave = h("button", { class: "btn primary", type: "button", onclick: onSave }, icon("save", 18), h("span", {}, isGuest() ? "Simpan sementara" : t("btn.save")));
  const renderActions = () => {
    const list = [];
    if (!saved) list.push(bSave);
    list.push(h("button", { class: "btn", type: "button", onclick: () => window.print() }, icon("download", 18), h("span", {}, t("btn.print"))));
    if (saved && res.serverId && getToken()) list.push(h("button", { class: "btn", type: "button", onclick: onServerPdf }, icon("download", 18), h("span", {}, "Unduh PDF dari server")));
    list.push(h("a", { class: "btn", href: "#/analisis" }, icon("refresh", 18), h("span", {}, "Analisis ulang")));
    if (saved) list.push(h("button", { class: "btn danger", type: "button", onclick: onDelete }, icon("trash", 18), h("span", {}, t("btn.delete"))));
    actions.replaceChildren(...list);
  };

  async function onSave() {
    const s = getSettings();
    if (!isGuest() && !s.saveLocal) { toast("Penyimpanan di perangkat dimatikan di Profil > Pengaturan data.", "warn"); return; }
    saved = saveResult(res);
    if (saved) toast(isGuest() ? "Disimpan SEMENTARA (hilang saat tab/aplikasi ditutup). Masuk untuk menyimpan permanen." : "Hasil disimpan di akun Anda (tanpa foto).", isGuest() ? "info" : "ok"); else toast("Penyimpanan gagal: ruang peramban penuh atau diblokir.", "error");
    if (saved && getToken() && s.saveCloud) {
      try { const r = await api.createSession(toApiPayload(res)); res.serverId = r.id; saveResult(res); toast("Hasil juga disimpan di akun Anda.", "ok"); }
      catch (e) { toast(`Tersimpan di perangkat, tetapi gagal ke akun: ${e.message}`, "warn"); }
    }
    app.clearPendingIfSaved(res.id);
    renderActions();
  }
  async function onServerPdf() {
    try {
      const blob = await api.downloadReport(res.serverId);
      const a = h("a", { href: URL.createObjectURL(blob), download: `ergo-ai-desk-${res.createdAt.slice(0, 10)}.pdf` });
      document.body.append(a); a.click(); a.remove();
    } catch (e) { toast(`Gagal mengunduh PDF: ${e.message}`, "error"); }
  }
  function onDelete() {
    const close = modal({ title: "Hapus sesi ini?", body: h("p", {}, "Sesi ini akan dihapus dari perangkat ini" + (res.serverId ? " dan dari akun Anda." : ".") + " Tindakan ini tidak dapat dibatalkan."),
      actions: [h("button", { class: "btn", type: "button", onclick: () => close() }, t("btn.cancel")),
        h("button", { class: "btn danger", type: "button", "data-autofocus": true, onclick: async () => {
          deleteResult(res.id);
          if (res.serverId && getToken()) { try { await api.deleteSession(res.serverId); } catch (e) { toast(`Terhapus di perangkat, gagal di akun: ${e.message}`, "warn"); } }
          close(); app.navigate("#/riwayat");
        } }, "Hapus")] });
  }

  root.append(
    res.isDemo ? h("div", { class: "banner demo", role: "note" }, icon("alert", 18), h("span", {}, "Ini data SIMULASI untuk mencoba tampilan. Bukan hasil pengguna sungguhan.")) : null,
    h("header", { class: "view-head" }, h("h1", {}, "Hasil skrining awal"),
      h("p", { class: "muted" }, `${fmtDate(res.createdAt)} · ${VIEWS[view].label} · sumber: ${res.source === "camera" ? "kamera" : res.source === "upload" ? "foto unggahan" : "simulasi"} · ${res.frames} frame`)),
    h("div", { class: "card summary" }, h("p", { class: "lead" }, res.overall.text), h("div", { class: "stats" }, chips)),
    h("div", { class: "result-grid" },
      h("div", { class: "card" }, h("h2", { class: "h3" }, "Kerangka dan sudut"), canvas,
        h("p", { class: "muted small" }, "Kerangka digambar ulang dari titik tubuh. Foto asli tidak disimpan dan tidak disertakan dalam laporan. Warna dibantu simbol ✓ ! ? pada setiap sudut.")),
      h("div", { class: "col" },
        h("div", { class: "card" }, h("h2", { class: "h3" }, "Aspek yang diukur dari gambar"), h("ul", { class: "mlist" }, measured.map(row))),
        h("div", { class: "card" }, h("h2", { class: "h3" }, "Aspek yang diisi pengguna atau tidak dapat diukur"), h("ul", { class: "mlist" }, reported.map(row))))),
    view === "superior" ? h("div", { class: "card" }, h("h2", { class: "h3" }, "Asimetri kiri–kanan"),
      h("p", { class: "muted small" }, "Dibandingkan dalam satu foto atas, terhadap lebar bahu. Semua berstatus paling tinggi perkiraan; rentangnya nilai awal tanpa sumber terverifikasi."),
      h("ul", { class: "mlist" }, asymRows.map(row))) : h("div", { class: "card" }, h("h2", { class: "h3" }, "Asimetri kiri–kanan"),
      h("p", {}, "Satu foto tampak samping hanya menampilkan satu sisi tubuh, jadi asimetri tidak dapat dinilai. Unggah foto sisi kiri dan sisi kanan sekaligus (beberapa foto) untuk membandingkannya, atau gunakan tampak atas.")),
    h("div", { class: "card" }, h("h2", { class: "h3" }, "Rekomendasi penyesuaian"),
      recos.length ? h("ol", { class: "recos" }, recos.map((r) => h("li", {}, r.text))) : h("p", {}, "Tidak ada penyesuaian yang ditandai dari aspek yang dapat dinilai. Ini tidak berarti seluruh workstation sudah ideal."),
      h("p", { class: "muted small" }, "Rekomendasi bersifat umum dan praktis. Coba satu per satu dan perhatikan kenyamanan Anda.")),
    h("div", { class: "card" }, h("h2", { class: "h3" }, "Bagian tubuh yang terlihat dan yang tidak dapat dianalisis"),
      coverageView(res.coverage, "Data keterlihatan tidak tersedia untuk sesi ini (disimpan sebelum fitur ini ada)."),
      h("p", { class: "muted small" }, view === "lateral"
        ? "Untuk melengkapi analisis, ambil juga foto tampak atas (putaran bahu, putaran kepala, lengan mengembang)."
        : "Untuk melengkapi analisis, ambil juga foto tampak samping (sudut siku, pinggul, lutut, badan, dan kepala).")),
    h("div", { class: "card" }, h("h2", { class: "h3" }, "Kalibrasi sudut kamera"),
      cal ? h("p", {}, h("strong", {}, `${CALIB_LABEL[cal.method] ?? cal.method}. `), cal.note) : h("p", { class: "muted" }, "Data kalibrasi tidak tersedia untuk sesi ini (disimpan sebelum fitur ini ada)."),
      cal?.method === "sensor" && cal.state === "buruk" ? h("p", { class: "muted small" }, "Karena kamera menyimpang jauh dari target, semua nilai hanya dinyatakan perkiraan.") : null),
    notAssessed.length ? h("div", { class: "card" }, h("h2", { class: "h3" }, "Aspek yang belum dapat dinilai"), h("ul", {}, notAssessed.map((m) => h("li", {}, h("strong", {}, `${m.label}: `), m.reason)))) : null,
    h("div", { class: "card limits" }, h("h2", { class: "h3" }, "Keterbatasan"),
      h("p", {}, t("disclaimer")),
      h("ul", { class: "small" },
        h("li", {}, view === "superior"
          ? "Tampak atas: aplikasi tidak dapat memastikan kamera tegak lurus ke bawah, model pose tidak dilatih khusus untuk tampak atas, dan rentang awalnya belum diverifikasi pada sumber ilmiah. Dari atas, kepala dan badan sering menutupi bahu sehingga titik bahu dari model dapat bergeser ke dalam; nilai \"lengan mengembang\" paling terpengaruh. Hasilnya gambaran kasar."
          : "Sudut dihitung dari gambar 2D; sudut kamera yang tidak tepat dari samping dapat mengubah nilai."),
        h("li", {}, "Jarak ke monitor dan kontak punggung–sandaran tidak diukur dari gambar kecuali Anda mengisinya sendiri."),
        h("li", {}, "Rentang awal berasal dari panduan umum dan nilai awal yang belum ditinjau ahli; bukan batas aman/tidak aman.")),
      h("dl", { class: "meta" },
        h("dt", {}, "Model"), h("dd", {}, `${res.model.name} · ${res.model.version} · kompleksitas ${res.model.complexity}`),
        h("dt", {}, "Versi ambang"), h("dd", {}, `${res.thresholdsVersion} (${res.thresholdsReview ?? THRESHOLDS.reviewStatus})`),
        h("dt", {}, "Tanggal analisis"), h("dd", {}, fmtDate(res.createdAt))),
      h("details", {}, h("summary", {}, "Dasar rentang awal"), h("ul", { class: "small" }, Object.entries(THRESHOLDS.metrics).filter(([id, m]) => (m.view ?? "lateral") === view || id === "distance").map(([, m]) => h("li", {}, h("strong", {}, `${m.label} ${fmtRange(m.ok, m.unit)}: `), m.basis, " ", m.verified === true ? "(angka tertulis di sumber)" : m.verified === "sebagian" ? "(sebagian dari sumber)" : "(belum diverifikasi)")),
        SOURCES.map((s) => h("li", {}, h("a", { href: s.url, target: "_blank", rel: "noopener noreferrer" }, s.title)))))),
    actions
  );
  renderActions();
  return { el: root };
}
