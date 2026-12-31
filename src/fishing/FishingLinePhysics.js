// Sedal: tensión escalar (decide si se rompe) y cuerda Verlet (decide cómo se ve).
// Lógica pura, sin render.
import { LINE } from './settings.js';

const GRAVITY = 3;
const ITERATIONS = 14;

export class FishingLinePhysics {
  constructor(count = LINE.nodes) {
    this.count = count;
    this.positions = new Float32Array(count * 3);
    this.previous = new Float32Array(count * 3);
    this.tension = 0;
    this.limit = 0; // s al límite
    this.length = LINE.dangle;
    this.time = 0;
  }

  reset(from, length) {
    for (let i = 0; i < this.count; i++) {
      const o = i * 3;
      this.positions[o] = this.previous[o] = from.x;
      this.positions[o + 1] = this.previous[o + 1] = from.y - (length * i) / (this.count - 1);
      this.positions[o + 2] = this.previous[o + 2] = from.z;
    }
    this.length = length;
    this.tension = this.limit = 0;
  }

  end(out) {
    const o = (this.count - 1) * 3;
    out.x = this.positions[o];
    out.y = this.positions[o + 1];
    out.z = this.positions[o + 2];
    return out;
  }

  /** Tensión con pez. Devuelve true si el sedal se rompe en este paso. load: cuánto carga con esta caña (1, la clásica) · grace: s que aguanta al límite. */
  strain(dt, pull, reeling, load = 1, grace = 0) {
    if (reeling) {
      this.tension += (LINE.tensionReel + LINE.tensionPull * pull * pull) * load * dt;
      // Recogiendo con el pez quieto la carga tiende a un nivel seguro.
      const calm = 0.35 + 0.65 * pull;
      if (this.tension > calm) this.tension += (calm - this.tension) * (1 - pull) * 1.2 * dt;
    } else {
      const slack = 0.06 + 0.42 * pull;
      this.tension += (slack - this.tension) * (1 - Math.exp(-LINE.relax * dt));
    }
    this.tension = Math.max(0, this.tension);
    if (this.tension < 1) {
      this.limit = Math.max(0, this.limit - dt);
      return false;
    }
    this.tension = Math.min(this.tension, 1.05);
    this.limit += dt;
    return this.limit > grace;
  }

  /** Velocidad a la que recoger arrastra al pez: casi nula mientras esprinta. */
  reelSpeed(pull) {
    return LINE.reelSpeed * (1 - 0.92 * pull);
  }

  /** Chicotazo al romperse: el sedal sale despedido hacia la caña. */
  recoil(from) {
    this.length = Math.min(this.length, 0.9);
    for (let i = 1; i < this.count; i++) {
      const t = i / (this.count - 1);
      for (let k = 0; k < 3; k++) {
        const o = i * 3 + k;
        const origin = [from.x, from.y, from.z][k];
        this.positions[o] = origin + (this.positions[o] - origin) * 0.35;
        this.previous[o] = this.positions[o] + (this.positions[o] - origin) * 0.03 * t - (k === 1 ? 0.02 * t : 0);
      }
    }
    this.tension = 0;
  }

  /**
   * Un paso de cuerda. from: punta de la caña · to: señuelo o pez, o null si cuelga libre.
   * slack: longitud sobrante (0 = justa) · taut: 0..1, cuánto se endereza.
   */
  step(dt, from, to, { slack = 0, taut = 0, water = () => -Infinity } = {}) {
    const p = this.positions;
    const q = this.previous;
    const n = this.count;
    this.time += dt;
    if (to) this.length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) * (1 + slack);
    const rest = this.length / (n - 1);
    const damping = Math.exp(-(to ? 2.2 : 1.6) * dt);

    for (let i = 1; i < n; i++) {
      const o = i * 3;
      for (let k = 0; k < 3; k++) {
        const v = (p[o + k] - q[o + k]) * damping;
        q[o + k] = p[o + k];
        p[o + k] += v - (k === 1 ? GRAVITY * dt * dt : 0);
      }
    }
    for (let it = 0; it < ITERATIONS; it++) {
      p[0] = from.x; p[1] = from.y; p[2] = from.z;
      if (to) { p[n * 3 - 3] = to.x; p[n * 3 - 2] = to.y; p[n * 3 - 1] = to.z; }
      for (let i = 0; i < n - 1; i++) {
        const a = i * 3;
        const b = a + 3;
        const dx = p[b] - p[a];
        const dy = p[b + 1] - p[a + 1];
        const dz = p[b + 2] - p[a + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-6;
        if (d <= rest) continue; // un hilo no empuja
        const fixedA = i === 0;
        const fixedB = to && i === n - 2;
        const share = (d - rest) / d / (fixedA || fixedB ? 1 : 2);
        if (!fixedA) { p[a] += dx * share; p[a + 1] += dy * share; p[a + 2] += dz * share; }
        if (!fixedB) { p[b] -= dx * share; p[b + 1] -= dy * share; p[b + 2] -= dz * share; }
      }
    }
    // Con tensión se endereza y vibra; flojo, flota sobre el agua.
    const last = to ? n - 1 : n;
    for (let i = 1; i < last; i++) {
      const o = i * 3;
      const t = i / (n - 1);
      if (to && taut > 0) {
        const pull = taut * 0.5;
        p[o] += (from.x + (to.x - from.x) * t - p[o]) * pull;
        p[o + 1] += (from.y + (to.y - from.y) * t - p[o + 1]) * pull
          + Math.sin(t * Math.PI) * Math.sin(this.time * 95) * 0.0012 * taut;
        p[o + 2] += (from.z + (to.z - from.z) * t - p[o + 2]) * pull;
      }
      const surface = water(p[o], p[o + 2]) + 0.004;
      if (p[o + 1] < surface && (!to || i < n - 2)) {
        p[o + 1] = surface;
        q[o] += (p[o] - q[o]) * 0.15;
        q[o + 1] = surface;
        q[o + 2] += (p[o + 2] - q[o + 2]) * 0.15;
      }
    }
  }
}
