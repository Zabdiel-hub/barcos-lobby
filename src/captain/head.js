// Cabezas de los pescadores: cara esculpida de una pieza (párpados, labios, nariz), orejas, cejas, pelo y sombrero.
import * as THREE from '../three.js';
import { ball, bump, carve, clamp, egg, loft, mix, only, smooth, tone } from '../biologist/body.js';
import { blend, chain, limb } from '../fishing/view/sdf.js';
import { rope, surface } from '../visual/geometry.js';
import { KIND } from '../visual/solidMaterial.js';
import { mold, moldFace, seal } from './sculpt.js';

const TAU = Math.PI * 2;
const [CY, CZ] = [1.635, 0.012]; // centro de la cabeza
const EYE = [0.0308, 0.0085, 0.0702];
const R = 0.0127;                // globo del ojo
const WIDE = 0.0149;             // medio ojo, de comisura a comisura
const place = ([x, y, z]) => [x, y + CY, z + CZ];
const plain = () => [0, 0];
const cloth = KIND.shirt;

/** Borde de cada párpado respecto al centro del ojo. u: -1 en el lagrimal, 1 fuera. */
const lid = (f) => ({
  up: (u) => (0.0046 + 0.0009 * f) * Math.max(0, 1 - u * u) ** 0.72 + (0.0006 + 0.0011 * f) * u,
  low: (u) => -0.0041 * Math.max(0, 1 - u * u) ** 0.8 + (0.0006 + 0.0011 * f) * u,
});
/** Altura de la ceja. t: 0 junto a la nariz, 1 en la sien. */
const browAt = (t, f) => 0.0262 + 0.0016 * f + (0.0048 + 0.0022 * f) * Math.sin(t * 2.35) - 0.0022 * t;

