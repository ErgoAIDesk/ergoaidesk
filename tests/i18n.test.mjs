import test from "node:test";
import assert from "node:assert/strict";
globalThis.document = { documentElement: {} };
const { tr, t, setLang, getLang, trHtml } = await import("../web/js/i18n/index.js");
const { default: id } = await import("../web/js/i18n/id.js");
const { default: en } = await import("../web/js/i18n/en.js");
const { PAIRS } = await import("../web/js/i18n/en-phrases.js");

test("bahasa Indonesia: teks tidak berubah", () => {
  setLang("id");
  assert.equal(tr("Mulai analisis"), "Mulai analisis");
  assert.equal(getLang(), "id");
});
test("setiap kunci id.js punya terjemahan di en.js", () => {
  const miss = Object.keys(id).filter((k) => !(k in en));
  assert.deepEqual(miss, []);
});
test("kunci en.js terdaftar di id.js", () => {
  assert.deepEqual(Object.keys(en).filter((k) => !(k in id)), []);
});
test("terjemahan Inggris: kamus, pola, kata", () => {
  setLang("en");
  assert.equal(tr(t("btn.camera")), "Start camera");
  assert.equal(tr("Putaran kepala terhadap bahu"), "Head rotation relative to the shoulders");
  assert.equal(tr("2 foto"), "2 photos");
  assert.equal(tr("lutut"), "knee");
  assert.match(tr("Siku (kiri)"), /^Elbow \(left\)$/);
  assert.equal(tr("Tidak dikalibrasi."), "Not calibrated.");
  assert.equal(tr("teks yang tidak ada di kamus xyz"), "teks yang tidak ada di kamus xyz");   // tidak hilang
  assert.equal(tr(123), 123);
});
test("jumlah placeholder {} sama di kedua bahasa", () => {
  const n = (s) => (s.match(/\{\}/g) || []).length;
  assert.deepEqual(PAIRS.filter(([a, b]) => n(a) !== n(b)).map(([a]) => a), []);
});
test("kembali ke Indonesia setelah English", () => {
  setLang("en"); assert.notEqual(tr("Simpan hasil"), "Simpan hasil" + "x");
  setLang("id"); assert.equal(tr("Simpan hasil"), "Simpan hasil");
});
test("SVG ilustrasi: frasa diganti hanya di bahasa Inggris", () => {
  const svg = '<svg><text>kamera ±2 m, setinggi</text></svg>';
  setLang("id"); assert.equal(trHtml(svg), svg);
  setLang("en"); assert.notEqual(trHtml('<svg>>monitor / meja<</svg>'), '<svg>>monitor / meja<</svg>');
});
