// Uji akun lokal, pemisahan data per pemilik, dan mode tamu (data sementara). Jalankan: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";

class MemStore { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } get length() { return this.m.size; } keys() { return [...this.m.keys()]; } }
globalThis.localStorage = new MemStore();
globalThis.sessionStorage = new MemStore();

const store = await import("../web/js/store.js");
const { createLocalAccounts, LocalAuthError } = await import("../web/js/auth-local.js");
const auth = await import("../web/js/auth.js");

const reset = () => { globalThis.localStorage = new MemStore(); globalThis.sessionStorage = new MemStore(); store._setBackends({}); auth.logout(); };
const rec = (id, extra = {}) => ({ id, createdAt: new Date().toISOString(), overall: { sesuai: 1 }, metrics: [], ...extra });

test("akun lokal: daftar, masuk, kata sandi salah, duplikat, validasi", async () => {
  const acc = createLocalAccounts(new MemStore());
  await assert.rejects(acc.register("bukan-email", "kata-sandi-panjang"), (e) => e instanceof LocalAuthError);
  await assert.rejects(acc.register("a@b.co", "pendek"), /minimal 10/);
  const u = await acc.register("Budi@Contoh.ID", "kata-sandi-panjang");
  assert.equal(u.email, "budi@contoh.id");
  await assert.rejects(acc.register("budi@contoh.id", "kata-sandi-panjang"), (e) => e.status === 409);
  assert.equal((await acc.login("BUDI@contoh.id", "kata-sandi-panjang")).id, u.id);
  await assert.rejects(acc.login("budi@contoh.id", "salah-salah-salah"), (e) => e.status === 401);
  await assert.rejects(acc.login("tidak@ada.id", "kata-sandi-panjang"), (e) => e.status === 401);
});

test("akun lokal: kata sandi tidak disimpan polos, hash + garam berbeda per akun", async () => {
  const st = new MemStore(), acc = createLocalAccounts(st);
  await acc.register("a@x.id", "kata-sandi-sama-1");
  await acc.register("b@x.id", "kata-sandi-sama-1");
  const raw = st.getItem("ergo.accounts.v1");
  assert.ok(!raw.includes("kata-sandi-sama-1"));
  const j = JSON.parse(raw);
  assert.notEqual(j["a@x.id"].hash, j["b@x.id"].hash);
  assert.notEqual(j["a@x.id"].salt, j["b@x.id"].salt);
  assert.ok(j["a@x.id"].iter >= 210000);
});

test("akun lokal: pembatas percobaan gagal beruntun", async () => {
  const acc = createLocalAccounts(new MemStore());
  await acc.register("c@x.id", "kata-sandi-panjang");
  for (let i = 0; i < 8; i++) await assert.rejects(acc.login("c@x.id", "salah-salah-salah"), (e) => e.status === 401);
  await assert.rejects(acc.login("c@x.id", "kata-sandi-panjang"), (e) => e.status === 429);
});

test("akun lokal: hapus akun butuh kata sandi benar", async () => {
  const acc = createLocalAccounts(new MemStore());
  await acc.register("d@x.id", "kata-sandi-panjang");
  await assert.rejects(acc.remove("d@x.id", "salah-salah-salah"), (e) => e.status === 403);
  assert.ok(acc.exists("d@x.id"));
  await acc.remove("d@x.id", "kata-sandi-panjang");
  assert.ok(!acc.exists("d@x.id"));
});

test("belum masuk: tidak ada yang tersimpan", () => {
  reset();
  assert.equal(store.saveResult(rec("x1")), false);
  assert.deepEqual(store.listHistory(), []);
});

test("tamu: data hanya di sessionStorage, tidak pernah di localStorage", async () => {
  reset();
  auth.continueAsGuest();
  assert.ok(auth.isGuest() && auth.isAuthed());
  assert.equal(store.saveResult(rec("g1")), true);
  assert.equal(store.listHistory().length, 1);
  assert.ok(sessionStorage.keys().some((k) => k.includes("guest")));
  assert.ok(!localStorage.keys().some((k) => k.includes("history")), "tidak boleh ada riwayat di localStorage");
  auth.logout();                                   // mengakhiri mode tamu membuang data sementara
  assert.equal(store.guestHistory().length, 0);
  assert.ok(!auth.isAuthed());
});

