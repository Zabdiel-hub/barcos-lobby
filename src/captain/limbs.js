// Antebrazos con mano y botas de los pescadores, esculpidos de una pieza.
import { arm, ball, bump, leg, mix, smooth, tone } from '../biologist/body.js';
import { blend, chain, limb } from '../fishing/view/sdf.js';
import { KIND } from '../visual/solidMaterial.js';
import { cut, mold } from './sculpt.js';

const WRIST = [0.246, 0.885, 0.004];
/** Dedos: separación, largo, cuánto se dobla en reposo y grosor. */
const FINGERS = [[0.0295, 0.069, 0.7, 0.0086], [0.0102, 0.077, 0.85, 0.0088], [-0.0095, 0.072, 1, 0.0084], [-0.0275, 0.057, 1.15, 0.0074]];

/** s: 1 izquierda, -1 derecha · grip: la mano cerrada alrededor de una barra que corre a lo largo de z. */
export function addForearm(put, s, look, slim, grip, coarse) {
  const [wx, wy, wz] = WRIST;
  const k = 1 - 0.09 * slim;
  const joints = FINGERS.map(([dz, long, bend, r]) => Array.from({ length: 5 }, (_, i) => {
    const t = i / 4;
    const size = r * k * (1 - 0.2 * t) + 0.0006 * (i === 1 || i === 2); // nudillos
    if (grip) {
      const R = long / 3.5;
      const a = t * 3.35;
      return [wx + 0.002 - R * (1 - Math.cos(a)), wy - 0.088 - R * Math.sin(a), wz + dz * 0.96, size];
    }
    const a = bend * 0.85 * t;
    return [wx + 0.002 - long * t * Math.sin(a) * 0.62, wy - 0.086 - long * t * (1 - 0.18 * a * t), wz + 0.004 + dz * (1 + 0.1 * t), size];
  }));
  const thumb = grip
    ? [[0, -0.024, 0.02, 0.0135], [-0.012, -0.05, 0.041, 0.0125], [-0.034, -0.077, 0.046, 0.0105], [-0.05, -0.098, 0.04, 0.0085]]
    : [[0, -0.022, 0.017, 0.014], [-0.009, -0.05, 0.038, 0.0125], [-0.015, -0.078, 0.047, 0.0104], [-0.018, -0.099, 0.0475, 0.0084]];
  const thumbs = thumb.map(([x, y, z, r]) => [wx + x, wy + y, wz + z, r * k]);
  const field = (x0, y, z) => {
    const x = s * x0;
    let d = limb(x, y, z, [0.229, 1.1, -0.011, 0.0405 - 0.005 * slim], [0.2385, 1.0, -0.004, 0.0345 - 0.004 * slim]);
    d = blend(d, limb(x, y, z, [0.2375, 1.01, -0.004, 0.035 - 0.004 * slim], [wx, wy + 0.022, wz, 0.0235 - 0.0025 * slim]), 0.02);
    // La muñeca es más ancha que gruesa.
    const flat = (px, py, pz, a, b, wide) => limb(px, py, pz * wide + a[2] * (1 - wide), a, b);
    d = blend(d, flat(x, y, z, [wx, wy + 0.03, wz, 0.0205 * k], [wx, wy - 0.01, wz, 0.0175 * k], 0.74), 0.014);
    // Palma: dos eminencias y el dorso con los tendones.
    d = blend(d, flat(x, y, z, [wx + 0.002, wy - 0.012, wz + 0.002, 0.0155 * k], [wx + 0.003, wy - 0.077, wz + 0.002, 0.0148 * k], 0.44), 0.012);
    d = blend(d, limb(x, y, z, [wx - 0.006, wy - 0.026, wz + 0.018, 0.0145 * k], [wx - 0.006, wy - 0.052, wz + 0.029, 0.0125 * k]), 0.012);
    d = blend(d, limb(x, y, z, [wx - 0.004, wy - 0.03, wz - 0.022, 0.0125 * k], [wx - 0.002, wy - 0.066, wz - 0.027, 0.0115 * k]), 0.012);
    let fingers = 1;
    for (const f of joints) fingers = Math.min(fingers, chain(x, y, z, f, 0.003));
    for (const [dz] of FINGERS) d -= 0.0011 * bump(z - wz, dz * 0.9 * smooth(0.02, -0.09, y - wy), 0.0035) * smooth(0, -0.03, y - wy) * smooth(wx, wx + 0.008, x);
    d = blend(d, fingers, 0.0075);
    return blend(d, chain(x, y, z, thumbs, 0.006), 0.009);
  };
  const [cx, w] = [s * 0.228, 0.062];
  const base = tone(look.skin);
  put(mold(field, [cx - w, wy - 0.185, -0.062], [cx + w, 1.105, 0.074], 0.0045 * coarse), {
    kind: KIND.skin, decal: () => [0, 0], ao: 1.05,
    // Nudillos y yemas, más rojos.
    band: (x, y, z) => {
      let red = 0;
      for (const f of joints) for (const i of [0, 2, 4]) red = Math.max(red, bump(Math.hypot(s * x - f[i][0], y - f[i][1], z - f[i][2]), 0, 0.012));
      return 0.55 * red;
    },
    tint: (x, y, z) => mix(base, look.TAN, 0.35 * smooth(0.97, 1.06, y) + 0.2 * bump(y, wy - 0.088, 0.01)),
  }, arm(s));
  // Uñas.
  const nail = mix(base, [0.75, 0.5, 0.44], 0.2);
  for (const f of joints) {
    const [a, b] = [f[3], f[4]];
    const out = grip ? [b[0] - wx - 0.002 + 0.02, b[1] - wy + 0.088] : [1, 0.12];
    const m = Math.hypot(...out);
    if (grip) continue; // con la mano cerrada quedan por dentro
    put(ball(0.005, s * (b[0] * 0.75 + a[0] * 0.25 + (out[0] / m) * b[3] * 0.72), b[1] * 0.85 + a[1] * 0.15, b[2], 0.42, 1.05, 0.82, 10), { tint: () => nail, kind: KIND.skin, decal: () => [0, -2] }, arm(s));
  }
}