/** f: 0 hombre, 1 mujer · smile: cuánto suben las comisuras · slit: medio hueco entre los labios, para las caras que hablan · age: arrugas, 0..1. */
export function faceField(f, smile, slit = 0, age = 0) {
  const eyelid = lid(f);
  const corner = [0.0256 + 0.0016 * smile - 0.0012 * f, -0.0634 + 0.0042 * smile];
  const lips = {
    up: [[0, -0.0598, 0.0878, 0.0031 + 0.0007 * f], [0.006, -0.0588, 0.0876, 0.0032 + 0.0008 * f], [0.0155, -0.0607, 0.084, 0.0025 + 0.0006 * f], [corner[0], corner[1], 0.0755, 0.001]],
    low: [[0, -0.0684, 0.086, 0.0038 + 0.0009 * f], [0.0095, -0.0676, 0.0847, 0.0034 + 0.0009 * f], [corner[0] - 0.002, corner[1] - 0.0006, 0.0782, 0.0014]],
    line: [[0, -0.0641, 0.0915, 0.0009], [0.007, -0.0635, 0.0917, 0.0008], [0.016, -0.0637, 0.0874, 0.0007], [corner[0] - 0.004, corner[1] - 0.0004, 0.081, 0.0005]],
  };
  const field = (x0, y, z) => {
    const x = Math.abs(x0);
    let d = blend(egg(x, y, z, [0, 0.03, -0.008], [0.0745, 0.089, 0.094]), egg(x, y, z, [0, -0.022, 0.024], [0.0605 - 0.002 * f, 0.084, 0.06]), 0.03);
    d = blend(d, limb(x, y, z, [0.0505 - 0.0065 * f, -0.054 + 0.004 * f, -0.002, 0.0165 - 0.001 * f], [0.0185 - 0.007 * f, -0.096 + 0.005 * f, 0.056, 0.0165]), 0.026); // mandíbula
    d = blend(d, limb(x, y, z, [0, -0.099 + 0.006 * f, 0.0665 - 0.002 * f, 0.0145 - 0.0018 * f], [0.0115 - 0.006 * f, -0.098 + 0.006 * f, 0.0645 - 0.002 * f, 0.0145 - 0.0018 * f]), 0.013); // mentón
    d = blend(d, egg(x, y, z, [0.0425, -0.047, 0.031], [0.0175 - 0.0035 * f, 0.03, 0.028]), 0.022); // carne de la mejilla
    d = blend(d, limb(x, y, z, [0.0525, -0.006, 0.036, 0.0135], [0.0375, -0.026, 0.0605, 0.0155 + 0.0012 * f]), 0.02); // pómulo
    d = blend(d, limb(x, y, z, [0.011, 0.0265, 0.0775 - 0.0015 * f, 0.0085 - 0.0024 * f], [0.047, 0.0285, 0.056, 0.0085 - 0.0018 * f]), 0.015); // arco de las cejas
    d = blend(d, egg(x, y, z, [0, -0.064, 0.0605], [0.035, 0.029, 0.0265]), 0.018); // boca
    // Ojo: cuenca y párpados que envuelven el globo, abiertos en almendra.
    const [dx, dy, dz] = [x - EYE[0], y - EYE[1], z - EYE[2]];
    d = carve(d, Math.hypot(dx * 0.86, dy, dz - 0.0245) - 0.0158, 0.012);
    d = blend(d, Math.hypot(dx, dy, dz) - R - 0.0017, 0.0062);
    const u = dx / WIDE;
    if (Math.abs(u) < 1.25 && z > 0.05) {
      const v = clamp(u, -1, 1);
      const edge = eyelid.up(v);
      d += 0.001 * bump(dy, edge + 0.0048, 0.0019) * smooth(1.2, 0.75, Math.abs(u)); // pliegue del párpado
      d += 0.0005 * bump(dy, eyelid.low(v) - 0.0052, 0.0016) * smooth(1.1, 0.5, Math.abs(u));
      d = carve(d, Math.max(dy - edge, eyelid.low(v) - dy, (Math.abs(u) - 1) * WIDE, -dz), 0.0011);
    }
    d = blend(d, Math.hypot(x - 0.0157, dy + 0.0004, z - 0.0735) - 0.0022, 0.003); // lagrimal
    // Nariz: caballete, punta y aletas.
    d = blend(d, limb(x, y, z, [0, 0.021, 0.0825 - 0.002 * f, 0.0058 - 0.0009 * f], [0, -0.018 + 0.001 * f, 0.1025 - 0.0025 * f, 0.0068 - 0.0012 * f]), 0.012);
    d = blend(d, Math.hypot(x * 0.92, y + 0.0235 - 0.0015 * f, z - 0.104 + 0.0032 * f) - 0.0086 + 0.0017 * f, 0.008);
    d = blend(d, egg(x, y, z, [0.0108 - 0.002 * f, -0.0275 + 0.001 * f, 0.0942 - 0.002 * f], [0.0062 - 0.0009 * f, 0.006 - 0.0006 * f, 0.0092]), 0.0055);
    d = carve(d, egg(x, y, z, [0.0063, -0.0352 + 0.001 * f, 0.0995 - 0.003 * f], [0.0033, 0.0032, 0.005]), 0.0025);
    d = carve(d, limb(x, y, z, [0.0185, -0.028, 0.0955, 0.0012], [0.0335, -0.056, 0.0795, 0.0008]), 0.0075 - 0.0025 * f); // surco de la mejilla
    d = carve(d, limb(x, y, z, [0, -0.0405, 0.0965, 0.0016], [0, -0.0535, 0.0965, 0.0014]), 0.004); // surco del labio
    // Labios de carne, con el arco de arriba y la línea de la boca.
    d = blend(d, chain(x, y, z, lips.up, 0.004), 0.0035);
    d = blend(d, chain(x, y, z, lips.low, 0.004), 0.004);
    if (slit) { // boca abierta, con hueco por dentro para los dientes
      const k = x / (corner[0] - 0.0015);
      const line = mouthLine(corner, x);
      d = carve(d, Math.max(Math.abs(y - line) - slit * Math.sqrt(Math.max(0, 1 - k * k)), (k - 1) * 0.02, 0.058 - z), 0.0014);
      d = carve(d, egg(x, y, z, [0, line - 0.0005, 0.0625], [0.0225, 0.0092, 0.0185]), 0.002);
    } else d = carve(d, chain(x, y, z, lips.line, 0.002), 0.0022);
    if (age && z > 0.02) {
      const wavy = y - 0.05 * x * x * 20 + 0.0012 * Math.sin(x0 * 120);
      const brow = smooth(0.056, 0.04, x);
      let lines = 0.0009 * brow * (bump(wavy, 0.0445, 0.0016) + bump(wavy, 0.0535, 0.0016) + bump(wavy, 0.0625, 0.0016)); // frente
      lines += 0.0011 * bump(x, 0.0055 + 0.1 * (y - 0.03), 0.0013) * bump(y, 0.031, 0.007);                                   // entrecejo
      const a = Math.atan2(y - 0.0075, x - 0.041);
      lines += 0.0006 * smooth(0.4, 0.95, Math.cos(a * 11)) * bump(Math.hypot(x - 0.041, y - 0.0075), 0.0155, 0.0052) * smooth(0.75, 0.5, Math.abs(a)); // patas de gallo
      lines += 0.0012 * bump(y, -0.0075 - 0.16 * Math.abs(x - 0.031), 0.0016) * smooth(0.017, 0.01, Math.abs(x - 0.031));      // ojeras
      d += age * lines;
      d = carve(d, limb(x, y, z, [0.02, -0.0265, 0.097, 0.0014], [0.0375, -0.058, 0.079, 0.0012]), 0.0115 * age);
    }
    return d + 0.0009 * bump(x, 0, 0.018) * bump(y, -0.0805, 0.004) * smooth(0.05, 0.07, z);
  };
  return { field, lips, eyelid, corner };
}
/** Altura a la que se juntan los labios. */
export const mouthLine = (corner, x) => -0.0641 + (corner[1] + 0.0641) * Math.min(1.3, Math.abs(x) / corner[0]) ** 2;
/** Punto de la cara visto de frente en (x, y). */
export function onto(field, x, y, out = 0) {
  let z = 0.15;
  for (let i = 0; i < 44; i++) z -= field(x, y, z) * 0.75;
  return [x, y, z + out];
}

