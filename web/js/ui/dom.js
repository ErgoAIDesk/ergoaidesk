// Helper DOM kecil: pembuat elemen aman (tanpa innerHTML dari data pengguna), ikon, toast, dialog.
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

import { tr, trHtml, onLangChange, getLang } from "../i18n/index.js";

// Atribut yang berisi teks bagi pengguna: diterjemahkan, dan teks sumbernya disimpan agar bisa diterjemahkan ulang.
const TXT_ATTRS = new Set(["title", "aria-label", "placeholder", "alt", "aria-description"]);
/** Setel teks sebuah elemen (terjemahan mengikuti bahasa aktif; sumber disimpan untuk pergantian bahasa). */
export function setText(el, s) { el.textContent = s; }
/** Setel atribut teks (title/aria-label/...) dengan terjemahan. */
export function setAttr(el, name, s) { (el._srcAttrs ||= {})[name] = s; el.setAttribute(name, tr(s)); }

// Semua penugasan `el.textContent = "..."` otomatis diterjemahkan dan sumbernya diingat (untuk pergantian bahasa langsung).
{
  const d = typeof Node === "undefined" ? null : Object.getOwnPropertyDescriptor(Node.prototype, "textContent");
  if (d && d.set && !Node.prototype._i18nPatched) {
    Object.defineProperty(Node.prototype, "textContent", {
      configurable: true, enumerable: d.enumerable, get: d.get,
      set(v) {
        if (this.nodeType === 1 && typeof v === "string" && v) { const o = tr(v); d.set.call(this, o); this._srcText = v; this._srcOut = o; }
        else { d.set.call(this, v); if (this._srcText != null) { this._srcText = null; } }
      }
    });
    Node.prototype._i18nPatched = true;
  }
}

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "html") { el._srcHtml = v; el.innerHTML = trHtml(v); }            // hanya untuk konten statis tepercaya
    else if (TXT_ATTRS.has(k) && typeof v === "string") setAttr(el, k, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    if (kid.nodeType) { el.append(kid); continue; }
    const src = String(kid), node = document.createTextNode(tr(src)); node._src = src; el.append(node);
  }
  return el;
}

/** Terjemahkan ulang seluruh DOM yang dibuat lewat h()/setText()/setAttr() ke bahasa aktif, tanpa membangun ulang halaman. */
export function retranslateDom(root = document.body) {
  const walk = (el) => {
    if (el._srcAttrs) for (const [n, src] of Object.entries(el._srcAttrs)) el.setAttribute(n, tr(src));
    if (el._srcHtml != null) el.innerHTML = trHtml(el._srcHtml);
    else if (el._srcText != null && el.childNodes.length === 1 && el.firstChild.nodeType === 3 && el.firstChild.nodeValue === el._srcOut) {
      el._srcOut = tr(el._srcText); el.firstChild.nodeValue = el._srcOut; return;
    }
    for (const c of [...el.childNodes]) {
      if (c.nodeType === 3) { if (c._src != null) c.nodeValue = tr(c._src); }
      else if (c.nodeType === 1) walk(c);
    }
  };
  walk(root);
  if (root === document.body) { document.querySelectorAll("[data-i18n]").forEach(statik); }
}
/** Teks statis dari index.html: sumber disimpan di data-i18n. */
export function statik(el) {
  if (el.dataset.i18n === "") el.dataset.i18n = el.textContent;
  el.textContent = tr(el.dataset.i18n);
}
export { onLangChange };

const ICONS = {
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 100-8 4 4 0 000 8z",
  history: "M3 12a9 9 0 109-9 9 9 0 00-7 3.4M3 4v5h5M12 7v5l3 2",
  book: "M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM4 19a2 2 0 012-2h13",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0",
  check: "M5 12.5l4.5 4.5L19 7.5",
  alert: "M12 4l9 16H3zM12 10v4M12 17.5v.5",
  help: "M9.5 9a2.5 2.5 0 115 .5c0 1.5-2.5 2-2.5 3.5M12 17.5v.5",
  upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6",
  download: "M12 4v12M7 11l5 5 5-5M4 20h16",
  refresh: "M20 11a8 8 0 00-14.5-4M4 4v4h4M4 13a8 8 0 0014.5 4M20 20v-4h-4",
  stop: "M7 7h10v10H7z",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  info: "M12 8v.5M12 11v6M12 21a9 9 0 100-18 9 9 0 000 18z",
  compare: "M8 4v16M16 4v16M4 8h8M12 16h8",
  save: "M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6"
};
export function icon(name, size = 20) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("width", size); svg.setAttribute("height", size);
  svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round"); svg.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(ns, "path"); p.setAttribute("d", ICONS[name] || ICONS.info); svg.append(p);
  return svg;
}

let toastTimer;
export function toast(msg, kind = "info") {
  let box = document.getElementById("toast");
  if (!box) { box = h("div", { id: "toast", role: "status", "aria-live": "polite" }); document.body.append(box); }
  box.className = `toast show ${kind}`; box.textContent = tr(msg);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { box.className = "toast"; }, 4200);
}

/** Dialog modal aksesibel. Mengembalikan fungsi close. */
export function modal({ title, body, actions = [], onClose, wide = false }) {
  const prev = document.activeElement;
  const overlay = h("div", { class: "overlay", role: "presentation" });
  const dlg = h("div", { class: `dialog${wide ? " wide" : ""}`, role: "dialog", "aria-modal": "true", "aria-labelledby": "dlg-title" },
    h("h2", { id: "dlg-title" }, title), h("div", { class: "dialog-body" }, body), h("div", { class: "dialog-actions" }, ...actions));
  overlay.append(dlg);
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); prev?.focus?.(); onClose?.(); };
  const onKey = (e) => {
    if (e.key === "Escape") close();
    if (e.key === "Tab") {
      const f = [...dlg.querySelectorAll("button,a[href],input,select,textarea,[tabindex]:not([tabindex='-1'])")].filter((x) => !x.disabled);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  document.addEventListener("keydown", onKey);
  document.body.append(overlay);
  (dlg.querySelector("[data-autofocus]") || dlg.querySelector("button, input"))?.focus();
  return close;
}

export const fmtDate = (iso) => {
  try { return new Date(iso).toLocaleString(getLang() === "en" ? "en-GB" : "id-ID", { dateStyle: "medium", timeStyle: "short" }); } catch { return iso; }
};
