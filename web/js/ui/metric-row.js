// Baris nilai ergonomi (dipakai di halaman Hasil dan Ringkasan sesi).
import { h, icon } from "./dom.js";
import { t } from "../i18n/index.js";
import { fmtRange } from "../analysis/thresholds.js";

export const mark = (s) => (s === "sesuai" ? "✓" : s === "perlu_diperhatikan" ? "!" : "?");
export const pct = (c) => (c == null ? "—" : `${Math.round(c * 100)}%`);

export const metricRow = (m) => h("li", { class: `mrow st-${m.status}` },
  h("div", { class: "mrow-head" },
    h("strong", {}, m.label),
    h("span", { class: "mrow-val" }, m.value != null ? `${m.value}${m.unit ?? ""}` : "—")),
  h("div", { class: "mrow-chips" },
    h("span", { class: `chip st-${m.status}` }, mark(m.status) + " " + t(`status.${m.status}`)),
    h("span", { class: "chip basis" }, t(`basis.${m.basis}`)),
    m.confidence != null && m.basis !== "dilaporkan" ? h("span", { class: "chip conf", title: "Keyakinan deteksi titik tubuh" }, `Keyakinan ${pct(m.confidence)}`) : null,
    m.range ? h("span", { class: "chip range", title: "Rentang awal yang dapat dikonfigurasi dan perlu ditinjau ahli" }, `Rentang awal ${fmtRange(m.range, m.unit ?? "")}`) : null),
  h("p", { class: "reason" }, m.reason),
  m.recommendation ? h("p", { class: "reco" }, icon("info", 16), h("span", {}, m.recommendation)) : null);

export const CALIB_LABEL = { penanda: "Garis acuan sejajar lantai", sensor: "Sensor kemiringan ponsel", tidak: "Tidak dikalibrasi" };