/** live: cara que habla, { slit, skin(x, y, z), eye(lado) }: hueco de la boca y a qué huesos siguen la piel y los ojos. */
export function addFace(put, look, f, coarse, live = null) {
  const follow = live?.skin ?? only('head');
  const { SKIN, TAN, HAIR, STUBBLE } = look;
  const { field, lips, eyelid } = faceField(f, look.grin, live?.slit, live?.age);
  const lip = tone(look.lip);
  const browTone = tone(look.brows[0]);
  const grit = (x, y, z) => 0.5 + 0.5 * Math.sin(x * 1500 + 5 * Math.sin(y * 760)) * Math.sin(y * 1350 + 4 * Math.sin(z * 900));
  const shell = moldFace(field, [-0.088, -0.126, -0.112], [0.088, 0.128, 0.124], 0.0029 * coarse, [0, live ? -0.03 : -0.018], live ? 0.5 : 0.62).translate(0, CY, CZ);
  put(shell, {
    kind: KIND.skin, decal: plain, ao: 1.15,
    band: (x, y, z) => (z - CZ > 0.04 ? 0.3 * bump(Math.abs(x), 0.043, 0.02) * bump(y - CY, -0.022, 0.017) + 0.4 * bump(x, 0, 0.012) * bump(y - CY, -0.024, 0.011) + 0.25 * bump(y - CY, -0.1, 0.012) * bump(x, 0, 0.02) : 0),
    tint(px, py, pz) {
      const [x, y, z] = [Math.abs(px), py - CY, pz - CZ];
      const front = smooth(0.03, 0.055, z);
      let c = mix(SKIN, TAN, 0.3 * smooth(0.02, 0.05, y) + 0.3 * smooth(-0.085, -0.115, y));
      // Barba de pocos días: mejillas bajas, bigote y mentón, con el borde difuso.
      const beard = Math.max(smooth(-0.036, -0.066, y + 0.5 * Math.max(0, 0.05 - x) * smooth(0.02, 0.05, x)) * smooth(-0.03, 0.01, z), bump(y, -0.047, 0.0075) * smooth(0.032, 0.02, x) * front);
      c = mix(c, STUBBLE, look.beard * beard * (0.24 + 0.26 * grit(px, py, pz)));
      const [dx, dy] = [x - EYE[0], y - EYE[1]];
      if (z > 0.05) {
        c = mix(c, TAN, 0.55 * bump(dx, 0, 0.018) * bump(dy, 0.004, 0.011)); // sombra propia de la cuenca
        const v = clamp(dx / WIDE, -1, 1);
        const rim = Math.abs(dx) < WIDE * 1.06 ? bump(dy, eyelid.up(v), 0.0013 + 0.0004 * f) : 0;
        c = mix(c, [0.02, 0.012, 0.009], rim * (0.55 + 0.35 * f));
        c = mix(c, mix(SKIN, [0.5, 0.16, 0.12], 0.35), 0.5 * bump(dy, eyelid.low(v), 0.0012) * Number(Math.abs(dx) < WIDE));
        // Labios.
        const flesh = Math.min(chain(x, y, z, lips.up, 0.004), chain(x, y, z, lips.low, 0.004));
        c = mix(c, lip, (0.66 + 0.24 * f) * smooth(0.0016, 0.0002, flesh));
        if (!live) c = mix(c, [0.09, 0.03, 0.022], 0.7 * smooth(0.0013, 0.0001, chain(x, y, z, lips.line, 0.002)) );
        else if (x < 0.027 && Math.abs(y + 0.061) < 0.013) c = mix(c, [0.07, 0.016, 0.013], smooth(0.0835 - 14 * x * x, 0.0795 - 14 * x * x, z)); // dentro de la boca
        if (y < -0.03 && Math.hypot(x - 0.0063, y + 0.0355) < 0.0032 && z > 0.092) c = mix(c, [0.06, 0.02, 0.015], 0.8);
        // Base de la ceja; los pelos van encima.
        const t = (x - 0.0125) / 0.0375;
        if (t > -0.12 && t < 1.1) c = mix(c, browTone, (0.72 - 0.12 * f) * bump(y, browAt(t, f), (0.0031 - 0.0011 * f) * (1.1 - 0.62 * t)) * smooth(-0.12, 0.1, t) * smooth(1.1, 0.8, t));
        c = mix(c, TAN, look.crow * 0.5 * bump(x, 0.055, 0.006) * smooth(0.2, 0.9, Math.cos((y - 0.008) * 1100)) * bump(y, 0.008, 0.009)); // patas de gallo
      }
      return mix(c, HAIR, clamp(smooth(0.02, 0.0, z) * smooth(-0.05, -0.02, y) + smooth(0.066, 0.08, y), 0, 1) * 0.92);
    },
  }, follow);

  for (const s of [-1, 1]) {
    const [ex, ey, ez] = place([s * EYE[0], EYE[1], EYE[2]]);
    put(new THREE.SphereGeometry(R, 40, 34).rotateX(Math.PI / 2).translate(ex, ey, ez), {
      kind: KIND.gloss,
      ao: (x, y) => 1.1 - 0.5 * smooth(0.001, 0.0055, y - ey), // el párpado de arriba da sombra
      tint(x, y, z) {
        const r = z > ez ? Math.hypot(x - ex + s * 0.0004, y - ey) / R : 1;
        const a = Math.atan2(y - ey, x - ex);
        const iris = mix(...look.iris, smooth(0.3, 0.5, r)).map((c) => c * (1.15 + 0.35 * Math.sin(a * 17) * Math.sin(a * 7 + 1)));
        if (r < 0.21) return [0.003, 0.003, 0.004];
        const white = mix([0.6, 0.55, 0.5], [0.5, 0.27, 0.22], 0.55 * smooth(0.6, 1, Math.abs(x - ex) / R));
        return mix(iris, white, smooth(0.46, 0.52, r));
      },
    }, live ? live.eye(s) : follow);
    // Pestañas.
    const lash = (out) => Array.from({ length: 13 }, (_, i) => {
      const v = (i / 12) * 1.96 - 0.98;
      const [x, y] = [EYE[0] + v * WIDE, EYE[1] + eyelid.up(v) + 0.0002];
      const depth = Math.sqrt(Math.max(1e-6, (R + 0.0021) ** 2 - (v * WIDE * 0.86) ** 2 - (y - EYE[1]) ** 2));
      return place([s * x, y, EYE[2] + depth + out]);
    });
    put(rope(lash(0), 0.00055 + 0.0004 * f, 24, 5), { color: '#150d0a', kind: cloth, wave: 1 }, follow);
    // Cejas pelo a pelo, tumbadas hacia la sien.
    for (let i = 0; i < 34; i++) {
      const t = (i * 0.618) % 1;
      const x = 0.0125 + 0.036 * t;
      const y = browAt(t, f) + (((i * 0.37) % 1) - 0.5) * (0.0056 - 0.0022 * f) * (1.05 - 0.6 * t);
      const long = 0.0068 - 0.001 * f;
      const rise = 0.004 * (1 - 1.5 * t);
      put(rope([onto(field, s * x, y, 0.0001), onto(field, s * (x + long * 0.5), y + rise * 0.6, 0.0006), onto(field, s * (x + long), y + rise * 0.7, 0.0001)].map(place), 0.00042, 4, 3), { color: look.brows[i % 3], kind: cloth, wave: 1 }, follow);
    }
    addEar(put, s, look, follow, coarse);
  }
}

