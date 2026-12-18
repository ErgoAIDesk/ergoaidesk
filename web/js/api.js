// Klien API backend. Backend bersifat opsional: tanpa akun, semua fitur analisis tetap berjalan di perangkat.
import { getSettings, getToken } from "./store.js";
import { DEFAULT_API_BASE } from "./config.js";

export class ApiError extends Error {
  constructor(message, status, detail) { super(message); this.status = status; this.detail = detail; }
}

const base = () => (getSettings().apiBase || DEFAULT_API_BASE || "").replace(/\/$/, "");

async function req(method, path, body, { raw = false, timeout = 0 } = {}) {
  const headers = { Accept: "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let res;
  const ctl = timeout ? new AbortController() : null, timer = timeout ? setTimeout(() => ctl.abort(), timeout) : null;
  try {
    res = await fetch(`${base()}/api/v1${path}`, { method, headers, signal: ctl?.signal, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError("Tidak dapat terhubung ke server. Periksa koneksi atau alamat server di Profil.", 0);
  }
  finally { if (timer) clearTimeout(timer); }
  if (!res.ok) {
    let detail = null; try { detail = await res.json(); } catch { /* abaikan */ }
    const msg = typeof detail?.detail === "string" ? detail.detail : detail?.detail?.[0]?.msg || `Permintaan gagal (${res.status}).`;
    throw new ApiError(msg, res.status, detail);
  }
  if (raw) return res;
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  health: () => req("GET", "/health", undefined, { timeout: 4000 }),
  register: (email, password) => req("POST", "/auth/register", { email, password }),
  login: (email, password) => req("POST", "/auth/login", { email, password }),
  me: () => req("GET", "/me"),
  updateMe: (patch) => req("PATCH", "/me", patch),
  deleteAccount: (password) => req("DELETE", "/me", { password }),
  createSession: (payload) => req("POST", "/sessions", payload),
  listSessions: () => req("GET", "/sessions?limit=100"),
  getSession: (id) => req("GET", `/sessions/${id}`),
  deleteSession: (id) => req("DELETE", `/sessions/${id}`),
  async downloadReport(id) {
    const res = await req("GET", `/sessions/${id}/report.pdf`, undefined, { raw: true });
    return res.blob();
  }
};
