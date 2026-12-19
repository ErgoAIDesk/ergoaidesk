// Efek visual: progres gulir, penampakan bertahap, paralaks, kilau & miring kartu, riak tombol, penghitung animasi,
// konfeti saat semua aspek sesuai, tombol kembali ke atas, dan navigasi bawah yang menyembunyikan diri saat menggulir ke bawah.
// Semua efek mati bila pengguna memilih "kurangi gerak" (prefers-reduced-motion). Tanpa pustaka; hanya transform/opacity.
const mm = (q) => typeof matchMedia === "function" && matchMedia(q).matches;
const reduced = () => mm("(prefers-reduced-motion: reduce)");
const finePointer = () => mm("(hover: hover) and (pointer: fine)");
const root = document.documentElement;

let io = null;
function revealer() {
  if (io || typeof IntersectionObserver !== "function") return io;
  io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add("in"); io.unobserve(e.target);
    e.target.querySelectorAll?.(".stat-n").forEach(countUp);
    if (e.target.classList.contains("stat-n")) countUp(e.target);
  }), { threshold: 0.08, rootMargin: "0px 0px -6% 0px" });
  return io;
}

function countUp(el) {
  if (el._counted) return; el._counted = true;
  const to = Number(el.textContent); if (!Number.isFinite(to) || to <= 0 || reduced()) return;
  const t0 = performance.now(), dur = 700 + Math.min(to, 40) * 8;
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.firstChild.nodeValue = String(Math.round(to * e));
    if (k < 1) requestAnimationFrame(step); else el.firstChild.nodeValue = String(to);
  };
  el.firstChild.nodeValue = "0"; requestAnimationFrame(step);
}

/** Dipanggil setelah setiap halaman dirender: tandai elemen yang akan muncul bertahap, dan pasang efek kartu. */
export function scan(main) {
  if (!main) return;
  main.classList.remove("page-in"); void main.offsetWidth; if (!reduced()) main.classList.add("page-in");
  if (reduced()) return;
  const obs = revealer();
  const live = main.querySelector(".stage, .controls-live");                 // layar kamera/analisis langsung: jangan disembunyikan
  const sel = ".card, .hero-panel, .photo-card, .hitem, .view-sec > h2, .stats, .edu-card, .grid3 > *, details";
  let i = 0;
  main.querySelectorAll(sel).forEach((el) => {
    if (el.closest(".dialog, .stage") || el.dataset.fx || (live && el.closest(".live-panel"))) return;
    el.dataset.fx = "1";
    if (!obs) return;
    const r = el.getBoundingClientRect();
    el.classList.add("fx-rev"); el.style.setProperty("--fx-d", `${Math.min(i++ % 6, 5) * 70}ms`);
    obs.observe(el);
    if (r.top < innerHeight && r.bottom > 0) requestAnimationFrame(() => { el.classList.add("in"); el.querySelectorAll?.(".stat-n").forEach(countUp); });
  });
  main.querySelectorAll(".card, .photo-card, .hitem, .edu-card").forEach((c) => { if (!c._tilt) { c._tilt = 1; c.classList.add("glow"); if (c.matches(".grid3 > *")) c.classList.add("tilt"); } });
  // semua aspek sesuai -> perayaan singkat
  const st = main.querySelector(".stats");
  if (st) {
    const n = (k) => Number(st.querySelector(`.st-${k} .stat-n`)?.textContent ?? 0);
    if (n("sesuai") > 0 && n("perlu_diperhatikan") === 0 && n("belum_dapat_dinilai") === 0) setTimeout(confetti, 450);
  }
}

/* ---------- pointer glow ---------- */
function pointerFx() {
  if (!finePointer()) return;
  document.addEventListener("pointermove", (e) => {
    const c = e.target.closest?.(".glow"); if (!c) return;
    const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    c.style.setProperty("--mx", `${x}px`); c.style.setProperty("--my", `${y}px`);
    if (c.classList.contains("tilt") && !reduced()) c.style.transform = `perspective(900px) rotateX(${((.5 - y / r.height) * 5).toFixed(2)}deg) rotateY(${((x / r.width - .5) * 6).toFixed(2)}deg) translateY(-2px)`;
  }, { passive: true });
  document.addEventListener("pointerout", (e) => { const c = e.target.closest?.(".tilt"); if (c && !c.contains(e.relatedTarget)) c.style.transform = ""; }, { passive: true });
}

/* ---------- riak tombol ---------- */
function rippleFx() {
  document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest?.(".btn"); if (!b || b.disabled || reduced()) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 1.6;
    const s = document.createElement("span"); s.className = "ripple";
    s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    b.append(s); setTimeout(() => s.remove(), 650);
  }, { passive: true });
}

/* ---------- konfeti (kanvas sekali pakai) ---------- */
export function confetti() {
  if (reduced() || document.getElementById("confetti")) return;
  const cv = document.createElement("canvas"); cv.id = "confetti"; cv.setAttribute("aria-hidden", "true");
  const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr; cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:60";
  document.body.append(cv); const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr);
  const cols = ["#1565ff", "#00c2ff", "#ff3d8b", "#ffc53d", "#7c5cff", "#22d3a0"];
  const ps = Array.from({ length: 90 }, () => ({ x: W / 2 + (Math.random() - .5) * 120, y: H * .32, vx: (Math.random() - .5) * 12, vy: -Math.random() * 11 - 3, w: 5 + Math.random() * 6, h: 3 + Math.random() * 4, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[(Math.random() * cols.length) | 0] }));
  let t0 = 0;
  const frame = (t) => {
    t0 ||= t; const k = (t - t0) / 2200; ctx.clearRect(0, 0, W, H);
    for (const p of ps) { p.vy += .32; p.vx *= .992; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.globalAlpha = Math.max(0, 1 - k * k); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore(); }
    if (k < 1) requestAnimationFrame(frame); else cv.remove();
  };
  requestAnimationFrame(frame);
}

/* ---------- gulir: progres, topbar, paralaks, nav bawah, tombol ke atas ---------- */
function scrollFx() {
  const bar = document.createElement("div"); bar.id = "scroll-progress"; bar.setAttribute("aria-hidden", "true"); document.body.prepend(bar);
  const top = document.createElement("button"); top.id = "to-top"; top.type = "button"; top.title = "Kembali ke atas"; top.setAttribute("aria-label", "Kembali ke atas");
  top.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  top.addEventListener("click", () => scrollTo({ top: 0, behavior: reduced() ? "auto" : "smooth" })); document.body.append(top);
  let last = scrollY, tick = false;
  const update = () => {
    tick = false;
    const y = scrollY, max = Math.max(1, document.documentElement.scrollHeight - innerHeight), p = Math.min(1, y / max);
    bar.style.transform = `scaleX(${p})`; root.style.setProperty("--sy", String(Math.min(y, 900)));
    top.classList.toggle("show", y > 480); top.style.setProperty("--p", `${Math.round(p * 360)}deg`);
    document.body.classList.toggle("scrolled", y > 12);
    const dy = y - last;
    if (Math.abs(dy) > 6) { document.body.classList.toggle("nav-hide", dy > 0 && y > 140 && innerWidth < 900); last = y; }
  };
  addEventListener("scroll", () => { if (!tick) { tick = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener("hashchange", () => { last = 0; document.body.classList.remove("nav-hide"); });
  update();
}

export function initFx() {
  if (document.body.dataset.fx) return; document.body.dataset.fx = "1";
  if (!reduced()) root.classList.add("fx");
  scrollFx(); pointerFx(); rippleFx();
}