/** Oreja de una pieza: hélix, antihélix, concha, trago y lóbulo. */
function addEar(put, s, look, follow, coarse) {
  const [bx, by, bz] = [0.0735, CY - 0.006, CZ - 0.013];
  const local = (x, y, z) => { // hacia fuera, arriba, adelante; el borde de atrás se despega
    const [a, b] = [s * x - bx, z - bz];
    return [(a + 0.42 * b) / 1.176, y - by, (b - 0.42 * a) / 1.176];
  };
  const rim = [[0.0035, 0.004, 0.007], [0.003, 0.0195, 0.011], [0.003, 0.0305, 0.0015], [0.0035, 0.02, -0.0145], [0.003, -0.001, -0.0165], [0.002, -0.0165, -0.0095], [0.001, -0.027, 0.0015]].map((p) => [...p, 0.0029]);
  const fold = [[0.0022, 0.019, 0.0015, 0.0022], [0.003, 0.0085, -0.0075, 0.0026], [0.003, -0.0075, -0.0075, 0.0026], [0.002, -0.0155, 0.0005, 0.0024]];
  const field = (x, y, z) => {
    const [u, v, w] = local(x, y, z);
    let d = egg(u, v, w, [-0.0005, 0.001, -0.002], [0.0042, 0.0295, 0.0165]);
    d = carve(d, egg(u, v, w, [0.0065, -0.002, 0.001], [0.0066, 0.0115, 0.0075]), 0.003);
    d = blend(d, chain(u, v, w, rim, 0.003), 0.0035);
    d = blend(d, chain(u, v, w, fold, 0.003), 0.003);
    d = blend(d, egg(u, v, w, [0.0005, -0.0245, 0.0015], [0.0042, 0.0085, 0.0078]), 0.004);
    return blend(d, Math.hypot(u - 0.001, v + 0.005, w - 0.0105) - 0.0036, 0.003);
  };
  const [cx, reach] = [s * (bx + 0.003), 0.019];
  put(mold(field, [cx - reach, by - 0.037, bz - 0.024], [cx + reach, by + 0.037, bz + 0.022], 0.0026 * coarse), {
    kind: KIND.skin, decal: plain, band: 0.35,
    tint(x, y, z) {
      const [u, v, w] = local(x, y, z);
      return mix(tone(look.ear), tone(look.fold), 0.7 * smooth(0.004, -0.001, u) * bump(v, 0, 0.02) * bump(w, -0.001, 0.011));
    },
  }, follow);
}

