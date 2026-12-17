// Tampilan peta keterlihatan bagian tubuh (dipakai di halaman Analisis dan Hasil).
// Status tidak hanya dengan warna: setiap sel memakai simbol dan teks.
import { h } from "./dom.js";

const MARK = { ok: ["✓", "Jelas"], partial: ["◐", "Kurang jelas"], none: ["✕", "Tidak terlihat"], skip: ["–", "Tidak dinilai"] };
const PART_ORDER = ["head", "shoulder", "elbow", "wrist", "hip", "knee", "ankle", "foot"];
const PART_LABEL = { head: "Kepala dan leher", shoulder: "Bahu", elbow: "Siku", wrist: "Pergelangan dan tangan", hip: "Pinggul", knee: "Lutut", ankle: "Pergelangan kaki", foot: "Telapak kaki" };

const cellEl = (c) => {
  const [m, t] = MARK[c.state];
  return h("span", { class: `cov-cell cov-${c.state}`, title: c.reason || t }, h("span", { "aria-hidden": "true" }, m), " ", t);
};

/** @param cov hasil buildCoverage()/packCoverage() | null */
export function coverageView(cov, emptyText = "Belum ada data keterlihatan: tubuh belum terdeteksi.") {
  if (!cov) return h("p", { class: "muted small" }, emptyText);
  const byPart = (p) => cov.cells.filter((c) => c.part === p);
  const rows = PART_ORDER.filter((p) => byPart(p).length).map((p) => {
    const cs = byPart(p);
    if (cs.length === 1) return h("tr", {}, h("th", { scope: "row" }, PART_LABEL[p]), h("td", { colspan: 2 }, cellEl(cs[0])));
    const l = cs.find((c) => c.side === "left"), r = cs.find((c) => c.side === "right");
    return h("tr", {}, h("th", { scope: "row" }, PART_LABEL[p]), h("td", {}, cellEl(l)), h("td", {}, cellEl(r)));
  });
  const s = cov.summary;
  const problems = cov.cells.filter((c) => c.state === "none" || c.state === "partial");
  const skips = cov.cells.filter((c) => c.state === "skip");
  const skipGroups = new Map();
  skips.forEach((c) => skipGroups.set(c.reason, [...(skipGroups.get(c.reason) || []), c.label]));

  return h("div", { class: "coverage" },
    h("p", { class: "cov-summary" }, `Dari ${s.total} bagian yang dinilai pada tampak ini: ${s.ok} jelas, ${s.partial} kurang jelas, ${s.none} tidak terlihat.`),
    h("table", { class: "cov-table" },
      h("caption", { class: "sr-only" }, "Keterlihatan bagian tubuh kiri dan kanan"),
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Bagian"), h("th", { scope: "col" }, "Kiri"), h("th", { scope: "col" }, "Kanan"))),
      h("tbody", {}, rows)),
    problems.length
      ? h("div", { class: "cov-problems" }, h("h3", { class: "h4" }, "Mengapa tidak dapat dianalisis"),
          h("ul", {}, problems.map((c) => h("li", {}, h("strong", {}, `${c.label}: `), c.reason,
            c.affects?.length ? h("span", { class: "muted small" }, ` Aspek terdampak: ${c.affects.join(", ")}.`) : null))))
      : h("p", { class: "muted small" }, "Semua bagian yang dinilai pada tampak ini terlihat jelas."),
    (skipGroups.size || cov.notApplicable?.length)
      ? h("details", { class: "cov-skip" }, h("summary", {}, "Tidak dinilai pada tampak ini"),
          h("ul", { class: "small" },
            [...skipGroups].map(([reason, labels]) => h("li", {}, h("strong", {}, `${labels.join(", ")}: `), reason)),
            (cov.notApplicable || []).map((n) => h("li", {}, h("strong", {}, `${n.label}: `), n.reason))))
      : null);
}
