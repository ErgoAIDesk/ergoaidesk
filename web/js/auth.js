// Status masuk. Tiga keadaan: belum masuk (gerbang login), tamu (data sementara), pengguna (data tersimpan).
// Dua backend akun: "cloud" (API FastAPI bila tersedia) dan "local" (akun di perangkat, tanpa server).
import { api } from "./api.js";
import { createLocalAccounts, LocalAuthError, validateCredentials, normEmail } from "./auth-local.js";
import { GUEST_TTL_MS } from "./config.js";
import { setOwner, setToken, getToken, setSettings, clearGuestData, purgeGuestOlderThan, guestHistory, adoptGuestData, claimLegacyHistory } from "./store.js";

const SESSION_KEY = "ergo.auth.v1";        // localStorage: {backend, id, email}
const GUEST_FLAG = "ergo.guest.v1";        // sessionStorage: tanda mode tamu aktif
let state = { kind: "none" };              // none | guest | user{backend,id,email}
let backendCache = null;
const subs = new Set();

const ls = () => { try { return localStorage; } catch { return null; } };
const ss = () => { try { return sessionStorage; } catch { return null; } };
const accounts = () => createLocalAccounts(ls() ?? { getItem: () => null, setItem: () => { throw new Error("blocked"); } });
const emit = (reason) => subs.forEach((f) => { try { f(state, reason); } catch { /* abaikan */ } });
function apply(next, reason = "change") {
  state = next;
  setOwner(next.kind === "user" ? { kind: "user", id: `${next.backend === "cloud" ? "c" : "l"}-${next.id}` } : next.kind === "guest" ? { kind: "guest" } : { kind: "none" });
  emit(reason);
}

export const getAuth = () => state;
export const isUser = () => state.kind === "user";
export const isGuest = () => state.kind === "guest";
export const isAuthed = () => state.kind !== "none";
export const onAuthChange = (f) => { subs.add(f); return () => subs.delete(f); };
export const hasGuestData = () => guestHistory().length > 0;

/** Pulihkan sesi dari penyimpanan saat aplikasi dibuka. */
export function restoreAuth() {
  purgeGuestOlderThan(GUEST_TTL_MS);
  let saved = null;
  try { saved = JSON.parse(ls()?.getItem(SESSION_KEY) || "null"); } catch { /* abaikan */ }
  if (saved?.id && saved?.email && (saved.backend === "local" || (saved.backend === "cloud" && getToken()))) {
    apply({ kind: "user", backend: saved.backend, id: saved.id, email: saved.email });
    if (saved.backend === "cloud") api.me().catch((e) => { if (e.status === 401) logout(); });   // token kedaluwarsa -> kembali ke gerbang
  } else if (ss()?.getItem(GUEST_FLAG) === "1") apply({ kind: "guest" });
  else apply({ kind: "none" });
  return state;
}

/** Cek apakah ada backend akun (server) yang dapat dijangkau. Hasil di-cache selama sesi. */
export async function detectBackend(force = false) {
  if (backendCache && !force) return backendCache;
  try { const r = await api.health(); backendCache = r?.status === "ok" ? "cloud" : "local"; } catch { backendCache = "local"; }
  return backendCache;
}
export const resetBackendCache = () => { backendCache = null; };

async function finishLogin(next) {
  ss()?.removeItem(GUEST_FLAG);
  try { ls()?.setItem(SESSION_KEY, JSON.stringify({ backend: next.backend, id: next.id, email: next.email })); } catch { /* abaikan */ }
  apply({ kind: "user", ...next });
  const moved = claimLegacyHistory();
  return { moved, guestData: guestHistory().length };
}

export async function register(email, password, backend) {
  backend ??= await detectBackend();
  if (backend === "cloud") {
    validateCredentials(email, password, { forRegister: true });
    const r = await api.register(normEmail(email), password);
    setToken(r.access_token);
    const me = await api.me();
    setSettings({ saveCloud: true });
    return finishLogin({ backend: "cloud", id: me.id, email: me.email });
  }
  const u = await accounts().register(email, password);
  return finishLogin({ backend: "local", id: u.id, email: u.email });
}

export async function login(email, password, backend) {
  backend ??= await detectBackend();
  if (backend === "cloud") {
    validateCredentials(email, password);
    const r = await api.login(normEmail(email), password);
    setToken(r.access_token);
    const me = await api.me();
    setSettings({ saveCloud: true });
    return finishLogin({ backend: "cloud", id: me.id, email: me.email });
  }
  const u = await accounts().login(email, password);
  return finishLogin({ backend: "local", id: u.id, email: u.email });
}

export function continueAsGuest() {
  try { ss()?.setItem(GUEST_FLAG, "1"); } catch { /* abaikan */ }
  apply({ kind: "guest" });
}
/** Buka kembali gerbang login tanpa menghapus data tamu (untuk "Masuk untuk menyimpan"). */
let returnTo = null;
export function showGate(hash) { returnTo = hash || null; ss()?.removeItem(GUEST_FLAG); apply({ kind: "none" }, "gate"); }
export const takeReturnTo = () => { const r = returnTo; returnTo = null; return r; };

/** Keluar. Data tamu dihapus; data akun tetap tersimpan di perangkat untuk akun tersebut. */
export function logout() {
  const wasGuest = state.kind === "guest";
  if (wasGuest) clearGuestData();
  setToken(null);
  setSettings({ saveCloud: false });
  try { ls()?.removeItem(SESSION_KEY); ss()?.removeItem(GUEST_FLAG); } catch { /* abaikan */ }
  returnTo = null;
  apply({ kind: "none" }, "logout");
}

export async function deleteAccount(password) {
  if (state.kind !== "user") throw new LocalAuthError("Anda belum masuk.", 401);
  if (state.backend === "cloud") await api.deleteAccount(password);
  else await accounts().remove(state.email, password);
  try { ls()?.removeItem(`ergo.history.v2.${state.backend === "cloud" ? "c" : "l"}-${state.id}`); } catch { /* abaikan */ }
  logout();
}

export const adoptGuest = () => adoptGuestData();
export const discardGuest = () => clearGuestData();
