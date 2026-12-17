// Uji logika analisis dengan pose sintetis yang sudutnya diketahui. Jalankan: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { measure, evaluate, aggregate } from "../web/js/analysis/ergonomics.js";
import { assessQuality } from "../web/js/analysis/quality.js";
import { angle3, median } from "../web/js/analysis/geometry.js";
import { OneEuro } from "../web/js/pose/one-euro.js";

const W = 640, H = 480;
const blank = () => Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
const set = (L, i, px, py, v = 0.95) => { L[i] = { x: px / W, y: py / H, visibility: v }; };

// Orang duduk menghadap KANAN gambar, sisi kiri tubuh dekat kamera.
// Siku 90°, lutut 90°, badan tegak, kepala di atas bahu.
function seated({ trunkLeanDeg = 0, elbowDeg = 90, kneeDeg = 90, vis = 0.95, shoulderSep = 10 } = {}) {
  const L = blank();
  const hip = { x: 300, y: 300 };
  const lean = (trunkLeanDeg * Math.PI) / 180;
  const sh = { x: hip.x + 150 * Math.sin(lean), y: hip.y - 150 * Math.cos(lean) };
  const ear = { x: sh.x, y: sh.y - 60 };
  // lutut: paha horizontal ke kanan
  const kn = { x: hip.x + 140, y: hip.y };
  // pergelangan kaki: betis ke bawah dengan sudut lutut kneeDeg (interior pada lutut)
  const k = (kneeDeg * Math.PI) / 180; // sudut antara arah ke pinggul (kiri) dan arah ke pergelangan
  const an = { x: kn.x - 130 * Math.cos(k), y: kn.y + 130 * Math.sin(k) };
  // lengan atas ke bawah dari bahu, lengan bawah ke depan dengan sudut siku elbowDeg
  const el = { x: sh.x, y: sh.y + 110 };
  const e = (elbowDeg * Math.PI) / 180;
  const wr = { x: el.x + 100 * Math.sin(e), y: el.y - 100 * Math.cos(e) };
  set(L, 0, ear.x + 30, ear.y + 10, vis);
  set(L, 7, ear.x, ear.y, vis); set(L, 8, ear.x - 5, ear.y, 0.3);
  set(L, 11, sh.x, sh.y, vis); set(L, 12, sh.x - shoulderSep, sh.y, 0.5);
  set(L, 13, el.x, el.y, vis); set(L, 15, wr.x, wr.y, vis); set(L, 19, wr.x + 25, wr.y, vis);
  set(L, 23, hip.x, hip.y, vis); set(L, 24, hip.x - shoulderSep, hip.y, 0.5);
  set(L, 25, kn.x, kn.y, vis); set(L, 27, an.x, an.y, vis);
  set(L, 29, an.x - 10, an.y + 20, vis); set(L, 31, an.x + 50, an.y + 22, vis);
  return { landmarks: L, width: W, height: H };
}

test("angle3: sudut siku-siku dan lurus", () => {
  assert.ok(Math.abs(angle3({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }) - 90) < 1e-9);
  assert.ok(Math.abs(angle3({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }) - 180) < 1e-9);
  assert.equal(angle3({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }), null);
});

test("ukur: siku 90° dan badan tegak terukur akurat", () => {
  const r = measure(seated());
  assert.ok(Math.abs(r.m.elbow.value - 90) < 1.5, `siku ${r.m.elbow.value}`);
  assert.ok(Math.abs(r.m.trunk.value) < 1.5, `badan ${r.m.trunk.value}`);
  assert.equal(r.meta.facing, 1);
  assert.equal(r.meta.side, "left");
});

test("badan condong ke depan bernilai positif dan menjadi 'perlu diperhatikan'", () => {
  const r = measure(seated({ trunkLeanDeg: 25 }));
  assert.ok(Math.abs(r.m.trunk.value - 25) < 1.5, `badan ${r.m.trunk.value}`);
  const ev = evaluate(r);
  const trunk = ev.find((x) => x.id === "trunk");
  assert.equal(trunk.status, "perlu_diperhatikan");
  assert.match(trunk.reason, /condong ke depan/);
  assert.ok(trunk.recommendation);
});

test("siku 150° di luar rentang awal -> perlu diperhatikan, 105° -> sesuai", () => {
  const bad = evaluate(measure(seated({ elbowDeg: 150 }))).find((x) => x.id === "elbow");
  const good = evaluate(measure(seated({ elbowDeg: 105 }))).find((x) => x.id === "elbow");
  assert.equal(bad.status, "perlu_diperhatikan");
  assert.equal(good.status, "sesuai");
  assert.equal(good.basis, "terdeteksi");
});

