// Provider pose: MediaPipe BlazePose (solusi JS "legacy"), semua berkas model dibundel lokal di web/vendor.
// Antarmuka PoseProvider (ganti dengan model lain tanpa menyentuh UI/analisis):
//   name, version, isSimulated
//   async init(): void
//   async detect(source: HTMLVideoElement|HTMLImageElement|HTMLCanvasElement, {isStatic}): {landmarks[33], width, height} | null
//   setComplexity(0|1): void   (opsional)
//   dispose(): void
// landmarks: [{x,y,z,visibility}] ternormalisasi 0..1, indeks BlazePose (lihat landmarks.js).

const BASE = new URL("../../vendor/mediapipe-pose/", import.meta.url).href;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.Pose) return resolve();
    const s = document.createElement("script");
    s.src = src; s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Gagal memuat mesin pose lokal. Pastikan aplikasi dijalankan lewat server (bukan file://)."));
    document.head.appendChild(s);
  });
}

export class MediaPipePoseProvider {
  constructor({ complexity = 1 } = {}) {
    this.name = "MediaPipe BlazePose";
    this.version = "pose-js 0.5.1675469404";
    this.isSimulated = false;
    this.complexity = complexity;
    this.pose = null;
    this.last = null;
  }

  async init() {
    await loadScript(BASE + "pose.js");
    this.pose = new window.Pose({ locateFile: (f) => BASE + f });
    this.pose.setOptions({
      modelComplexity: this.complexity,
      smoothLandmarks: false, // penghalusan dilakukan sendiri (One Euro) agar konsisten antar provider
      enableSegmentation: false,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5
    });
    this.pose.onResults((r) => { this.last = r; });
    await this.pose.initialize();
  }

  setComplexity(c) {
    this.complexity = c;
    this.pose?.setOptions({ modelComplexity: c });
  }

  reset() { this.pose?.reset?.(); }

  async _run(source, isStatic) {
    this.last = null;
    if (isStatic) this.pose.reset();
    await this.pose.send({ image: source });
    if (isStatic && !this.last?.poseLandmarks) { this.last = null; await this.pose.send({ image: source }); }
    return this.last?.poseLandmarks ?? null;
  }

  async detect(source, { isStatic = false, view = "lateral" } = {}) {
    if (!this.pose) throw new Error("Provider belum diinisialisasi.");
    const width = source.videoWidth || source.naturalWidth || source.width;
    const height = source.videoHeight || source.naturalHeight || source.height;
    if (!width || !height) return null;
    const pack = (lm, extra = {}) => ({ landmarks: lm.map((l) => ({ x: l.x, y: l.y, z: l.z, visibility: l.visibility ?? 0 })), width, height, ...extra });
    let lm = await this._run(source, isStatic);
    if (lm) return pack(lm);
    // Foto atas dari belakang sering tidak terdeteksi pada orientasi asli karena model mengharapkan orang tegak.
    // Untuk FOTO UNGGAHAN tampak atas, coba memutar gambar (180°, lalu 90°) dan kembalikan koordinat ke orientasi asli.
    if (!(isStatic && (view === "superior" || view === "auto")) || typeof document === "undefined") return null;
    try {
      this.pose.setOptions({ minDetectionConfidence: 0.3 });
      for (const deg of [180, 90, 270]) {
        const swap = deg !== 180, cw = swap ? height : width, ch = swap ? width : height;
        const c = document.createElement("canvas"); c.width = cw; c.height = ch;
        const g = c.getContext("2d"); g.translate(cw / 2, ch / 2); g.rotate((deg * Math.PI) / 180);
        g.drawImage(source, -width / 2, -height / 2, width, height);
        const r = await this._run(c, true);
        if (!r) continue;
        // titik (x,y) pada gambar terputar -> gambar asli
        const back = (l) => {
          const px = l.x * cw - cw / 2, py = l.y * ch - ch / 2, a = (-deg * Math.PI) / 180;
          const ox = px * Math.cos(a) - py * Math.sin(a) + width / 2, oy = px * Math.sin(a) + py * Math.cos(a) + height / 2;
          return { ...l, x: ox / width, y: oy / height };
        };
        return pack(r.map(back), { rotatedBy: deg });
      }
      return null;
    } finally { this.pose.setOptions({ minDetectionConfidence: 0.5 }); }
  }

  dispose() { try { this.pose?.close?.(); } catch { /* abaikan */ } this.pose = null; }
}
