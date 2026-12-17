// Shell aplikasi: router hash, navigasi utama, persetujuan privasi, tema, bahasa.
import { h, icon, modal, toast } from "./ui/dom.js";
import { t, setLang } from "./i18n/index.js";
import { getSettings, getConsent, giveConsent } from "./store.js";
import { HomeView, HistoryView, EducationView, ProfileView, PrivacyView } from "./ui/pages.js";
import { AnalysisView } from "./ui/analysis-view.js";
import { ResultView } from "./ui/result-view.js";
import { SessionView } from "./ui/session-view.js";

let pending = null, pendingSession = null, current = null;
const mainEl = document.getElementById("main");
const navEl = document.getElementById("nav");

const NAV = [["#/", "nav.home", "home"], ["#/analisis", "nav.analysis", "camera"], ["#/riwayat", "nav.history", "history"], ["#/edukasi", "nav.education", "book"], ["#/profil", "nav.profile", "user"]];

export const app = {
  navigate: (hash) => { if (location.hash === hash) route(); else location.hash = hash; },
  setPending: (r) => { pending = r; },
  getPending: () => pending,
  setPendingSession: (s) => { pendingSession = s; },
  getPendingSession: () => pendingSession,
  clearPendingIfSaved: (id) => { if (pending?.id === id) pending = { ...pending }; },
  rerender: () => { renderShell(); route(); },
  applyTheme,
  ensureConsent
};

function applyTheme() {
  const th = getSettings().theme;
  if (th === "system") document.documentElement.removeAttribute("data-theme"); else document.documentElement.dataset.theme = th;
}

function ensureConsent() {
  if (getConsent()) return Promise.resolve(true);
  return new Promise((resolve) => {
    const cb = h("input", { type: "checkbox", id: "consent-cb", "data-autofocus": true });
    let done = false;
    const agree = h("button", { class: "btn primary", type: "button", disabled: true, onclick: () => { done = true; giveConsent(); close(); resolve(true); } }, t("btn.agree"));
    cb.addEventListener("change", () => { agree.disabled = !cb.checked; });
    const close = modal({ title: "Sebelum mulai: tujuan, privasi, dan batasan",
      onClose: () => { if (!done) { done = true; resolve(false); } },
      body: h("div", { class: "consent" },
        h("p", {}, h("strong", {}, "Tujuan. "), "Memperkirakan sudut tubuh dan posisi duduk Anda untuk skrining awal pengaturan workstation."),
        h("p", {}, h("strong", {}, "Privasi. "), t("privacy.short")),
        h("p", {}, h("strong", {}, "Batasan. "), t("disclaimer")),
        h("p", {}, h("a", { href: "#/privasi", target: "_blank", rel: "noopener" }, "Baca pemberitahuan privasi lengkap")),
        h("label", { class: "toggle" }, cb, h("span", {}, "Saya telah membaca pemberitahuan privasi dan setuju gambar saya diproses di perangkat ini untuk analisis."))),
      actions: [h("button", { class: "btn", type: "button", onclick: () => close() }, t("btn.cancel")), agree] });
  });
}

function renderShell() {
  navEl.replaceChildren(...NAV.map(([href, key, ic]) => h("a", { href, class: "nav-item", "data-href": href }, icon(ic, 22), h("span", {}, t(key)))));
  document.getElementById("brand-tag").textContent = t("app.tagline");
}

const ROUTES = [
  [/^#\/?$|^$/, () => HomeView(app), "Beranda"],
  [/^#\/analisis$/, () => AnalysisView(app), "Analisis"],
  [/^#\/hasil\/([\w-]+)$/, (m) => ResultView(app, m[1]), "Hasil"],
  [/^#\/sesi\/([\w-]+)$/, (m) => SessionView(app, m[1]), "Sesi"],
  [/^#\/riwayat$/, () => HistoryView(app), "Riwayat"],
  [/^#\/edukasi$/, () => EducationView(app), "Edukasi"],
  [/^#\/profil$/, () => ProfileView(app), "Profil"],
  [/^#\/privasi$/, () => PrivacyView(app), "Privasi"]
];

function route() {
  current?.destroy?.(); current = null;
  document.getElementById("toast")?.classList.remove("show");
  const hash = location.hash || "#/";
  const hit = ROUTES.find(([re]) => re.test(hash));
  mainEl.replaceChildren();
  if (!hit) { mainEl.append(h("div", { class: "card empty" }, h("h1", {}, "Halaman tidak ditemukan"), h("a", { class: "btn primary", href: "#/" }, "Kembali ke beranda"))); document.title = "Tidak ditemukan · Ergo AI Desk"; return; }
  try {
    current = hit[1](hash.match(hit[0]));
    mainEl.append(current.el);
  } catch (e) {
    console.error(e);
    mainEl.append(h("div", { class: "card empty" }, h("h1", {}, "Terjadi kesalahan"), h("p", {}, "Halaman gagal ditampilkan. Muat ulang aplikasi."), h("pre", { class: "small" }, String(e.message))));
  }
  document.title = `${hit[2]} · Ergo AI Desk`;
  const base = hash.startsWith("#/hasil") || hash.startsWith("#/sesi") ? "#/analisis" : hash === "" ? "#/" : hash;
  navEl.querySelectorAll(".nav-item").forEach((a) => { const on = a.dataset.href === base; a.classList.toggle("active", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  window.scrollTo(0, 0);
  mainEl.focus({ preventScroll: true });
}

window.addEventListener("hashchange", route);
window.addEventListener("error", (e) => console.error("Galat tak tertangani:", e.message));
setLang(getSettings().lang);
applyTheme();
renderShell();
route();

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost") && !location.search.includes("nosw")) {
  // Pembaruan otomatis: periksa versi baru saat aplikasi dibuka/kembali ke depan; bila service worker baru mengambil alih,
  // muat ulang sekali pada layar yang aman (bukan saat analisis/hasil sedang terbuka, agar pekerjaan tidak hilang).
  const hadController = !!navigator.serviceWorker.controller;
  let updateReady = false;
  const safeRoute = () => !/^#\/(analisis|hasil|sesi)/.test(location.hash);
  const applyUpdate = () => { if (updateReady && safeRoute()) location.reload(); };
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || updateReady) return;
    updateReady = true;
    if (safeRoute()) location.reload(); else toast("Versi baru siap. Akan dimuat saat Anda berpindah halaman.", "info");
  });
  window.addEventListener("hashchange", applyUpdate);
  navigator.serviceWorker.register("./sw.js").then((reg) => {
    const check = () => reg.update().catch(() => {});
    document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
    setInterval(check, 30 * 60 * 1000);
  }).catch(() => { /* PWA opsional */ });
}