test("tamu: data lebih tua dari batas dibuang saat aplikasi dibuka", () => {
  reset();
  auth.continueAsGuest();
  store.saveResult(rec("old", { createdAt: new Date(Date.now() - 13 * 3600e3).toISOString() }));
  store.saveResult(rec("new"));
  auth.restoreAuth();
  assert.deepEqual(store.listHistory().map((r) => r.id), ["new"]);
});

test("pengguna: riwayat tersimpan per akun dan terpisah antar-akun", async () => {
  reset();
  await auth.register("e1@x.id", "kata-sandi-panjang", "local");
  store.saveResult(rec("r-e1"));
  auth.logout();
  await auth.register("e2@x.id", "kata-sandi-panjang", "local");
  assert.deepEqual(store.listHistory(), [], "akun kedua tidak boleh melihat data akun pertama");
  store.saveResult(rec("r-e2"));
  auth.logout();
  await auth.login("e1@x.id", "kata-sandi-panjang", "local");
  assert.deepEqual(store.listHistory().map((r) => r.id), ["r-e1"], "data akun pertama tetap ada setelah keluar-masuk");
});

test("pemulihan sesi: akun tetap masuk setelah aplikasi dibuka ulang", async () => {
  reset();
  await auth.register("f@x.id", "kata-sandi-panjang", "local");
  store.saveResult(rec("keep"));
  store.setOwner({ kind: "none" });                // simulasi proses baru: pemilik hilang dari memori
  auth.restoreAuth();
  assert.ok(auth.isUser());
  assert.deepEqual(store.listHistory().map((r) => r.id), ["keep"]);
});

test("tamu lalu masuk: data sementara dapat dipindahkan ke akun", async () => {
  reset();
  auth.continueAsGuest();
  store.saveResult(rec("tmp1")); store.saveResult(rec("tmp2"));
  auth.showGate("#/hasil/baru");
  assert.ok(!auth.isAuthed());
  assert.equal(auth.takeReturnTo(), "#/hasil/baru");
  const r = await auth.register("g@x.id", "kata-sandi-panjang", "local");
  assert.equal(r.guestData, 2);
  assert.equal(auth.adoptGuest(), 2);
  assert.deepEqual(store.listHistory().map((x) => x.id).sort(), ["tmp1", "tmp2"]);
  assert.equal(store.guestHistory().length, 0);
});

test("riwayat lama (v1) dipindahkan sekali ke akun pertama", async () => {
  reset();
  localStorage.setItem("ergo.history.v1", JSON.stringify([rec("lama1"), rec("lama2")]));
  const r = await auth.register("h@x.id", "kata-sandi-panjang", "local");
  assert.equal(r.moved, 2);
  assert.equal(localStorage.getItem("ergo.history.v1"), null);
  assert.equal(store.listHistory().length, 2);
});

test("hapus akun menghapus riwayat akun itu", async () => {
  reset();
  await auth.register("i@x.id", "kata-sandi-panjang", "local");
  store.saveResult(rec("z"));
  await assert.rejects(auth.deleteAccount("salah-salah-salah"), (e) => e.status === 403);
  assert.ok(auth.isUser());
  await auth.deleteAccount("kata-sandi-panjang");
  assert.ok(!auth.isAuthed());
  assert.ok(!localStorage.keys().some((k) => k.startsWith("ergo.history.v2.")));
  await assert.rejects(auth.login("i@x.id", "kata-sandi-panjang", "local"), (e) => e.status === 401);
});

test("tanpa server: deteksi backend jatuh ke akun lokal", async () => {
  auth.resetBackendCache();
  assert.equal(await auth.detectBackend(true), "local");
});