/** Pelo corto por detrás y a los lados. */
export function addShortHair(put, look) {
  put(surface(150, 24, (u, v) => {
    const a = Math.PI + (u - 0.5) * 3.7;
    const b = 0.08 + v * (1.92 + 0.05 * Math.sin(a * 31) + 0.04 * Math.sin(a * 47));
    const edge = smooth(1, 0.78, v) * smooth(0, 0.05, Math.min(u, 1 - u));
    const r = 0.0056 * edge + 0.0009 * Math.sin(a * 58 + 3 * Math.sin(v * 9)) * edge - 0.0012;
    return place([Math.sin(a) * Math.sin(b) * (0.0745 + r), 0.03 + Math.cos(b) * (0.089 + r), -0.008 + Math.cos(a) * Math.sin(b) * (0.094 + r)]);
  }), { kind: cloth, wave: 1, tint: (x, y, z, u, v) => look.HAIR.map((c) => c * (0.72 + 0.4 * Math.sin(u * 420 + 4 * Math.sin(v * 11)) ** 2)) }, only('head'));
}

/** Melena recogida, trenza y mechones. */
function addLongHair(put, look) {
  const head = only('head');
  const shade = (u, v) => look.HAIR.map((c) => c * (1.0 + 0.9 * Math.sin(u * 60 + v * 25) ** 2));
  put(surface(110, 26, (u, v) => {
    const a = Math.PI + (u - 0.5) * 4.05;
    const b = 0.1 + (2.12 - 0.72 * bump(Math.abs(a - Math.PI), 1.5, 0.24)) * v; // deja libre la oreja
    const edge = smooth(0, 0.06, Math.min(u, 1 - u)) * smooth(1, 0.85, v);
    const r = 0.0115 * edge + 0.0013 * Math.sin(a * 34 + v * 9) * edge - 0.001;
    return place([Math.sin(a) * Math.sin(b) * (0.0755 + r), 0.03 + Math.cos(b) * (0.09 + r), -0.008 + Math.cos(a) * Math.sin(b) * (0.095 + r)]);
  }), { kind: cloth, wave: 1, tint: (x, y, z, u, v) => shade(u * 3, v) }, head);
  put(ball(0.03, 0, 1.592, -0.078, 1.05, 0.85, 0.85, 22), { kind: cloth, wave: 1, tint: (x, y, z) => shade(x * 14, y * 20) }, head); // nudo donde nace la trenza
  const sway = (x, y) => (y > 1.5 ? ['chest', 'head', smooth(1.48, 1.58, y)] : ['spine', 'chest', smooth(1.17, 1.33, y)]);
  put(seal(loft([[0, 1.592, -0.088], [0.004, 1.535, -0.112], [0.012, 1.45, -0.132], [0.026, 1.34, -0.146], [0.036, 1.24, -0.146], [0.04, 1.15, -0.14]], (v, a) => {
    const knots = 1 + 0.2 * Math.cos(2 * a + Math.sin(v * 50) * 1.5) + 0.12 * Math.sin(v * 50 + (Math.sin(a) > 0 ? 1.6 : 0));
    const r = (0.022 - 0.009 * v) * knots * (v > 0.9 ? smooth(1.0, 0.9, v) * 0.9 + 0.02 : 1);
    return [r * 1.15, r * 0.85];
  }, 20, 84), 20), { kind: cloth, wave: 1, tint: (x, y, z, u, v) => (v > 0.87 && v < 0.9 ? tone('#8f3a2c') : shade(u, v * 2)) }, sway);
  for (const s of [-1, 1]) for (const [dx, long, z] of [[0, 0.085, 0.052], [0.003, 0.062, 0.044], [0.0045, 0.074, 0.036]]) {
    put(loft([[s * (0.0655 + dx), 1.678, z], [s * (0.0725 + dx), 1.65, z - 0.004], [s * (0.0735 + dx), 1.678 - long * 0.75, z - 0.01], [s * (0.0695 + dx), 1.678 - long - 0.008, z - 0.006]], (v) => {
      const r = 0.0036 * Math.sin(Math.PI * (0.16 + 0.83 * v));
      return [r * 0.6, r * 1.4];
    }, 7, 14), { kind: cloth, wave: 1, tint: (x, y, z1, u, v) => shade(u, v) }, head);
  }
}

