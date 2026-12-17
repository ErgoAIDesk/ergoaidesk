// Menyalin ../web ke ./www (tanpa service worker; WebView memuat dari berkas lokal sehingga offline-ready).
import { cpSync, rmSync, mkdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "..", "web"), dst = join(here, "www");
if (!existsSync(src)) { console.error("Folder ../web tidak ditemukan."); process.exit(1); }
rmSync(dst, { recursive: true, force: true }); mkdirSync(dst, { recursive: true });
cpSync(src, dst, { recursive: true, filter: (p) => !p.endsWith("sw.js") });
console.log("Disalin ke", dst, "(sw.js dilewati)");
