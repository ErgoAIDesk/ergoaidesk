// Penyimpanan lokal. Tidak menyimpan gambar/video: hanya angka hasil dan titik kerangka.
// Riwayat dipisah per pemilik: akun -> localStorage (permanen di perangkat), tamu -> sessionStorage (sementara),
// belum masuk -> tidak ada penyimpanan.
const K = { settings: "ergo.settings.v1", history: "ergo.history.v1", consent: "ergo.consent.v1", token: "ergo.token.v1", guest: "ergo.guest.history" };
export const CONSENT_VERSION = "2026-12";
export const LEGACY_HISTORY_KEY = K.history;

// Penyimpanan dapat diganti saat pengujian. Akses ke localStorage/sessionStorage dibungkus agar aman bila diblokir.
const be = { local: null, session: null };
const ls = () => { try { return be.local ?? localStorage; } catch { return null; } };
const ss = () => { try { return be.session ?? sessionStorage; } catch { return null; } };
export const _setBackends = (b) => { be.local = b.local ?? null; be.session = b.session ?? null; };

const rd = (st, k, d) => { try { const v = st?.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const wr = (st, k, v) => { try { if (!st) return false; st.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const rm = (st, k) => { try { st?.removeItem(k); } catch { /* abaikan */ } };
const read = (k, d) => rd(ls(), k, d);
const write = (k, v) => wr(ls(), k, v);
const mem = { token: null };

export const defaultSettings = { lang: "id", theme: "system", saveLocal: true, saveCloud: false, apiBase: "", complexity: 1 };
export const getSettings = () => ({ ...defaultSettings, ...read(K.settings, {}) });
export const setSettings = (patch) => { const s = { ...getSettings(), ...patch }; write(K.settings, s); return s; };

export const getConsent = () => { const c = read(K.consent, null); return c && c.version === CONSENT_VERSION ? c : null; };
export const giveConsent = () => write(K.consent, { version: CONSENT_VERSION, at: new Date().toISOString() });
export const revokeConsent = () => rm(ls(), K.consent);

export const getToken = () => mem.token ?? read(K.token, null);
export const setToken = (t) => { mem.token = t; if (t) write(K.token, t); else rm(ls(), K.token); };

/* ---- pemilik data ---- */
let owner = { kind: "none" };                        // none | guest | user{id}
export const setOwner = (o) => { owner = o?.kind ? o : { kind: "none" }; };
export const getOwner = () => owner;
const target = () => owner.kind === "user" ? [ls(), `ergo.history.v2.${owner.id}`] : owner.kind === "guest" ? [ss(), K.guest] : [null, null];
const histOf = () => { const [st, k] = target(); return st ? rd(st, k, []) : []; };
const putHist = (a) => { const [st, k] = target(); return st ? wr(st, k, a) : false; };

export const listHistory = () => histOf().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
export function saveResult(res) {
  const all = histOf().filter((r) => r.id !== res.id);
  all.push(res);
  return putHist(all.slice(-200));
}
export const getResult = (id) => histOf().find((r) => r.id === id) ?? null;
export const deleteResult = (id) => putHist(histOf().filter((r) => r.id !== id));
export const clearHistory = () => putHist([]);

/* ---- data tamu (sementara) dan data lama ---- */
export const guestHistory = () => rd(ss(), K.guest, []);
export const clearGuestData = () => rm(ss(), K.guest);
export const purgeGuestOlderThan = (ms) => {
  const all = guestHistory(), keep = all.filter((r) => Date.now() - Date.parse(r.createdAt || 0) < ms);
  if (keep.length !== all.length) { if (keep.length) wr(ss(), K.guest, keep); else clearGuestData(); }
  return all.length - keep.length;
};
/** Salin data tamu ke pemilik akun yang sedang aktif. Mengembalikan jumlah yang dipindahkan. */
export function adoptGuestData() {
  const g = guestHistory();
  if (!g.length || owner.kind !== "user") return 0;
  const mine = histOf(), ids = new Set(mine.map((r) => r.id));
  const merged = [...mine, ...g.filter((r) => !ids.has(r.id))];
  if (!putHist(merged.slice(-200))) return 0;
  clearGuestData();
  return g.length;
}
/** Riwayat v1 (sebelum ada akun) dipindahkan sekali ke akun pertama yang masuk di perangkat ini. */
export function claimLegacyHistory() {
  if (owner.kind !== "user") return 0;
  const old = read(K.history, null);
  if (!Array.isArray(old) || !old.length) { rm(ls(), K.history); return 0; }
  const mine = histOf(), ids = new Set(mine.map((r) => r.id));
  if (!putHist([...mine, ...old.filter((r) => !ids.has(r.id))].slice(-200))) return 0;
  rm(ls(), K.history);
  return old.length;
}

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