/** Bota de hule de media caña, con suela y pliegues en el tobillo. */
export function addBoot(put, s, color, sole, coarse) {
  const [upper, under] = [color, sole].map(tone);
  const field = (x0, y, z) => {
    const x = s * x0;
    const crease = 0.0026 * Math.sin(y * 150 + z * 45) * bump(y, 0.125, 0.035);
    let d = limb(x, y, z, [0.1025, 0.345, -0.012, 0.0655], [0.1035, 0.2, -0.016, 0.0555]);
    d = blend(d, limb(x, y, z, [0.1035, 0.2, -0.016, 0.0555], [0.104, 0.085, -0.018, 0.0455]), 0.02);
    d = blend(d, limb(x, y, z, [0.104, 0.055, -0.03, 0.0455], [0.108, 0.043, 0.06, 0.041]), 0.03);
    d = blend(d, limb(x, y, z, [0.108, 0.04, 0.06, 0.0435], [0.111, 0.034, 0.108, 0.0385]), 0.02);
    d = cut(d + crease, y - 0.352, 0.004);
    d -= 0.0028 * bump(y, 0.341, 0.009); // reborde de la caña
    d = cut(d, 0.02 - y, 0.004);
    // Suela: más ancha y con tacón.
    const slab = Math.max(Math.abs(y - 0.0135) - 0.0125, Math.hypot((x - 0.1075) / 0.049, (z - 0.036) / 0.119) * 0.06 - 0.06, bump(z, 0.022, 0.016) * 0.012 - y + 0.001);
    return blend(d, slab, 0.003);
  };
  put(mold(field, [s * 0.107 - 0.076, -0.006, -0.094], [s * 0.107 + 0.076, 0.362, 0.164], 0.0085 * coarse), {
    kind: KIND.plastic,
    tint: (x, y, z) => mix(under, upper, smooth(0.0225, 0.0285, y)).map((c) => c * (0.9 + 0.1 * smooth(0.02, 0.2, y))),
    ao: (x, y) => 0.8 + 0.2 * smooth(0, 0.08, y),
  }, leg(s));
}