test("titik tidak terlihat -> tidak dapat dinilai, nilai TIDAK diisi", () => {
  const f = seated({ vis: 0.1 });
  const ev = evaluate(measure(f));
  const elbow = ev.find((x) => x.id === "elbow");
  assert.equal(elbow.value, null);
  assert.equal(elbow.status, "belum_dapat_dinilai");
  assert.equal(elbow.basis, "tidak_dapat_dinilai");
});

test("keyakinan sedang -> 'perkiraan'", () => {
  const ev = evaluate(measure(seated({ vis: 0.5 })));
  assert.equal(ev.find((x) => x.id === "elbow").basis, "perkiraan");
});

test("metrik tangan/kepala/kaki dibatasi paling tinggi 'perkiraan'", () => {
  const ev = evaluate(measure(seated()));
  for (const id of ["wrist", "neck", "foot"]) {
    const r = ev.find((x) => x.id === id);
    assert.notEqual(r.basis, "terdeteksi", id);
  }
});

test("tampak depan (bahu lebar) -> sudut 2D tidak dapat dinilai", () => {
  const ev = evaluate(measure(seated({ shoulderSep: 260 })));
  assert.equal(ev.find((x) => x.id === "elbow").basis, "tidak_dapat_dinilai");
  const q = assessQuality(seated({ shoulderSep: 260 }), measure(seated({ shoulderSep: 260 })).meta, { brightness: 120, jitter: 0.001 });
  assert.equal(q.canCapture, false);
  assert.ok(q.blockers.some((b) => /samping/.test(b)));
});

test("manual: jarak monitor tanpa input = belum dapat diukur; dengan input = dilaporkan", () => {
  const m = measure(seated());
  let d = evaluate(m).find((x) => x.id === "distance");
  assert.equal(d.status, "belum_dapat_dinilai");
  assert.match(d.reason, /Belum dapat diukur/);
  d = evaluate(m, { manual: { distance_cm: 60 } }).find((x) => x.id === "distance");
  assert.equal(d.status, "sesuai");
  assert.equal(d.basis, "dilaporkan");
  d = evaluate(m, { manual: { distance_cm: 30 } }).find((x) => x.id === "distance");
  assert.equal(d.status, "perlu_diperhatikan");
});

test("kontak punggung tidak pernah disimpulkan dari gambar", () => {
  const b = evaluate(measure(seated())).find((x) => x.id === "back_contact");
  assert.equal(b.status, "belum_dapat_dinilai");
  assert.equal(b.value, null);
});

test("agregasi memakai median dan tahan terhadap pencilan", () => {
  const ms = [seated({ elbowDeg: 100 }), seated({ elbowDeg: 102 }), seated({ elbowDeg: 98 }), seated({ elbowDeg: 175 }), seated({ elbowDeg: 101 })].map(measure);
  const agg = aggregate(ms);
  const e = agg.metrics.find((x) => x.id === "elbow");
  assert.ok(Math.abs(e.value - 101) <= 2, `median ${e.value}`);
  assert.equal(agg.frames, 5);
  assert.equal(agg.overall.sesuai + agg.overall.perlu_diperhatikan + agg.overall.belum_dapat_dinilai, agg.metrics.length);
});

test("agregasi: cakupan <50% -> tidak dapat dinilai", () => {
  const ok = measure(seated()), bad = measure(seated({ vis: 0.05 }));
  const agg = aggregate([ok, bad, bad, bad]);
  assert.equal(agg.metrics.find((x) => x.id === "elbow").status, "belum_dapat_dinilai");
});

test("kualitas: pencahayaan gelap dan titik inti hilang memblokir pengambilan", () => {
  const f = seated();
  const q1 = assessQuality(f, measure(f).meta, { brightness: 20, jitter: 0.001 });
  assert.equal(q1.canCapture, false);
  const f2 = seated(); f2.landmarks[25].visibility = 0.05;
  const q2 = assessQuality(f2, measure(f2).meta, { brightness: 120, jitter: 0.001 });
  assert.equal(q2.canCapture, false);
  assert.ok(q2.missing.includes("lutut"));
  const q3 = assessQuality(null, null, { brightness: 120 });
  assert.equal(q3.canCapture, false);
  const q4 = assessQuality(f, measure(f).meta, { brightness: 120, jitter: 0.001 });
  assert.equal(q4.canCapture, true, JSON.stringify(q4.blockers));
});

