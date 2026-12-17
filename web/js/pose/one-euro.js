// One Euro Filter (Casiez dkk. 2012): meredam getaran saat diam, tetap responsif saat bergerak.
const alpha = (cutoff, dt) => {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
};

export class OneEuro {
  constructor({ minCutoff = 1.2, beta = 0.05, dCutoff = 1 } = {}) {
    Object.assign(this, { minCutoff, beta, dCutoff });
    this.x = null; this.dx = 0; this.t = null;
  }
  reset() { this.x = null; this.dx = 0; this.t = null; }
  filter(v, tSec) {
    if (this.x == null || this.t == null) { this.x = v; this.t = tSec; return v; }
    const dt = Math.max(1e-3, tSec - this.t);
    const dxRaw = (v - this.x) / dt;
    this.dx = this.dx + alpha(this.dCutoff, dt) * (dxRaw - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x = this.x + alpha(cutoff, dt) * (v - this.x);
    this.t = tSec;
    return this.x;
  }
}

/** Filter untuk satu set landmark (x,y per titik). */
export class LandmarkSmoother {
  constructor(opts) { this.opts = opts; this.fx = []; this.fy = []; }
  reset() { this.fx = []; this.fy = []; }
  apply(landmarks, tSec) {
    return landmarks.map((l, i) => {
      this.fx[i] ??= new OneEuro(this.opts);
      this.fy[i] ??= new OneEuro(this.opts);
      return { ...l, x: this.fx[i].filter(l.x, tSec), y: this.fy[i].filter(l.y, tSec) };
    });
  }
}
