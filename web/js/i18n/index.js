// Bahasa: teks sumber di kode berbahasa Indonesia. Saat bahasa = "en", setiap tempat tampil teks (h(), setText(), kanvas,
// judul halaman) memanggil tr() yang menerjemahkan lewat kamus (en.js untuk kunci t(), en-phrases.js untuk kalimat/pola).
// Teks yang tidak ada di kamus tampil apa adanya (Indonesia), sehingga tidak ada teks yang hilang.
import id from "./id.js";
import en from "./en.js";
import { PAIRS, WORDS } from "./en-phrases.js";
import { EXTRA_PAIRS, EXTRA_WORDS } from "./en-extra.js";

let lang = "id";
const subs = new Set();
export const LANGS = [["id", "Bahasa Indonesia"], ["en", "English"]];
export const getLang = () => lang;
export const onLangChange = (f) => { subs.add(f); return () => subs.delete(f); };
export function setLang(l, { silent = false } = {}) {
  const next = l === "en" ? "en" : "id";
  const changed = next !== lang;
  lang = next; cache.clear();
  try { document.documentElement.lang = lang; } catch { /* abaikan */ }
  if (changed && !silent) subs.forEach((f) => { try { f(lang); } catch { /* abaikan */ } });
}
/** Kunci kamus -> teks sumber (Indonesia). Terjemahan dilakukan di tempat tampil lewat tr(). */
export const t = (key) => id[key] ?? key;

/* ---------------- kamus ---------------- */
const EXACT = new Map();
for (const [k, v] of Object.entries(en)) if (id[k] != null && en[k] != null) EXACT.set(id[k], v);
const PATS = [];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const MERGE = /\{\}(?: ?\{\})+/g;       // "{} {}{}" -> "{}": placeholder berurutan digabung (bagian dinamis diterjemahkan utuh)
for (let [a, b] of [...PAIRS, ...EXTRA_PAIRS]) {
  if (!a.includes("{}")) { EXACT.set(a, b); continue; }
  { const a2 = a.replace(MERGE, "{}"), b2 = b.replace(MERGE, "{}"); if ((a2.match(/\{\}/g) || []).length === (b2.match(/\{\}/g) || []).length) { a = a2; b = b2; } }
  const parts = a.split("{}");
  if (parts.join("").replace(/[^A-Za-zÀ-ÿ]/g, "").length < 4) continue;         // pola terlalu longgar
  PATS.push({ re: new RegExp(`^${parts.map(esc).join("([\\s\\S]*?)")}$`), en: b.split("{}"), score: parts.join("").length });
}
PATS.sort((x, y) => y.score - x.score);

const cache = new Map();
function core(s, depth) {
  const e = EXACT.get(s); if (e != null) return e;
  const tt = s.trim();
  if (tt && tt !== s) { const e2 = EXACT.get(tt); if (e2 != null) { const i = s.indexOf(tt); return s.slice(0, i) + e2 + s.slice(i + tt.length); } }
  if (tt && !/[.!?…]$/.test(tt)) {        // pola memakan titik akhir kalimat: cari versi bertitik, lalu lepas titiknya
    const e3 = EXACT.get(tt + "."); if (e3 != null) { const i = s.indexOf(tt); return s.slice(0, i) + e3.replace(/\.$/, "") + s.slice(i + tt.length); }
  }
  if (depth > 5) return s;
  for (const p of PATS) {
    const m = p.re.exec(s);
    if (m) { let out = p.en[0]; for (let i = 1; i < p.en.length; i++) out += core(m[i], depth + 1) + p.en[i]; return out; }
  }
  // kalimat majemuk: terjemahkan per kalimat
  const sent = s.split(/(?<=[.!?…])(?= )/);
  if (sent.length > 1) { const r = sent.map((x) => core(x, depth + 1)); if (r.some((x, i) => x !== sent[i])) return r.join(""); }
  // bagian dipisah " — " atau ": "
  for (const sep of [" — ", ": "]) {
    if (s.includes(sep)) { const parts = s.split(sep); const r = parts.map((x) => core(x, depth + 1)); if (r.some((x, i) => x !== parts[i])) return r.join(sep); }
  }
  // daftar dipisah koma
  if (s.includes(", ")) { const parts = s.split(", "); const r = parts.map((x) => core(x, depth + 1)); if (r.some((x, i) => x !== parts[i])) return r.join(", "); }
  // "Label (isi)" dan "12 foto" dan titik akhir
  const par = /^(.+?) \((.+)\)(\W*)$/.exec(s);
  if (par) { const x = core(par[1], depth + 1), y = core(par[2], depth + 1); if (x !== par[1] || y !== par[2]) return `${x} (${y})${par[3]}`; }
  const lead = /^(\d+(?:[.,]\d+)?%?) (.+)$/.exec(s);
  if (lead) { const r = core(lead[2], depth + 1); if (r !== lead[2]) return `${lead[1]} ${r}`; }
  if (/[.…]$/.test(s) && s.length > 3) { const body = s.slice(0, -1), r = core(body, depth + 1); if (r !== body) return r + s.slice(-1); }
  // "label 12.3°" -> terjemahkan label, pertahankan angka
  const num = /^(.+?) (-?[\d.,]+\S*)$/.exec(s);
  if (num) { const l = core(num[1], depth + 1); if (l !== num[1]) return `${l} ${num[2]}`; }
  const w = EXTRA_WORDS[s.toLowerCase()] ?? WORDS[s.toLowerCase()];
  if (w) return /^[A-Z]/.test(s) ? w[0].toUpperCase() + w.slice(1) : w;
  return s;
}
/** Terjemahkan teks sumber Indonesia ke bahasa aktif. */
export function tr(s) {
  if (lang === "id" || typeof s !== "string" || s.length < 2) return s;
  let v = cache.get(s);
  if (v === undefined) { v = core(s, 0); cache.set(s, v); }
  return v;
}

/* SVG ilustrasi statis (innerHTML tepercaya): ganti frasa tertentu saja. */
const SVG_PHRASES = [
  ["Ilustrasi posisi: kamera di atas pengguna, menghadap tegak lurus ke bawah, sejajar dengan meja dan monitor; kepala dan kedua bahu terlihat dari atas.", "Position illustration: camera above the user, facing straight down, aligned with the desk and monitor; head and both shoulders visible from above."],
  [">monitor / meja<", ">monitor / desk<"], [">kamera di atas, menghadap ke bawah,<", ">camera above, facing down,<"], [">sejajar meja/monitor<", ">aligned with desk/monitor<"],
  ["Ilustrasi posisi: kamera di samping, setinggi pinggul hingga dada, sekitar dua meter dari pengguna yang duduk menghadap monitor.", "Position illustration: camera at the side, hip-to-chest height, about two meters from the user sitting facing the monitor."],
  [">kamera ±2 m, setinggi<", ">camera ~2 m away, at<"], [">pinggul–dada, dari samping<", ">hip–chest height, from the side<"]
];
export function trHtml(html) {
  if (lang === "id" || typeof html !== "string" || !html.startsWith("<svg")) return html;
  let out = html; for (const [a, b] of SVG_PHRASES) out = out.split(a).join(b);
  return out;
}