test("OneEuro meredam getaran namun mengikuti gerak cepat", () => {
  const f = new OneEuro({ minCutoff: 1.2, beta: 0.05 });
  let t = 0, out = [];
  for (let i = 0; i < 60; i++) { out.push(f.filter(0.5 + (i % 2 ? 0.004 : -0.004), (t += 1 / 30))); }
  const spread = Math.max(...out.slice(20)) - Math.min(...out.slice(20));
  assert.ok(spread < 0.003, `spread ${spread}`);
  for (let i = 0; i < 30; i++) out.push(f.filter(0.9, (t += 1 / 30)));
  assert.ok(out.at(-1) > 0.85);
  assert.ok(median([1, 2, 3, 100]) === 2.5);
});

test("foto depan tanpa pinggul terlihat tetap dikenali bukan tampak samping", () => {
  const f = seated({ shoulderSep: 120 });                 // bahu lebar, tetapi pinggul disembunyikan
  f.landmarks[23].visibility = 0.1; f.landmarks[24].visibility = 0.1; f.landmarks[8].visibility = 0.9; f.landmarks[12].visibility = 0.9;
  const m = measure(f);
  assert.ok(m.meta.sideRatio > 0.7, `rasio ${m.meta.sideRatio}`);
  const q = assessQuality(f, m.meta, { brightness: 120, isStatic: true });
  assert.equal(q.canCapture, false);
});

// ---------------------------------------------------------------------------------------------
// Tampak atas (superior) dan peta keterlihatan bagian tubuh
import { buildCoverage } from "../web/js/analysis/coverage.js";
import { viewStateOf } from "../web/js/analysis/ergonomics.js";

const rad = (d) => (d * Math.PI) / 180;
// Orang dari atas, menghadap ke ATAS gambar. rot = putaran garis bahu, yaw = putaran kepala terhadap bahu, flare = lengan atas mengembang.
function overhead({ rot = 0, yaw = 0, flare = 15, vis = 0.95, armLen = 90, hipsVisible = true } = {}) {
  const L = blank();
  const c = { x: 320, y: 300 }, half = 100;
  const u = { x: Math.cos(rad(rot)), y: Math.sin(rad(rot)) };       // dari bahu kiri ke kanan
  const n = { x: -Math.sin(rad(rot)), y: Math.cos(rad(rot)) };      // tegak lurus (ke "bawah")
  const lS = { x: c.x - u.x * half, y: c.y - u.y * half }, rS = { x: c.x + u.x * half, y: c.y + u.y * half };
  const f = rad(flare);
  const arm = (sh, sign) => ({ x: sh.x + armLen * (-n.x * Math.cos(f) + sign * u.x * Math.sin(f)), y: sh.y + armLen * (-n.y * Math.cos(f) + sign * u.y * Math.sin(f)) });
  const lE = arm(lS, -1), rE = arm(rS, 1);
  const v = { x: Math.cos(rad(rot + yaw)), y: Math.sin(rad(rot + yaw)) };
  const head = { x: c.x - n.x * 10, y: c.y - n.y * 10 };
  set(L, 0, head.x - n.x * 35, head.y - n.y * 35, vis);
  set(L, 7, head.x - v.x * 45, head.y - v.y * 45, vis); set(L, 8, head.x + v.x * 45, head.y + v.y * 45, vis);
  set(L, 11, lS.x, lS.y, vis); set(L, 12, rS.x, rS.y, vis);
  set(L, 13, lE.x, lE.y, vis); set(L, 14, rE.x, rE.y, vis);
  set(L, 15, lE.x - n.x * 60, lE.y - n.y * 60, vis); set(L, 16, rE.x - n.x * 60, rE.y - n.y * 60, vis);
  if (hipsVisible) { set(L, 23, lS.x + n.x * 90, lS.y + n.y * 90, 0.7); set(L, 24, rS.x + n.x * 90, rS.y + n.y * 90, 0.7); }
  return { landmarks: L, width: W, height: H };
}

test("superior: putaran bahu, kepala, dan lengan terukur sesuai sudut sintetis", () => {
  const r = measure(overhead({ rot: 8, yaw: 12, flare: 20 }), "superior");
  assert.equal(r.meta.view, "superior");
  assert.ok(Math.abs(r.m.sh_rot.value - 8) < 0.6, `rot ${r.m.sh_rot.value}`);
  assert.ok(Math.abs(r.m.neck_rot.value - 12) < 0.6, `yaw ${r.m.neck_rot.value}`);
  assert.ok(Math.abs(r.m.upperarm_flare.value - 20) < 0.6, `flare ${r.m.upperarm_flare.value}`);
  assert.equal(r.m.upperarm_flare.sides, 2);
});

