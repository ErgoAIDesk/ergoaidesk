// Halaman: Beranda, Riwayat, Edukasi, Profil, Privasi.
import { h, icon, toast, modal, fmtDate } from "./dom.js";
import { t, LANGS, setLang } from "../i18n/index.js";
import { EDUCATION } from "../content/education.js";
import { THRESHOLDS, SOURCES } from "../analysis/thresholds.js";
import { listHistory, deleteResult, clearHistory, getSettings, setSettings, getToken, setToken, revokeConsent, getConsent, saveResult } from "../store.js";
import { api } from "../api.js";
import { Hero3D } from "./hero3d.js";

const mark = (s) => (s === "sesuai" ? "✓" : s === "perlu_diperhatikan" ? "!" : "?");

/* ------------------------------ Beranda ------------------------------ */
export function HomeView() {
  const steps = [
    ["1", "Pahami dan setujui", "Baca tujuan, privasi, dan batasan aplikasi sebelum kamera dipakai."],
    ["2", "Posisikan kamera", "Duduk seperti biasa, kamera dari samping, seluruh tubuh masuk bingkai."],
    ["3", "Lihat kerangka bergerak", "Titik tubuh dan sudut tampil langsung. Tahan posisi 3 detik untuk hasil."],
    ["4", "Baca hasil dan saran", "Status, alasan, tingkat keyakinan, dan saran penyesuaian yang praktis."]
  ];
  const analyzed = [
    ["Sudut siku, pinggul, lutut", "dari titik tubuh, perkiraan 2D"],
    ["Kemiringan badan, posisi kepala, lengan atas", "perkiraan dari tampak samping"],
    ["Pergelangan tangan dan telapak kaki", "perkiraan, deteksi tangan/kaki kurang andal"],
    ["Jarak monitor, tinggi layar, kontak punggung", "tidak diukur dari gambar; diisi pengguna"]
  ];
  const hero3d = Hero3D();
  const pills = [["Tanpa akun", "user"], ["Diproses di perangkat", "shield"], ["Real-time atau foto", "camera"]];
  const home = { el: h("section", { class: "view home" },
    h("div", { class: "hero-panel" },
      h("span", { class: "blob b1", "aria-hidden": "true" }), h("span", { class: "blob b2", "aria-hidden": "true" }), h("span", { class: "blob b3", "aria-hidden": "true" }),
      h("div", { class: "hero-text" },
        h("p", { class: "eyebrow" }, "Skrining awal ergonomi komputer"),
        h("h1", {}, "Lihat postur kerja Anda, langsung dari kamera."),
        h("p", { class: "lead" }, "Ergo AI Desk membaca titik tubuh Anda secara real-time atau dari foto, lalu menunjukkan sudut siku, lutut, punggung, dan kepala beserta saran penyesuaian."),
        h("div", { class: "controls" },
          h("a", { class: "btn cta lg", href: "#/analisis" }, icon("camera", 20), h("span", {}, t("btn.start"))),
          h("a", { class: "btn glass lg", href: "#/analisis" }, h("span", {}, t("btn.try")))),
        h("ul", { class: "pills" }, pills.map(([txt, ic]) => h("li", {}, icon(ic, 16), h("span", {}, txt))))),
      h("div", { class: "hero-3d" }, hero3d.el)),
    h("div", { class: "grid3" },
      h("div", { class: "card" }, icon("shield", 22), h("h2", { class: "h3" }, "Privasi lebih dulu"), h("p", {}, t("privacy.short")), h("a", { href: "#/privasi" }, "Baca pemberitahuan privasi")),
      h("div", { class: "card" }, icon("info", 22), h("h2", { class: "h3" }, "Jujur soal batas"), h("p", {}, "Hasil berstatus “sesuai”, “perlu diperhatikan”, atau “belum dapat dinilai”. Bila tidak terlihat jelas, aplikasi tidak mengarang angka.")),
      h("div", { class: "card" }, icon("book", 22), h("h2", { class: "h3" }, "Belajar sambil memperbaiki"), h("p", {}, "Pustaka edukasi singkat membedakan panduan umum dari yang benar-benar terukur."), h("a", { href: "#/edukasi" }, "Buka edukasi"))),
    h("div", { class: "card" }, h("h2", { class: "h3" }, "Cara kerja"), h("ol", { class: "steps" }, steps.map(([n, a, b]) => h("li", {}, h("span", { class: "step-n", "aria-hidden": "true" }, n), h("div", {}, h("strong", {}, a), h("p", { class: "muted" }, b)))))),
    h("div", { class: "card" }, h("h2", { class: "h3" }, "Yang dianalisis dan seberapa dapat dipercaya"), h("ul", { class: "analyzed" }, analyzed.map(([a, b]) => h("li", {}, h("strong", {}, a), h("span", { class: "muted" }, ` — ${b}`))))),
    h("div", { class: "card warn-card" }, h("h2", { class: "h3" }, "Batasan analisis"), h("p", {}, t("disclaimer")))
  ), destroy() { hero3d.destroy(); io?.disconnect(); } };
  // animasi muncul saat digulir (tanpa JS atau dengan gerak dikurangi: langsung tampil)
  let io = null;
  const targets = [...home.el.querySelectorAll(".grid3 .card, .home > .card")];
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduce && typeof IntersectionObserver === "function") {
    targets.forEach((el, i) => { el.classList.add("reveal"); el.style.transitionDelay = `${(i % 3) * 80}ms`; });
    io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.12 });
    queueMicrotask(() => targets.forEach((el) => io.observe(el)));
  }
  return home;
}
/* ------------------------------ Riwayat ------------------------------ */
export function HistoryView(app) {
  const root = h("section", { class: "view history" });
  const selected = new Set();
  let serverItems = [];

  const render = () => {
    const local = listHistory();
    const all = [...local];
    for (const s of serverItems) if (!local.some((l) => l.serverId === s.id || l.id === s.client_id)) all.push({ id: `srv:${s.id}`, serverOnly: true, serverId: s.id, createdAt: s.created_at, isDemo: s.is_demo, overall: s.overall, source: s.source, view: s.view, metrics: s.metrics || [] });
    all.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    root.replaceChildren(
      h("header", { class: "view-head" }, h("h1", {}, "Riwayat analisis"), h("p", { class: "lead" }, "Bandingkan hasil dari waktu ke waktu. Pilih dua sesi untuk melihat perbedaannya.")),
      all.length === 0 ? h("div", { class: "card empty" }, icon("history", 28), h("h2", { class: "h3" }, "Belum ada sesi tersimpan"),
        h("p", {}, "Setelah analisis, tekan “Simpan hasil” untuk menyimpannya di perangkat ini. Foto tidak pernah disimpan."), h("a", { class: "btn primary", href: "#/analisis" }, "Mulai analisis")) : null,
      all.length ? h("div", { class: "controls" },
        h("button", { class: "btn primary", type: "button", disabled: selected.size !== 2, onclick: () => compare(all) }, icon("compare", 18), h("span", {}, selected.size === 2 ? "Bandingkan 2 sesi" : `Pilih 2 sesi (${selected.size}/2)`)),
        h("button", { class: "btn danger ghost", type: "button", onclick: onClear }, icon("trash", 18), h("span", {}, "Hapus semua riwayat di perangkat"))) : null,
      h("ul", { class: "hlist" }, all.map((r) => h("li", { class: "hitem" },
        r.kind === "session" ? h("span", { class: "check", "aria-hidden": "true" }) : h("label", { class: "check" }, h("input", { type: "checkbox", checked: selected.has(r.id), "aria-label": `Pilih sesi ${fmtDate(r.createdAt)}`,
          onchange: (e) => { if (e.target.checked) { if (selected.size >= 2) { e.target.checked = false; toast("Maksimal dua sesi."); return; } selected.add(r.id); } else selected.delete(r.id); render(); } })),
        h("a", { class: "hmain", href: r.serverOnly ? "#/riwayat" : r.kind === "session" ? `#/sesi/${r.id}` : `#/hasil/${r.id}`, onclick: r.serverOnly ? (e) => { e.preventDefault(); openServer(r); } : null },
          h("strong", {}, fmtDate(r.createdAt)),
          h("span", { class: "muted small" }, `${r.source === "camera" ? "Kamera" : r.source === "upload" ? "Foto" : "Simulasi"}${r.serverOnly ? " · di akun" : r.serverId ? " · tersinkron" : " · di perangkat"}`),
          r.isDemo ? h("span", { class: "chip demo" }, "SIMULASI") : null,
          r.kind === "session" ? h("span", { class: "chip" }, `Sesi ${(r.groups?.lateral?.length ?? 0) + (r.groups?.superior?.length ?? 0)} foto: ${r.groups?.lateral?.length ?? 0} samping, ${r.groups?.superior?.length ?? 0} atas`)
            : h("span", { class: "chip" }, r.view === "superior" ? "Tampak atas" : "Tampak samping")),
        h("div", { class: "hchips" }, ["sesuai", "perlu_diperhatikan", "belum_dapat_dinilai"].map((s) => h("span", { class: `chip st-${s}`, title: t(`status.${s}`) }, `${mark(s)} ${r.overall?.[s] ?? 0}`))),
        h("button", { class: "btn ghost icon-only", type: "button", "aria-label": `Hapus sesi ${fmtDate(r.createdAt)}`, onclick: () => onDelete(r) }, icon("trash", 18)))))
    );
  };

  function onDelete(r) {
    const close = modal({ title: "Hapus sesi ini?", body: h("p", {}, "Sesi akan dihapus dan tidak dapat dikembalikan."), actions: [
      h("button", { class: "btn", type: "button", onclick: () => close() }, t("btn.cancel")),
      h("button", { class: "btn danger", type: "button", "data-autofocus": true, onclick: async () => {
        if (!r.serverOnly) deleteResult(r.id);
        if (r.serverId && getToken()) { try { await api.deleteSession(r.serverId); } catch (e) { toast(`Gagal menghapus di akun: ${e.message}`, "warn"); } }
        selected.delete(r.id); serverItems = serverItems.filter((s) => s.id !== r.serverId); close(); render();
      } }, "Hapus")] });
  }
  function onClear() {
    const close = modal({ title: "Hapus semua riwayat di perangkat?", body: h("p", {}, "Semua sesi yang tersimpan di perangkat ini akan dihapus. Data di akun (jika ada) tidak berubah."), actions: [
      h("button", { class: "btn", type: "button", onclick: () => close() }, t("btn.cancel")),
      h("button", { class: "btn danger", type: "button", "data-autofocus": true, onclick: () => { clearHistory(); selected.clear(); close(); render(); } }, "Hapus semua")] });
  }
  async function openServer(r) {
    try {
      const full = await api.getSession(r.serverId);
      const res = { id: full.client_id || `srv-${full.id}`, serverId: full.id, createdAt: full.created_at, source: full.source, isDemo: full.is_demo, view: full.view || "lateral", coverage: full.coverage || null, side: "left", frames: 0,
        frameSize: { w: 640, h: 480 }, model: { name: full.model_name, version: full.model_version, complexity: "-" }, thresholdsVersion: full.thresholds_version,
        quality: full.quality, manual: full.inputs, overall: full.overall, metrics: full.metrics, keypoints: full.keypoints || [] };
      saveResult(res); app.navigate(`#/hasil/${res.id}`);
    } catch (e) { toast(`Gagal membuka sesi: ${e.message}`, "error"); }
  }

  function compare(all) {
    const [a, b] = [...selected].map((id) => all.find((x) => x.id === id)).sort((x, y) => (x.createdAt < y.createdAt ? -1 : 1));
    if (!a?.metrics?.length || !b?.metrics?.length) return toast("Salah satu sesi tidak memiliki detail untuk dibandingkan. Buka sesi di akun dahulu.", "warn");
    const ids = [...new Set([...a.metrics.map((m) => m.id), ...b.metrics.map((m) => m.id)])];
    const get = (r, id) => r.metrics.find((m) => m.id === id);
    const cell = (m) => (m && m.value != null ? `${m.value}${m.unit ?? ""}` : "—");
    const rows = ids.map((id) => {
      const x = get(a, id), y = get(b, id);
      const num = typeof x?.value === "number" && typeof y?.value === "number";
      const d = num ? y.value - x.value : null;
      return h("tr", {}, h("th", { scope: "row" }, (y ?? x).label),
        h("td", {}, cell(x), x ? h("span", { class: `chip st-${x.status}` }, mark(x.status)) : null),
        h("td", {}, cell(y), y ? h("span", { class: `chip st-${y.status}` }, mark(y.status)) : null),
        h("td", {}, d == null ? "—" : `${d > 0 ? "+" : ""}${d}${y.unit ?? ""}`));
    });
    const close = modal({ title: "Perbandingan dua sesi", wide: true, body: h("div", { class: "table-wrap" }, h("table", { class: "ctable" },
      h("thead", {}, h("tr", {}, h("th", {}, "Aspek"), h("th", {}, fmtDate(a.createdAt)), h("th", {}, fmtDate(b.createdAt)), h("th", {}, "Selisih"))), h("tbody", {}, rows)),
      h("p", { class: "muted small" }, "Selisih hanya dihitung untuk nilai terukur. Perbedaan kecil dapat berasal dari sudut kamera dan pencahayaan, bukan perubahan postur.")),
      actions: [h("button", { class: "btn primary", type: "button", "data-autofocus": true, onclick: () => close() }, "Tutup")] });
  }

  render();
  if (getToken() && getSettings().saveCloud) api.listSessions().then((r) => { serverItems = r.items || []; render(); }).catch(() => {});
  return { el: root };
}

