import id from "./id.js";
import en from "./en.js";
const DICTS = { id, en };
let lang = "id";
export const setLang = (l) => { lang = DICTS[l] ? l : "id"; document.documentElement.lang = lang; };
export const getLang = () => lang;
export const t = (key) => DICTS[lang][key] ?? id[key] ?? key;
export const LANGS = [["id", "Bahasa Indonesia"], ["en", "English (sebagian)"]];