test("superior: evaluasi hanya memuat aspek tampak atas, status mengikuti rentang awal", () => {
  const ok = evaluate(measure(overhead({ rot: 5, yaw: 8, flare: 15 }), "superior"));
  assert.deepEqual(ok.map((x) => x.id), ["sh_rot", "neck_rot", "upperarm_flare", "back_contact", "distance", "monitor_height", "foot_support"]);
  assert.equal(ok.find((x) => x.id === "sh_rot").status, "sesuai");
  const bad = evaluate(measure(overhead({ rot: 35, yaw: 8, flare: 60 }), "superior"));
  const rot = bad.find((x) => x.id === "sh_rot");
  assert.equal(rot.status, "perlu_diperhatikan");
  assert.match(rot.reason, /berputar dari sumbu kamera/);
  assert.ok(rot.recommendation);
  assert.equal(bad.find((x) => x.id === "upperarm_flare").status, "perlu_diperhatikan");
});

test("superior: leher dan lengan dibatasi 'perkiraan' (titik acuan kurang andal dari atas)", () => {
  const ev = evaluate(measure(overhead({ rot: 5, yaw: 8, flare: 15 }), "superior"));
  assert.equal(ev.find((x) => x.id === "neck_rot").basis, "perkiraan");
  assert.equal(ev.find((x) => x.id === "upperarm_flare").basis, "perkiraan");
  assert.equal(ev.find((x) => x.id === "sh_rot").basis, "terdeteksi");
});

test("superior: lengan atas sangat pendek pada gambar tidak dinilai dan alasannya jelas", () => {
  const ev = evaluate(measure(overhead({ armLen: 8 }), "superior"));
  const a = ev.find((x) => x.id === "upperarm_flare");
  assert.equal(a.status, "belum_dapat_dinilai");
  assert.match(a.reason, /tegak lurus terhadap kamera/);
});

test("superior: foto tampak samping yang diunggah ke mode atas ditolak, bukan dinilai", () => {
  const fr = seated();                       // badan tegak, bahu bertumpuk: jelas bukan dari atas
  const me = measure(fr, "superior");
  assert.equal(viewStateOf(me.meta), "bad");
  const ev = evaluate(me).find((x) => x.id === "sh_rot");
  assert.equal(ev.status, "belum_dapat_dinilai");
  assert.match(ev.reason, /bukan diambil dari atas/);
  const q = assessQuality(fr, me.meta, { brightness: 120, isStatic: true });
  assert.equal(q.canCapture, false);
});

test("superior: tanpa pinggul, posisi kamera tidak dapat dipastikan tetapi analisis tetap boleh jalan", () => {
  const fr = overhead({ hipsVisible: false });
  const me = measure(fr, "superior");
  assert.equal(viewStateOf(me.meta), null);
  const q = assessQuality(fr, me.meta, { brightness: 120, isStatic: true });
  assert.equal(q.canCapture, true);
  assert.equal(q.items.find((i) => i.id === "view").state, "na");
});

test("superior: kepala atau bahu tidak terlihat memblokir analisis", () => {
  const fr = overhead({});
  fr.landmarks[12] = { x: 0.5, y: 0.5, visibility: 0.1 };
  const me = measure(fr, "superior");
  const q = assessQuality(fr, me.meta, { brightness: 120, isStatic: true });
  assert.equal(q.canCapture, false);
  assert.match(q.blockers.join(" "), /bahu kanan/);
});

test("superior: agregasi median bekerja dan menyimpan tampak", () => {
  const ms = [4, 6, 5, 7, 5, 6, 5, 6].map((r) => measure(overhead({ rot: r }), "superior"));
  const agg = aggregate(ms);
  assert.equal(agg.view, "superior");
  const rot = agg.metrics.find((x) => x.id === "sh_rot");
  assert.ok(Math.abs(rot.value - 5.5) <= 1, `rot ${rot.value}`);
});

test("cakupan lateral: lutut tertutup dijelaskan, sisi jauh tidak dinilai, tampak atas disarankan", () => {
  const fr = seated();
  fr.landmarks[25] = { x: 0.5, y: 0.5, visibility: 0.05 };       // lutut kiri tertutup meja
  const me = measure(fr);
  const cov = buildCoverage(fr, me.meta);
  const knee = cov.cells.find((c) => c.part === "knee" && c.side === "left");
  assert.equal(knee.state, "none");
  assert.match(knee.reason, /tertutup/);
  assert.ok(knee.affects.some((l) => /lutut/i.test(l)));
  const far = cov.cells.find((c) => c.part === "knee" && c.side === "right");
  assert.equal(far.state, "skip");
  assert.match(far.reason, /jauh dari kamera/);
  assert.ok(cov.notApplicable.some((n) => /tampak atas/i.test(n.reason)));
  assert.equal(cov.summary.none >= 1, true);
});