/* ------------------------------- Edukasi ------------------------------- */
export function EducationView() {
  const topics = ["Semua", ...new Set(EDUCATION.map((e) => e.topic))];
  let active = "Semua";
  const list = h("div", { class: "edu-list" });
  const chips = h("div", { class: "chips", role: "group", "aria-label": "Filter topik" });
  const render = () => {
    chips.replaceChildren(...topics.map((tp) => h("button", { type: "button", class: `chip btnchip${tp === active ? " on" : ""}`, "aria-pressed": String(tp === active), onclick: () => { active = tp; render(); } }, tp)));
    list.replaceChildren(...EDUCATION.filter((e) => active === "Semua" || e.topic === active).map((e) => h("details", { class: "card edu" },
      h("summary", {}, h("span", { class: "edu-title" }, e.title), h("span", { class: `chip ${e.kind}` }, e.kind === "terukur" ? "Terkait aspek terukur" : "Panduan umum")),
      e.body.map((p) => h("p", {}, p)),
      e.kind === "terukur" ? h("p", { class: "small muted" }, "Bagian terukur oleh aplikasi bersifat perkiraan dari gambar 2D. Bagian lain pada kartu ini adalah panduan umum.") : null,
      e.source ? h("p", { class: "small" }, "Sumber: ", h("a", { href: e.source.url, target: "_blank", rel: "noopener noreferrer" }, e.source.title)) : h("p", { class: "small muted" }, "Panduan penggunaan aplikasi; bukan klaim ilmiah."))));
  };
  render();
  return { el: h("section", { class: "view edu" },
    h("header", { class: "view-head" }, h("h1", {}, "Edukasi ergonomi"), h("p", { class: "lead" }, "Panduan singkat pengaturan workstation. Setiap kartu menyebut mana yang panduan umum dan mana yang terkait hasil ukur aplikasi.")),
    chips, list,
    h("div", { class: "card" }, h("h2", { class: "h3" }, "Rujukan"), h("ul", {}, SOURCES.map((s) => h("li", {}, h("a", { href: s.url, target: "_blank", rel: "noopener noreferrer" }, s.title), h("span", { class: "muted small" }, ` — ${s.note}`)))))) };
}

