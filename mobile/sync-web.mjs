// Menyiapkan ./www untuk Capacitor.
//   Mode default ("jarak jauh"): APK memuat https://ergoaidesk.github.io/ergoaidesk/ (lihat server.url di capacitor.config.json),
//   sehingga perbaikan pada ../web sampai ke aplikasi otomatis setelah GitHub Pages terbit. www hanya berisi halaman cadangan offline.html.
//   Mode --bundle: menyalin seluruh ../web (tanpa sw.js) agar aplikasi berjalan dari berkas lokal. Untuk memakainya, hapus
//   "url", "allowNavigation", dan "errorPath" dari bagian "server" pada capacitor.config.json.
import { cpSync, rmSync, mkdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const here = dirname(fileURLToPath(import.meta.url));
const bundle = process.argv.includes("--bundle");
const dst = join(here, "www");
rmSync(dst, { recursive: true, force: true }); mkdirSync(dst, { recursive: true });
if (bundle) {
  const src = join(here, "..", "web");
  if (!existsSync(src)) { console.error("Folder ../web tidak ditemukan."); process.exit(1); }
  cpSync(src, dst, { recursive: true, filter: (p) => !p.endsWith("sw.js") });
  console.log("Mode bundle: ../web disalin ke", dst, "(sw.js dilewati)");
} else {
  cpSync(join(here, "fallback"), dst, { recursive: true });
  console.log("Mode jarak jauh: hanya halaman cadangan disalin ke", dst);
}
