// Ringkasan sesi multi-foto: hasil dipisah otomatis per tampak (samping/atas), asimetri kiri–kanan, dan foto yang gagal.
import { h, icon, toast, modal, fmtDate } from "./dom.js";
import { t } from "../i18n/index.js";
import { drawPose } from "./skeleton.js";
import { unpackKeypoints, recommendationsOf, toApiPayload } from "../analysis/result.js";
import { isGuest } from "../auth.js";
import { saveResult, getResult, deleteResult, getSettings, getToken } from "../store.js";
import { api } from "../api.js";
import { THRESHOLDS, VIEWS } from "../analysis/thresholds.js";
import { metricRow, mark, CALIB_LABEL } from "./metric-row.js";
import { coverageView } from "./coverage-view.js";

const isAsym = (m) => THRESHOLDS.metrics[m.id]?.kind === "asimetri";
const MANUAL = ["back_contact", "distance", "monitor_height", "foot_support"];

export function SessionView(app, idParam) {
  const pending = idParam === "baru";
  const ses = pending ? app.getPendingSession() : getResult(idParam);
  const root = h("section", { class: "view session" });
  if (!ses || ses.kind !== "session") {
    root.append(h("div", { class: "card empty" }, h("h1", {}, "Sesi tidak ditemukan"), h("p", {}, "Sesi ini mungkin sudah dihapus atau belum dianalisis."), h("a", { class: "btn primary", href: "#/analisis" }, "Ke halaman analisis")));
    return { el: root };
  }
  let saved = !pending && !!getResult(ses.id);
  const all = [...ses.groups.lateral, ...ses.groups.superior];

  const chips = ["sesuai", "perlu_diperhatikan", "belum_dapat_dinilai"].map((s) => h("div", { class: `stat st-${s}` }, h("span", { class: "stat-n" }, ses.overall[s]), h("span", { class: "stat-l" }, mark(s) + " " + t(`status.${s}`))));

  function photoCard(res) {
    const w = res.frameSize?.w || 640, hh = res.frameSize?.h || 480;
    const canvas = h("canvas", { class: "result-canvas", width: w, height: hh, role: "img", "aria-label": `Kerangka tubuh foto ${res.photoName ?? ""}. ${res.metrics.filter((m) => typeof m.value === "number").map((m) => `${m.label} ${m.value}${m.unit}`).join(", ")}.` });
    const missing = (res.coverage?.cells || []).filter((c) => c.state === "none").map((c) => c.label.toLowerCase());
    const view = res.view || "lateral";
    drawPose(canvas.getContext("2d"), w, hh, res.keypoints.length ? unpackKeypoints(res.keypoints, w, hh) : null, { background: "dark", metrics: res.metrics, side: res.side, simulated: res.isDemo, label: "Pekerja", view, viewLabel: VIEWS[view].label, missing });
    const measured = res.metrics.filter((m) => !isAsym(m) && m.basis !== "dilaporkan" && !(m.basis === "tidak_dapat_dinilai" && MANUAL.includes(m.id)));
    const recos = recommendationsOf(res);
    const o = res.overall;
    return h("article", { class: "card photo-card" },
      h("div", { class: "photo-head" },
        h("h3", { class: "h3" }, res.photoName || "Foto"),
        h("div", { class: "hchips" },
          view === "lateral" ? h("span", { class: "chip" }, `Sisi ${res.side === "right" ? "kanan" : "kiri"} dekat kamera`) : null,
          res.view === "superior" && res.keypoints?.length ? null : null,
          ["sesuai", "perlu_diperhatikan", "belum_dapat_dinilai"].map((s) => h("span", { class: `chip st-${s}`, title: t(`status.${s}`) }, `${mark(s)} ${o[s]}`)),
          res.calibration && res.calibration.method !== "tidak" ? h("span", { class: "chip basis" }, `Kalibrasi: ${CALIB_LABEL[res.calibration.method]}`) : null)),
      h("div", { class: "photo-grid" },
        canvas,
        h("div", {},
          h("ul", { class: "mlist" }, measured.map(metricRow)),
          recos.length ? h("details", {}, h("summary", {}, `Rekomendasi (${recos.length})`), h("ol", { class: "recos" }, recos.map((r) => h("li", {}, r.text)))) : null,
          h("details", {}, h("summary", {}, "Bagian tubuh yang terlihat dan yang tidak dapat dianalisis"), coverageView(res.coverage, "Data keterlihatan tidak tersedia.")),
          h("div", { class: "controls" }, h("button", { class: "btn", type: "button", onclick: () => { app.setPending(res); app.navigate("#/hasil/baru"); } }, icon("book", 18), h("span", {}, "Buka hasil lengkap foto ini"))))));
  }

  function viewSection(v, list, otherHint) {
    return h("section", { class: `view-sec vs-${v}`, "aria-labelledby": `sec-${v}` },
      h("h2", { id: `sec-${v}`, class: "h2" }, VIEWS[v].label, h("span", { class: "chip" }, `${list.length} foto`)),
      list.length ? list.map(photoCard)
        : h("div", { class: "card empty" }, h("p", {}, `Tidak ada foto ${VIEWS[v].short === "atas" ? "tampak atas" : "tampak samping"} pada sesi ini.`), h("p", { class: "muted small" }, otherHint)));
  }

  const lat = ses.asymmetry.lateral;
  const asymTable = lat.rows.length
    ? h("div", { class: "table-wrap" }, h("table", { class: "ctable" },
      h("thead", {}, h("tr", {}, h("th", {}, "Aspek"), h("th", {}, "Kiri"), h("th", {}, "Kanan"), h("th", {}, "Selisih"), h("th", {}, "Status"))),
      h("tbody", {}, lat.rows.map((r) => h("tr", {}, h("th", { scope: "row" }, r.label), h("td", {}, r.left != null ? `${r.left}${r.unit}` : "—"), h("td", {}, r.right != null ? `${r.right}${r.unit}` : "—"),
        h("td", {}, r.diff != null ? `${r.diff}${r.unit}` : "—"), h("td", {}, h("span", { class: `chip st-${r.status}` }, mark(r.status) + " " + t(`status.${r.status}`))))))))
    : null;
  const asymSection = h("section", { class: "view-sec", "aria-labelledby": "sec-asym" },
    h("h2", { id: "sec-asym", class: "h2" }, "Asimetri kiri–kanan"),
    h("div", { class: "card" }, h("h3", { class: "h3" }, "Antar-foto tampak samping (sisi kiri vs kanan)"),
      lat.state === "tidak_ada" ? h("p", { class: "muted" }, lat.reason) : lat.state === "belum_dapat_dinilai" && !lat.rows.length ? h("p", {}, lat.reason) : asymTable,
      lat.rows.length ? h("p", { class: "muted small" }, `Batas selisih awal ${lat.okDiff}° (nilai awal, belum diverifikasi). ${lat.basis} Semua selisih dinyatakan sebagai perkiraan.`) : null),
    h("div", { class: "card" }, h("h3", { class: "h3" }, "Dalam satu foto tampak atas"),
      ses.asymmetry.superior.length ? ses.asymmetry.superior.map((p) => h("div", {}, h("h4", { class: "h4" }, p.name || "Foto atas"), h("ul", { class: "mlist" }, p.rows.map(metricRow))))
        : h("p", { class: "muted" }, "Tidak ada foto tampak atas pada sesi ini, sehingga asimetri dalam satu foto tidak dapat dinilai.")));

  const un = ses.unanalyzed.length ? h("section", { class: "view-sec" }, h("h2", { class: "h2" }, "Foto yang tidak dapat dianalisis"),
    h("div", { class: "card" }, h("ul", {}, ses.unanalyzed.map((u) => h("li", {}, h("strong", {}, `${u.name}: `), u.reason))),
      h("p", { class: "muted small" }, "Kembali ke halaman Analisis, pilih tampak foto secara manual atau ganti foto, lalu analisis ulang sesi."))) : null;

  const actions = h("div", { class: "controls result-actions" });
  const renderActions = () => {
    const list = [];
    if (!saved) list.push(h("button", { class: "btn primary", type: "button", onclick: onSave }, icon("save", 18), h("span", {}, isGuest() ? "Simpan sementara" : "Simpan sesi")));
    list.push(h("button", { class: "btn", type: "button", onclick: () => window.print() }, icon("download", 18), h("span", {}, t("btn.print"))));
    list.push(h("a", { class: "btn", href: "#/analisis" }, icon("refresh", 18), h("span", {}, "Sesi baru")));
    if (saved) list.push(h("button", { class: "btn danger", type: "button", onclick: onDelete }, icon("trash", 18), h("span", {}, t("btn.delete"))));
    actions.replaceChildren(...list);
  };
  async function onSave() {
    const s = getSettings();
    if (!isGuest() && !s.saveLocal) return toast("Penyimpanan di perangkat dimatikan di Profil > Pengaturan data.", "warn");
    saved = saveResult(ses);
    toast(saved ? (isGuest() ? "Disimpan SEMENTARA (hilang saat tab/aplikasi ditutup). Masuk untuk menyimpan permanen." : "Sesi disimpan di akun Anda (tanpa foto).") : "Penyimpanan gagal: ruang peramban penuh atau diblokir.", saved ? (isGuest() ? "info" : "ok") : "error");
    if (saved && getToken() && s.saveCloud) {
      let n = 0;
      for (const r of all) { try { const x = await api.createSession(toApiPayload(r)); r.serverId = x.id; n++; } catch (e) { toast(`Gagal ke akun untuk ${r.photoName ?? "satu foto"}: ${e.message}`, "warn"); } }
      saveResult(ses);
      if (n) toast(`${n} foto juga disimpan di akun Anda sebagai sesi terpisah.`, "ok");
    }
    renderActions();
  }
  function onDelete() {
    const close = modal({ title: "Hapus sesi ini?", body: h("p", {}, "Seluruh hasil foto pada sesi ini akan dihapus dari perangkat. Tindakan ini tidak dapat dibatalkan."),
      actions: [h("button", { class: "btn", type: "button", onclick: () => close() }, t("btn.cancel")),
        h("button", { class: "btn danger", type: "button", "data-autofocus": true, onclick: async () => {
          deleteResult(ses.id);
          for (const r of all) if (r.serverId && getToken()) { try { await api.deleteSession(r.serverId); } catch { /* abaikan */ } }
          close(); app.navigate("#/riwayat");
        } }, "Hapus")] });
  }

  const calRows = all.map((r) => [r.photoName || "Foto", r.view, r.calibration]).filter(([, , c]) => c);
  root.append(
    h("header", { class: "view-head" }, h("h1", {}, "Hasil sesi analisis"),
      h("p", { class: "muted" }, `${fmtDate(ses.createdAt)} · ${all.length} foto dianalisis · ${ses.groups.lateral.length} tampak samping · ${ses.groups.superior.length} tampak atas`)),
    h("div", { class: "card summary" }, h("p", { class: "lead" }, ses.overall.text), h("div", { class: "stats" }, chips),
      h("p", { class: "muted small" }, "Hasil dipisahkan otomatis per tampak berdasarkan pengenalan bentuk tubuh (heuristik yang belum divalidasi). Jumlah di atas adalah penjumlahan semua foto, bukan nilai satu orang pada satu waktu.")),
    viewSection("lateral", ses.groups.lateral, "Foto samping menilai sudut siku, pinggul, lutut, badan, dan kepala. Tambahkan bila ingin melengkapi."),
    viewSection("superior", ses.groups.superior, "Foto atas menilai putaran bahu/kepala, lengan mengembang, dan asimetri. Tambahkan bila ingin melengkapi."),
    asymSection,
    un,
    calRows.length ? h("section", { class: "view-sec" }, h("h2", { class: "h2" }, "Kalibrasi sudut kamera"), h("div", { class: "card" }, h("ul", {}, calRows.map(([n, v, c]) => h("li", {}, h("strong", {}, `${n} (${VIEWS[v].short}): `), `${CALIB_LABEL[c.method]}. ${c.note}`))))) : null,
    h("div", { class: "card limits" }, h("h2", { class: "h3" }, "Keterbatasan"), h("p", {}, t("disclaimer")),
      h("ul", { class: "small" },
        h("li", {}, "Pengenalan tampak otomatis adalah perkiraan; foto tampak depan tidak didukung. Koreksi tampak secara manual bila hasilnya tidak sesuai."),
        h("li", {}, "Foto-foto dalam satu sesi diambil pada waktu berbeda; selisih antar-foto dapat berasal dari perubahan postur, bukan hanya asimetri tubuh."),
        h("li", {}, "Rentang awal (terutama tampak atas dan asimetri) belum diverifikasi pada sumber ilmiah dan belum ditinjau ahli."))),
    actions
  );
  renderActions();
  return { el: root };
}