/* -------------------------------- Profil -------------------------------- */
export function ProfileView(app) {
  const root = h("section", { class: "view profile" });
  let me = null;

  const render = () => {
    const s = getSettings(), loggedIn = !!getToken();
    root.replaceChildren(
      h("header", { class: "view-head" }, h("h1", {}, "Profil dan pengaturan")),
      h("div", { class: "card" }, h("h2", { class: "h3" }, "Akun"), loggedIn ? accountBox() : authBox()),
      h("div", { class: "card" }, h("h2", { class: "h3" }, "Tampilan dan bahasa"),
        h("div", { class: "grid2" },
          sel("Bahasa", LANGS, s.lang, (v) => { setSettings({ lang: v }); setLang(v); app.rerender(); }),
          sel("Tema", [["system", "Ikuti perangkat"], ["light", "Terang"], ["dark", "Gelap"]], s.theme, (v) => { setSettings({ theme: v }); app.applyTheme(); render(); }),
          sel("Ketelitian model", [["0", "Ringan (lebih cepat)"], ["1", "Standar (lebih akurat)"]], String(s.complexity), (v) => { setSettings({ complexity: Number(v) }); render(); }))),
      h("div", { class: "card" }, h("h2", { class: "h3" }, "Pengaturan data"),
        toggle("Simpan hasil di perangkat ini", "Hanya angka hasil dan titik kerangka. Tanpa foto/video.", s.saveLocal, (v) => { setSettings({ saveLocal: v }); render(); }),
        toggle("Sinkronkan hasil ke akun saya", loggedIn ? "Hanya angka hasil. Bisa dihapus kapan saja." : "Masuk ke akun untuk memakai opsi ini.", s.saveCloud && loggedIn, (v) => { if (!getToken()) return toast("Masuk ke akun terlebih dahulu.", "warn"); setSettings({ saveCloud: v }); render(); }, !loggedIn),
        h("p", { class: "small muted" }, "Foto dan video tidak pernah diunggah atau dipakai untuk melatih model. Tidak ada opsi untuk itu pada versi ini."),
        h("div", { class: "controls" },
          h("button", { class: "btn ghost", type: "button", onclick: () => { revokeConsent(); toast("Persetujuan privasi dicabut. Anda akan diminta lagi sebelum analisis."); render(); } }, getConsent() ? "Cabut persetujuan privasi" : "Persetujuan belum diberikan"),
          h("a", { class: "btn ghost", href: "#/privasi" }, "Kebijakan privasi & penghapusan data"))),
      h("details", { class: "card" }, h("summary", {}, "Lanjutan: alamat server"), h("label", { class: "field" }, h("span", {}, "Alamat API (kosong = server yang sama)"),
        h("input", { type: "url", value: s.apiBase, placeholder: "https://api.contoh.id", onchange: (e) => { setSettings({ apiBase: e.target.value.trim() }); toast("Alamat server disimpan."); } }))),
      h("div", { class: "card" }, h("h2", { class: "h3" }, "Tentang"), h("p", { class: "small" }, `Ergo AI Desk 0.1.0 · ambang ${THRESHOLDS.version} (${THRESHOLDS.reviewStatus}). Pose: MediaPipe BlazePose, berjalan di peramban Anda.`))
    );
  };

  const sel = (label, opts, val, on) => h("label", { class: "field" }, h("span", {}, label), h("select", { onchange: (e) => on(e.target.value) }, opts.map(([v, l]) => h("option", { value: v, selected: v === val }, l))));
  const toggle = (label, hint, on, cb, disabled = false) => h("label", { class: "toggle" }, h("input", { type: "checkbox", role: "switch", checked: on, disabled, onchange: (e) => cb(e.target.checked) }), h("span", {}, h("strong", {}, label), h("small", { class: "muted" }, hint)));

  function authBox() {
    let mode = "login";
    const box = h("div", {});
    const draw = () => {
      const email = h("input", { type: "email", required: true, autocomplete: "email", id: "au-email" });
      const pass = h("input", { type: "password", required: true, minlength: mode === "register" ? 10 : 1, autocomplete: mode === "login" ? "current-password" : "new-password", id: "au-pass" });
      const err = h("p", { class: "form-err", role: "alert" });
      const form = h("form", { class: "form", novalidate: true, onsubmit: async (e) => {
        e.preventDefault(); err.textContent = "";
        if (!/^\S+@\S+\.\S+$/.test(email.value)) { err.textContent = "Masukkan alamat email yang valid."; email.focus(); return; }
        if (mode === "register" && pass.value.length < 10) { err.textContent = "Kata sandi minimal 10 karakter."; pass.focus(); return; }
        try {
          const r = mode === "login" ? await api.login(email.value.trim(), pass.value) : await api.register(email.value.trim(), pass.value);
          setToken(r.access_token); toast(mode === "login" ? "Berhasil masuk." : "Akun dibuat.", "ok"); render();
        } catch (ex) { err.textContent = ex.message; }
      } },
        h("label", { class: "field", for: "au-email" }, h("span", {}, "Email"), email),
        h("label", { class: "field", for: "au-pass" }, h("span", {}, "Kata sandi" + (mode === "register" ? " (min. 10 karakter)" : "")), pass), err,
        h("div", { class: "controls" }, h("button", { class: "btn primary", type: "submit" }, mode === "login" ? t("btn.login") : t("btn.register")),
          h("button", { class: "btn ghost", type: "button", onclick: () => { mode = mode === "login" ? "register" : "login"; draw(); } }, mode === "login" ? "Belum punya akun? Daftar" : "Sudah punya akun? Masuk")));
      box.replaceChildren(h("p", { class: "muted" }, "Akun bersifat opsional, hanya untuk menyimpan hasil lintas perangkat. Kami hanya meminta email dan kata sandi."), form);
    };
    draw(); return box;
  }

  function accountBox() {
    const info = h("p", {}, "Memuat akun…");
    api.me().then((m) => { me = m; info.textContent = `Masuk sebagai ${m.email}`; }).catch((e) => { info.textContent = e.status === 401 ? "Sesi berakhir. Masuk kembali." : e.message; if (e.status === 401) { setToken(null); setTimeout(render, 600); } });
    return h("div", {}, info, h("div", { class: "controls" },
      h("button", { class: "btn", type: "button", onclick: () => { setToken(null); setSettings({ saveCloud: false }); render(); } }, t("btn.logout")),
      h("button", { class: "btn danger", type: "button", onclick: deleteAccount }, icon("trash", 18), h("span", {}, "Hapus akun dan semua data"))));
  }

  function deleteAccount() {
    const pass = h("input", { type: "password", autocomplete: "current-password", id: "del-pass", "data-autofocus": true });
    const err = h("p", { class: "form-err", role: "alert" });
    const close = modal({ title: "Hapus akun dan seluruh data?", body: h("div", {}, h("p", {}, "Akun dan semua sesi di server akan dihapus permanen. Data di perangkat ini tidak ikut terhapus kecuali Anda menghapusnya di Riwayat."),
      h("label", { class: "field", for: "del-pass" }, h("span", {}, "Masukkan kata sandi untuk konfirmasi"), pass), err),
      actions: [h("button", { class: "btn", type: "button", onclick: () => close() }, t("btn.cancel")),
        h("button", { class: "btn danger", type: "button", onclick: async () => {
          try { await api.deleteAccount(pass.value); setToken(null); setSettings({ saveCloud: false }); close(); toast("Akun dan data server telah dihapus.", "ok"); render(); }
          catch (e) { err.textContent = e.message; }
        } }, "Hapus permanen")] });
  }

  render();
  return { el: root };
}

