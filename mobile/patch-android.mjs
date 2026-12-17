// Menambahkan izin kamera ke AndroidManifest.xml hasil `npx cap add android` bila belum ada. Aman dijalankan berulang.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const f = join(dirname(fileURLToPath(import.meta.url)), "android", "app", "src", "main", "AndroidManifest.xml");
if (!existsSync(f)) { console.error("AndroidManifest.xml tidak ditemukan. Jalankan `npm run add:android` dahulu."); process.exit(1); }
let s = readFileSync(f, "utf8"), changed = false;
const add = (needle, line) => { if (!s.includes(needle)) { s = s.replace(/(\s*)<\/manifest>/, `\n    ${line}$1</manifest>`); changed = true; } };
add('android.permission.CAMERA"', '<uses-permission android:name="android.permission.CAMERA" />');
add('android.hardware.camera"', '<uses-feature android:name="android.hardware.camera" android:required="false" />');
if (changed) writeFileSync(f, s);
console.log(changed ? "Izin kamera ditambahkan." : "Izin kamera sudah ada.");