/** Gorra gastada: copa de paneles que llega hasta la visera curva. */
function addCap(put, colors) {
  const head = only('head');
  const [front, side, brim] = colors.map(tone);
  const brimY = (x) => 1.6965 - 3.1 * x * x;
  put(seal(surface(84, 24, (u, v) => {
    const a = (u - 0.5) * TAU;
    const c = Math.cos(a);
    const low = Math.abs(a) < 1.05 ? brimY(0.088 * Math.sin(a)) + 0.001 : 1.679 - 0.012 * smooth(1.05, 2.6, Math.abs(a));
    const end = Math.acos(clamp((low - 1.668) / 0.0965, -1, 1));
    const b = 0.001 + (end - 0.001) * v;
    const seam = 0.0013 * bump(Math.abs(Math.sin(a * 3)), 0, 0.07) * smooth(0.02, 0.2, v) + 0.0011 * Math.sin(a * 5 + v * 7);
    const r = 0.0125 - seam;
    return [Math.sin(a) * Math.sin(b) * (0.0745 + r), 1.668 + Math.cos(b) * (0.084 + r) + 0.008 * smooth(0.4, 1, c) * Math.sin(b) * (1 - v), 0.006 + c * Math.sin(b) * (0.0945 + r)];
  }), 84), {
    kind: cloth, ao: (x, y, z, u, v) => 1 - 0.2 * smooth(0.9, 1, v),
    tint(x, y, z, u, v) {
      const c = mix(front, side, smooth(1.02, 1.07, Math.abs(u - 0.5) * TAU));
      return v < 0.05 ? side : c.map((q) => q * (v > 0.9 ? 0.86 : 1));
    },
  }, head);
  for (const under of [0, 1]) put(surface(34, 14, (u, v) => {
    const a = (u - 0.5) * 2.1;
    const reach = 0.077 * v * Math.max(0, Math.cos(a * 1.49)) ** 0.55;
    const x = Math.sin(a) * (0.0868 + 0.014 * v);
    return [x, brimY(x) - 0.16 * reach - under * 0.0034, 0.005 + Math.cos(a) * 0.1065 + reach];
  }), { kind: cloth, ao: under ? 0.6 : 1, tint: (x, y, z, u, v) => brim.map((c) => c * (under ? 0.8 : v > 0.93 ? 1.5 : 1 + 0.12 * Math.sin(v * 50))) }, head);
}