/* -------------------------------- Privasi -------------------------------- */
export function PrivacyView() {
  const Q = (title, ...p) => h("div", { class: "card" }, h("h2", { class: "h3" }, title), p.map((x) => (typeof x === "string" ? h("p", {}, x) : x)));
  return { el: h("section", { class: "view privacy" },
    h("header", { class: "view-head" }, h("h1", {}, "Pemberitahuan privasi")),
    Q("Ringkasnya", "Foto dan video dari kamera diproses di perangkat Anda oleh model yang dimuat di peramban. Gambar tidak dikirim ke server dan tidak disimpan secara default."),
    Q("Data apa yang diproses", h("ul", {}, [
      "Gambar kamera atau foto yang Anda pilih: hanya di memori perangkat selama analisis, lalu dibuang.",
      "Titik tubuh dan sudut hasil analisis: bila Anda menekan Simpan, disimpan di perangkat (dan di akun jika Anda mengaktifkannya).",
      "Isian opsional (jarak layar, tinggi layar, sandaran, kaki): ikut tersimpan bersama hasil.",
      "Email dan kata sandi (di-hash) hanya bila Anda membuat akun."].map((x) => h("li", {}, x)))),
    Q("Kamera", "Izin kamera hanya diminta saat Anda menekan “Mulai kamera”. Kamera dimatikan saat Anda menghentikannya, berpindah halaman, atau aplikasi tidak terlihat."),
    Q("Penyimpanan di server", "Tanpa akun, tidak ada data yang dikirim ke server. Dengan akun dan pengaturan sinkronisasi aktif, hanya angka hasil yang dikirim lewat koneksi terenkripsi (https). Data disimpan sampai Anda menghapusnya."),
    Q("Pelatihan model", "Foto Anda tidak dipakai untuk melatih model. Versi ini tidak memiliki opsi untuk itu; bila kelak ada, persetujuannya terpisah dan eksplisit."),
    Q("Penghapusan", "Anda dapat menghapus satu sesi, seluruh riwayat di perangkat, atau akun beserta seluruh data server dari menu Riwayat dan Profil. Penghapusan akun bersifat permanen."),
    Q("Batasan hasil", t("disclaimer")),
    h("p", { class: "muted small" }, "Catatan untuk penyelenggara: teks ini adalah templat awal. Sesuaikan dengan kebijakan organisasi dan peraturan pelindungan data pribadi yang berlaku (mis. UU PDP) sebelum rilis.")
  ) };
}
