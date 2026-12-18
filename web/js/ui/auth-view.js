// Gerbang masuk: wajib sebelum aplikasi dipakai. Pilihan: masuk, daftar, atau lanjut sebagai tamu (data sementara).
import { h, icon, modal, toast } from "./dom.js";
import { login, register, continueAsGuest, detectBackend, adoptGuest, discardGuest, hasGuestData, takeReturnTo } from "../auth.js";
import { MIN_PASSWORD } from "../config.js";

export function AuthView(app) {
  let mode = "login", backend = null, busy = false;
  const root = h("section", { class: "view auth" });

  detectBackend().then((b) => { backend = b; draw(); });

  async function afterLogin(r) {
    const go = () => app.navigate(takeReturnTo() || "#/");
    if (r.moved) toast(`${r.moved} sesi lama di perangkat dipindahkan ke akun Anda.`, "ok");
    if (r.guestData) {
      const close = modal({ title: "Simpan data sementara ke akun?", body: h("p", {}, `Ada ${r.guestData} sesi hasil analisis dari mode tamu. Pindahkan ke akun Anda agar tersimpan, atau buang.`),
        onClose: go,
        actions: [h("button", { class: "btn", type: "button", onclick: () => { discardGuest(); close(); toast("Data sementara dibuang."); } }, "Buang"),
          h("button", { class: "btn primary", type: "button", "data-autofocus": true, onclick: () => { const n = adoptGuest(); close(); toast(`${n} sesi dipindahkan ke akun.`, "ok"); } }, "Pindahkan ke akun")] });
    } else { toast(mode === "login" ? "Berhasil masuk." : "Akun dibuat.", "ok"); go(); }
  }

  function draw() {
    const email = h("input", { type: "email", required: true, autocomplete: "email", id: "au-email", inputmode: "email", autocapitalize: "none" });
    const pass = h("input", { type: "password", required: true, autocomplete: mode === "login" ? "current-password" : "new-password", id: "au-pass" });
    const pass2 = h("input", { type: "password", autocomplete: "new-password", id: "au-pass2" });
    const err = h("p", { class: "form-err", role: "alert" });
    const submit = h("button", { class: "btn primary block", type: "submit" }, mode === "login" ? "Masuk" : "Buat akun");
    const form = h("form", { class: "form", novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); if (busy) return; err.textContent = "";
      if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) { err.textContent = "Masukkan alamat email yang valid."; email.focus(); return; }
      if (mode === "register") {
        if (pass.value.length < MIN_PASSWORD) { err.textContent = `Kata sandi minimal ${MIN_PASSWORD} karakter.`; pass.focus(); return; }
        if (pass.value !== pass2.value) { err.textContent = "Kata sandi dan pengulangannya tidak sama."; pass2.focus(); return; }
      } else if (!pass.value) { err.textContent = "Kata sandi wajib diisi."; pass.focus(); return; }
      busy = true; submit.disabled = true; submit.textContent = "Memproses…";
      try { const r = await (mode === "login" ? login : register)(email.value.trim(), pass.value, backend ?? undefined); busy = false; await afterLogin(r); }
      catch (ex) { busy = false; err.textContent = ex.message || "Gagal. Coba lagi."; submit.disabled = false; submit.textContent = mode === "login" ? "Masuk" : "Buat akun"; }
    } },
      h("label", { class: "field", for: "au-email" }, h("span", {}, "Email"), email),
      h("label", { class: "field", for: "au-pass" }, h("span", {}, "Kata sandi" + (mode === "register" ? ` (min. ${MIN_PASSWORD} karakter)` : "")), pass),
      mode === "register" ? h("label", { class: "field", for: "au-pass2" }, h("span", {}, "Ulangi kata sandi"), pass2) : null,
      err, submit);

    const note = backend === null ? h("p", { class: "auth-note muted small" }, "Memeriksa server akun…")
      : backend === "cloud" ? h("p", { class: "auth-note ok small" }, icon("check", 16), h("span", {}, "Akun tersimpan di server: dapat dipakai di beberapa perangkat."))
      : h("p", { class: "auth-note warn small" }, icon("info", 16), h("span", {}, "Server akun belum tersedia. Akun dibuat di perangkat ini saja: tidak ikut ke perangkat lain dan kata sandi tidak dapat dipulihkan. Data hanya terlindungi dari pengguna lain di aplikasi, bukan dienkripsi."));

    root.replaceChildren(h("div", { class: "auth-card card" },
      h("h1", {}, "Masuk ke Ergo AI Desk"),
      h("p", { class: "lead" }, "Masuk agar hasil analisis tersimpan di akun Anda. Foto dan video tidak pernah disimpan."),
      h("div", { class: "seg", role: "tablist", "aria-label": "Masuk atau daftar" },
        ["login", "register"].map((m) => h("button", { type: "button", role: "tab", class: `seg-btn${mode === m ? " on" : ""}`, "aria-selected": String(mode === m), onclick: () => { mode = m; draw(); } }, m === "login" ? "Masuk" : "Daftar"))),
      form, note,
      h("div", { class: "auth-or", "aria-hidden": "true" }, h("span", {}, "atau")),
      h("button", { class: "btn block", type: "button", onclick: () => { continueAsGuest(); app.navigate(takeReturnTo() || "#/"); } }, icon("user", 18), h("span", {}, "Lanjutkan sebagai tamu")),
      h("p", { class: "muted small" }, hasGuestData() ? "Data tamu sebelumnya masih ada dan akan ditawarkan untuk dipindahkan setelah Anda masuk. " : "", "Mode tamu: hasil analisis hanya disimpan sementara dan hilang saat tab atau aplikasi ditutup."),
      h("p", { class: "small" }, h("a", { href: "#/privasi" }, "Pemberitahuan privasi"))));
  }
  draw();
  return { el: root };
}
