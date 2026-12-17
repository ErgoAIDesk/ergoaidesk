// Penyimpanan lokal (localStorage). Tidak menyimpan gambar/video: hanya angka hasil dan titik kerangka.
const K = { settings: "ergo.settings.v1", history: "ergo.history.v1", consent: "ergo.consent.v1", token: "ergo.token.v1" };
export const CONSENT_VERSION = "2026-12";

const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const mem = { token: null };

export const defaultSettings = { lang: "id", theme: "system", saveLocal: true, saveCloud: false, apiBase: "", complexity: 1 };
export const getSettings = () => ({ ...defaultSettings, ...read(K.settings, {}) });
export const setSettings = (patch) => { const s = { ...getSettings(), ...patch }; write(K.settings, s); return s; };

export const getConsent = () => { const c = read(K.consent, null); return c && c.version === CONSENT_VERSION ? c : null; };
export const giveConsent = () => write(K.consent, { version: CONSENT_VERSION, at: new Date().toISOString() });
export const revokeConsent = () => { try { localStorage.removeItem(K.consent); } catch { /* abaikan */ } };

export const getToken = () => mem.token ?? read(K.token, null);
export const setToken = (t) => { mem.token = t; if (t) write(K.token, t); else { try { localStorage.removeItem(K.token); } catch { /* abaikan */ } } };

export const listHistory = () => read(K.history, []).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
export function saveResult(res) {
  const all = read(K.history, []).filter((r) => r.id !== res.id);
  all.push(res);
  return write(K.history, all.slice(-200));
}
export const getResult = (id) => read(K.history, []).find((r) => r.id === id) ?? null;
export const deleteResult = (id) => write(K.history, read(K.history, []).filter((r) => r.id !== id));
export const clearHistory = () => write(K.history, []);

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