/** Sombrero de pescador: copa blanda, cinta y ala pespunteada que cae. */
function addHat(put, look) {
  const rim = new THREE.CatmullRomCurve3([[0.001, 0.144], [0.045, 0.145], [0.07, 0.138], [0.083, 0.122], [0.089, 0.09], [0.0925, 0.066], [0.096, 0.055], [0.12, 0.042], [0.147, 0.025], [0.1535, 0.0185], [0.1495, 0.0175], [0.12, 0.035], [0.093, 0.049]].map(([r, y]) => new THREE.Vector3(r, y, 0)));
  put(seal(surface(110, 54, (u, v) => {
    const { x: r, y } = rim.getPoint(v);
    const a = u * TAU + Math.PI;
    const soft = 0.0022 * Math.sin(a * 3 + 0.6) + 0.0013 * Math.sin(a * 7 + v * 9);
    const wide = r + (v < 0.4 ? soft : 0);
    const flop = 0.0035 * Math.sin(a * 2 + 0.8) * smooth(0.1, 0.15, r); // el ala, algo vencida
    return [Math.sin(a) * wide * 0.95, CY + 0.017 + y + soft + flop + 0.007 * Math.abs(Math.sin(a)) * smooth(0.1, 0.15, r), CZ - 0.006 + Math.cos(a) * wide * 1.08];
  }), 110), {
    kind: cloth,
    tint: (x, y, z, u, v) => tone(v > 0.37 && v < 0.47 ? look.band : look.hat).map((c) => c * (v > 0.77 ? 0.8 : 1) * (v > 0.52 && v < 0.74 ? 0.92 + 0.08 * Math.abs(Math.cos(v * 90)) : 1)),
    ao: (x, y, z, u, v) => (v > 0.77 ? 0.7 : 1.05) * (1 - 0.3 * bump(v, 0.475, 0.012)),
  }, only('head'));
}

/** La misma gorra con la visera atrás, para pegar el ojo al visor; algo levantada de la frente. */
const backwards = (put) => (geometry, options, follow) => put(geometry.translate(0, -1.69, -0.006).rotateY(Math.PI).rotateX(-0.24).translate(0, 1.69, 0.006), options, follow);

/** Cabeza entera. cap: colores de la gorra (back: con la visera atrás); sin ellos, el sombrero de `look`. */
export function addPortraitHead(put, look, cap, coarse, back = false) {
  const f = look.f > 0 ? 1 : 0;
  addFace(put, look, f, coarse);
  if (f) addLongHair(put, look); else addShortHair(put, look);
  if (f) addHat(put, look); else addCap(back ? backwards(put) : put, cap);
}
