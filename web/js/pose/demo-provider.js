// Provider SIMULASI: menghasilkan pose duduk tampak samping yang bergerak, agar UI dapat dicoba tanpa kamera/model.
// Semua hasil dari provider ini WAJIB ditandai "SIMULASI/DEMO" dan tidak boleh disajikan sebagai hasil pengguna sungguhan.
export class DemoPoseProvider {
  constructor() {
    this.name = "Simulasi (demo)";
    this.version = "demo-1";
    this.isSimulated = true;
    this.t0 = performance.now();
  }
  async init() {}
  setComplexity() {}
  reset() {}
  dispose() {}

  async detect(source, { isStatic = false, view = "lateral" } = {}) {
    const width = source?.videoWidth || source?.naturalWidth || source?.width || 640;
    const height = source?.videoHeight || source?.naturalHeight || source?.height || 480;
    const t = isStatic ? 0 : (performance.now() - this.t0) / 1000;
    const W = width, H = height;
    const L = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }));
    const set = (i, px, py, v = 0.97) => { L[i] = { x: px / W, y: py / H, z: 0, visibility: v }; };
    const s = H / 480;
    if (view === "superior") return this._superior(L, set, W, H, s, t, width, height);
    const lean = (8 + 9 * Math.sin(t * 0.9)) * Math.PI / 180;           // badan condong
    const head = (12 + 8 * Math.sin(t * 1.3 + 1)) * Math.PI / 180;       // kepala maju
    const elbowDeg = 100 + 22 * Math.sin(t * 1.1 + 2);                    // siku
    const kneeDeg = 98 + 10 * Math.sin(t * 0.7);                          // lutut
    const hip = { x: W * 0.36, y: H * 0.62 + 2 * Math.sin(t * 2) };
    const sh = { x: hip.x + 150 * s * Math.sin(lean), y: hip.y - 150 * s * Math.cos(lean) };
    const ear = { x: sh.x + 62 * s * Math.sin(head), y: sh.y - 62 * s * Math.cos(head) };
    const kn = { x: hip.x + 150 * s, y: hip.y + 8 * s };
    const k = kneeDeg * Math.PI / 180;
    const an = { x: kn.x - 140 * s * Math.cos(k), y: kn.y + 140 * s * Math.sin(k) };
    const el = { x: sh.x + 10 * s, y: sh.y + 108 * s };
    const e = elbowDeg * Math.PI / 180;
    const wr = { x: el.x + 100 * s * Math.sin(e), y: el.y - 100 * s * Math.cos(e) };
    set(0, ear.x + 26 * s, ear.y + 8 * s);
    set(7, ear.x, ear.y); set(8, ear.x - 6 * s, ear.y, 0.3);
    set(11, sh.x, sh.y); set(12, sh.x - 10 * s, sh.y, 0.45);
    set(13, el.x, el.y); set(15, wr.x, wr.y); set(19, wr.x + 24 * s, wr.y + 4 * s, 0.8);
    set(23, hip.x, hip.y); set(24, hip.x - 10 * s, hip.y, 0.45);
    set(25, kn.x, kn.y); set(27, an.x, an.y);
    set(29, an.x - 8 * s, an.y + 18 * s, 0.8); set(31, an.x + 50 * s, an.y + 22 * s, 0.8);
    return { landmarks: L, width, height };
  }

  // Pose SIMULASI dilihat dari atas, menghadap ke atas gambar. Pinggul sengaja kurang terlihat (tertutup meja) dan
  // lutut/kaki tidak terlihat, agar keterangan "tidak dapat dianalisis" dapat dicoba.
  _superior(L, set, W, H, s, t, width, height) {
    const rot = (6 + 9 * Math.sin(t * 0.8)) * Math.PI / 180;          // putaran garis bahu
    const yaw = (10 + 12 * Math.sin(t * 1.2 + 1)) * Math.PI / 180;    // kepala menoleh terhadap bahu
    const flare = (18 + 14 * Math.sin(t * 0.9 + 2)) * Math.PI / 180;  // lengan mengembang
    const c = { x: W * 0.5, y: H * 0.58 }, half = 105 * s;
    const u = { x: Math.cos(rot), y: Math.sin(rot) }, n = { x: -Math.sin(rot), y: Math.cos(rot) };  // n = ke bawah gambar
    const lS = { x: c.x - u.x * half, y: c.y - u.y * half }, rS = { x: c.x + u.x * half, y: c.y + u.y * half };
    const arm = (sh, sg) => ({ x: sh.x + 95 * s * (-n.x * Math.cos(flare) + sg * u.x * Math.sin(flare)), y: sh.y + 95 * s * (-n.y * Math.cos(flare) + sg * u.y * Math.sin(flare)) });
    const lE = arm(lS, -1), rE = arm(rS, 1);
    const wr = (el) => ({ x: el.x - n.x * 62 * s, y: el.y - n.y * 62 * s });
    const v = { x: Math.cos(rot + yaw), y: Math.sin(rot + yaw) };
    const head = { x: c.x - n.x * 12 * s, y: c.y - n.y * 12 * s };
    set(0, head.x - n.x * 36 * s, head.y - n.y * 36 * s);
    set(7, head.x - v.x * 46 * s, head.y - v.y * 46 * s); set(8, head.x + v.x * 46 * s, head.y + v.y * 46 * s);
    set(11, lS.x, lS.y); set(12, rS.x, rS.y);
    set(13, lE.x, lE.y); set(14, rE.x, rE.y);
    set(15, wr(lE).x, wr(lE).y, 0.9); set(16, wr(rE).x, wr(rE).y, 0.9);
    set(19, wr(lE).x - n.x * 18 * s, wr(lE).y - n.y * 18 * s, 0.7); set(20, wr(rE).x - n.x * 18 * s, wr(rE).y - n.y * 18 * s, 0.7);
    set(23, lS.x + n.x * 70 * s, lS.y + n.y * 70 * s, 0.3); set(24, rS.x + n.x * 70 * s, rS.y + n.y * 70 * s, 0.3);
    return { landmarks: L, width, height };
  }
}
