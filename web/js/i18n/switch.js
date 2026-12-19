// Ganti bahasa dan simpan pilihannya di pengaturan perangkat.
import { getLang, setLang } from "./index.js";
import { setSettings } from "../store.js";

export function changeLang(l) {
  if (l === getLang()) return;
  setSettings({ lang: l }); setLang(l);
}