test("cakupan: bagian di luar bingkai dibedakan dari bagian yang tertutup", () => {
  const fr = seated();
  fr.landmarks[27] = { x: 0.5, y: 1.2, visibility: 0.9 };         // pergelangan kaki di bawah bingkai
  const cov = buildCoverage(fr, measure(fr).meta);
  const ankle = cov.cells.find((c) => c.part === "ankle" && c.side === "left");
  assert.equal(ankle.state, "none");
  assert.match(ankle.reason, /luar atau terpotong tepi bingkai/);
});

test("cakupan: keyakinan sedang diberi label sebagian dan menyebut persentase", () => {
  const fr = seated({ vis: 0.5 });
  const cov = buildCoverage(fr, measure(fr).meta);
  const el = cov.cells.find((c) => c.part === "elbow" && c.side === "left");
  assert.equal(el.state, "partial");
  assert.match(el.reason, /50%/);
});

test("cakupan superior: pinggul, lutut, kaki tidak dinilai dan alasan menyebut bidang vertikal", () => {
  const fr = overhead({});
  const cov = buildCoverage(fr, measure(fr, "superior").meta);
  for (const part of ["hip", "knee", "ankle", "foot", "wrist"]) {
    const c = cov.cells.find((x) => x.part === part && x.side === "left");
    assert.equal(c.state, "skip", part);
    assert.match(c.reason, /tampak atas/);
  }
  assert.equal(cov.cells.find((c) => c.part === "shoulder" && c.side === "right").state, "ok");
  assert.ok(cov.notApplicable.some((n) => /Sudut siku/.test(n.label)));
  assert.equal(cov.summary.total + cov.summary.skipped, cov.cells.length);
});

test("cakupan tanpa frame: semua bagian tidak terdeteksi dengan alasan", () => {
  const cov = buildCoverage(null, { view: "lateral", side: "left" });
  assert.ok(cov.cells.filter((c) => c.state === "none").every((c) => c.reason));
});

test("cakupan lateral: telinga sisi jauh yang tidak terlihat tidak membuat kepala dianggap hilang", () => {
  const fr = seated();                                  // telinga sisi jauh (indeks 8) keyakinan 0.3
  const cov = buildCoverage(fr, measure(fr).meta);
  assert.equal(cov.cells.find((c) => c.part === "head").state, "ok");
});

test("normalizeSuperiorSides menukar label kiri/kanan bila bahu kiri model ada di kanan gambar", async () => {
  const { normalizeSuperiorSides } = await import("../web/js/pose/sides.js");
  const L = Array.from({ length: 33 }, (_, i) => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.9 }));
  L[11] = { x: 0.7, y: 0.5, z: 0, visibility: 0.9 }; L[12] = { x: 0.3, y: 0.5, z: 0, visibility: 0.9 };
  L[13] = { x: 0.8, y: 0.4, z: 0, visibility: 0.9 }; L[14] = { x: 0.2, y: 0.4, z: 0, visibility: 0.9 };
  const r = normalizeSuperiorSides({ landmarks: L, width: 100, height: 100 });
  assert.equal(r.sidesSwapped, true);
  assert.equal(r.landmarks[11].x, 0.3); assert.equal(r.landmarks[13].x, 0.2);
  const again = normalizeSuperiorSides(r);
  assert.equal(again.landmarks[11].x, 0.3);                    // idempoten: tidak ditukar dua kali
  L[11].visibility = 0.2;                                      // bahu tidak pasti: tidak ditukar
  assert.equal(normalizeSuperiorSides({ landmarks: L }).sidesSwapped, undefined);
});

test("tampak atas: foto yang baru terdeteksi setelah diputar hanya dinilai sebagai perkiraan", () => {
  const f = { ...overhead(), rotatedBy: 180 };
  const r = measure(f, "superior");
  assert.equal(r.meta.rotated, 180);
  assert.equal(viewStateOf({ ...r.meta, topRatio: null }), "doubtful");
  const sh = evaluate(r).find((x) => x.id === "sh_rot");
  assert.ok(sh && sh.basis !== "terdeteksi", `basis ${sh?.basis}`);
  const plain = evaluate(measure(overhead(), "superior")).find((x) => x.id === "sh_rot");
  assert.equal(plain.basis, "terdeteksi");
});
