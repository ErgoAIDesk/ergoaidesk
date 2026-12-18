// Akun di perangkat (tanpa server). Kata sandi di-hash dengan PBKDF2-SHA256 (WebCrypto) + garam acak.
// BATASAN: data tetap berada di perangkat; siapa pun yang menguasai perangkat dapat membaca penyimpanan peramban.
// Akun ini memisahkan data antar-pengguna di aplikasi, bukan enkripsi. Tidak ada pemulihan kata sandi.
import { MIN_PASSWORD } from "./config.js";

export class LocalAuthError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }

const KEY = "ergo.accounts.v1";
const ITER = 210000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const enc = new TextEncoder();
const toB64 = (buf) => { let s = ""; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s); };
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const normEmail = (e) => String(e ?? "").trim().toLowerCase();

async function derive(cr, password, salt, iter) {
  const key = await cr.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return cr.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256);
}
function same(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }

export function validateCredentials(email, password, { forRegister = false } = {}) {
  if (!EMAIL_RE.test(normEmail(email))) throw new LocalAuthError("Masukkan alamat email yang valid.");
  if (forRegister && String(password ?? "").length < MIN_PASSWORD) throw new LocalAuthError(`Kata sandi minimal ${MIN_PASSWORD} karakter.`);
  if (!password) throw new LocalAuthError("Kata sandi wajib diisi.");
}

export function createLocalAccounts(storage, cr = globalThis.crypto) {
  const read = () => { try { return JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { return {}; } };
  const write = (v) => { try { storage.setItem(KEY, JSON.stringify(v)); } catch { throw new LocalAuthError("Penyimpanan peramban penuh atau diblokir.", 507); } };
  const fails = new Map();   // pembatas percobaan (memori; hanya memperlambat tebakan lewat antarmuka, bukan pertahanan terhadap pemilik perangkat)
  const blocked = (k) => { const q = (fails.get(k) || []).filter((t) => Date.now() - t < 15 * 60 * 1000); fails.set(k, q); return q.length >= 8; };

  return {
    count: () => Object.keys(read()).length,
    exists: (email) => !!read()[normEmail(email)],
    async register(email, password) {
      validateCredentials(email, password, { forRegister: true });
      const all = read(), em = normEmail(email);
      if (all[em]) throw new LocalAuthError("Email ini sudah terdaftar di perangkat ini. Silakan masuk.", 409);
      const salt = cr.getRandomValues(new Uint8Array(16));
      const hash = new Uint8Array(await derive(cr, password, salt, ITER));
      const id = cr.randomUUID ? cr.randomUUID() : `${Date.now()}${Math.random().toString(16).slice(2)}`;
      all[em] = { id, email: em, salt: toB64(salt), hash: toB64(hash), iter: ITER, createdAt: new Date().toISOString() };
      write(all);
      return { id, email: em };
    },
    async login(email, password) {
      validateCredentials(email, password);
      const em = normEmail(email);
      if (blocked(em)) throw new LocalAuthError("Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi.", 429);
      const acc = read()[em];
      const salt = acc ? fromB64(acc.salt) : cr.getRandomValues(new Uint8Array(16));   // waktu serupa walau akun tidak ada
      const calc = new Uint8Array(await derive(cr, password, salt, acc?.iter ?? ITER));
      if (!acc || !same(calc, fromB64(acc.hash))) { fails.set(em, [...(fails.get(em) || []), Date.now()]); throw new LocalAuthError("Email atau kata sandi salah.", 401); }
      fails.delete(em);
      return { id: acc.id, email: acc.email };
    },
    async remove(email, password) {
      const u = await this.login(email, password).catch((e) => { throw e.status === 401 ? new LocalAuthError("Kata sandi salah. Akun tidak dihapus.", 403) : e; });
      const all = read(); delete all[normEmail(email)]; write(all);
      return u;
    }
  };
}
