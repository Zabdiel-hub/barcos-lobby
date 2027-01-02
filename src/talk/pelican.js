// Don Pelícano para los diálogos: busto en 3D con el porte, la ropa y los colores de su dibujo.
// El pico gira en la comisura y estira la bolsa; las alas son brazos con plumas que hacen de manos.
import * as THREE from '../three.js';
import { ball, bump, clamp, egg, loft, mix, smooth, tone } from '../biologist/body.js';
import { mold } from '../captain/sculpt.js';
import { blend, chain, limb } from '../fishing/view/sdf.js';
import { rope, surface } from '../visual/geometry.js';
import { KIND } from '../visual/solidMaterial.js';
import { addBucketHat, addOpenShirt, addTank } from './clothes.js';
import { createArm, createSculptor, cross, unit } from './rig.js';

const TAU = Math.PI * 2;
const [HY, HZ] = [1.79, 0.035];  // centro de la cabeza
const EYE = [0.0475, 0.006, 0.041];
const R = 0.0198;
const HINGE = [HY - 0.022, HZ + 0.03];
const BEAK = { from: [HY - 0.014, HZ + 0.066], way: unit([-0.3, 1]), long: 0.37 };
export const HEAD_AT = [HY, HZ];
const PAINT = {
  crown: tone('#e6c14f'), white: tone('#f1ecdd'), straw: tone('#e3cf95'), brown: tone('#63513f'), nape: tone('#5a2f1c'), face: tone('#5d4f63'), ring: tone('#b5615a'),
  bill: tone('#b8a083'), rose: tone('#c07a58'), hook: tone('#dcb64c'), pouch: tone('#7d3a2a'), blush: tone('#a8553a'), deep: tone('#47241d'), rim: tone('#b99a6c'),
  flight: tone('#30261f'), vane: tone('#6d5a4a'), covert: tone('#85705c'), edge: tone('#b39d86'), dark: [0.0035, 0.002, 0.002],
};
const C = PAINT;
const DOWN = () => [-1, 0];
const SKIN = () => [-2, 0];

const ARMS = {
  L: createArm('L', { shoulder: [0.186, 1.405, -0.012], elbow: [0.262, 1.165, 0.02], wrist: [0.115, 1.1, 0.205], fingers: [-0.85, -0.3, 0.16], palm: [-0.15, -0.2, -1] }),
  R: createArm('R', { shoulder: [-0.186, 1.405, -0.012], elbow: [-0.268, 1.16, -0.02], wrist: [-0.345, 1.33, 0.1], fingers: [-0.2, 1, 0.08], palm: [0.2, -0.05, 1] }),
};
export const BONES = [
  ['hips', null, [0, 0.95, 0]], ['spine', 'hips', [0, 1.08, 0]], ['chest', 'spine', [0, 1.26, 0]],
  ['neck', 'chest', [0, 1.46, -0.012]], ['neck2', 'neck', [0, 1.59, -0.022]], ['head', 'neck2', [0, 1.72, 0.0]],
  ['jaw', 'head', [0, ...HINGE]], ['pouch', 'jaw', [0, HY - 0.05, HZ + 0.15]],
  ...[1, -1].flatMap((s) => [
    [`eye${s > 0 ? 'L' : 'R'}`, 'head', [s * EYE[0], HY + EYE[1], HZ + EYE[2]]],
    [`lid${s > 0 ? 'L' : 'R'}`, 'head', [s * EYE[0], HY + EYE[1], HZ + EYE[2]]],
  ]),
  ...ARMS.L.bones, ...ARMS.R.bones,
];
const nape = (x, y) => {
  if (y < 1.53) return ['chest', 'neck', smooth(1.4, 1.52, y)];
  if (y < 1.655) return ['neck', 'neck2', smooth(1.53, 1.65, y)];
  return ['neck2', 'head', smooth(1.655, 1.755, y)];
};

/** Punto del pico: d a lo largo, off por encima del eje. */
const along = (d, off) => [BEAK.from[0] + BEAK.way[0] * d * BEAK.long + BEAK.way[1] * off, BEAK.from[1] + BEAK.way[1] * d * BEAK.long - BEAK.way[0] * off];

/** tones: otros colores, para los parientes silvestres (src/world/pelican_wild.js). */
export function addHead(put, tones) {
  const C = { ...PAINT, ...tones };
  const field = (x0, y0, z0) => {
    const [x, y, z] = [Math.abs(x0), y0 - HY, z0 - HZ];
    let d = blend(egg(x, y, z, [0, 0.016, -0.006], [0.058, 0.056, 0.07]), egg(x, y, z, [0, -0.012, 0.036], [0.043, 0.038, 0.052]), 0.035);
    d = blend(d, limb(x, y, z, [0, -0.022, -0.02, 0.05], [0, -0.085, -0.036, 0.046]), 0.04);
    d = blend(d, limb(x, y, z, [0.02, 0.03, 0.055, 0.009], [0.047, 0.03, 0.03, 0.01]), 0.016); // ceja
    const e = Math.hypot(x - EYE[0], y - EYE[1], z - EYE[2]);
    d = blend(d, e - R - 0.0034, 0.008);
    return -blend(-d, Math.hypot(x - EYE[0] - 0.0125, y - EYE[1], z - EYE[2] - 0.0115) - 0.0185, 0.0022); // el ojo asoma entero
  };
  const near = (x, y, z) => Math.hypot(Math.abs(x) - EYE[0], y - HY - EYE[1], z - HZ - EYE[2]);
  const paint = (x, y, z) => {
    const [h, f] = [y - HY, z - HZ];
    const grit = 0.5 + 0.5 * Math.sin(x * 310 + 3 * Math.sin(y * 170)) * Math.sin(z * 260 + y * 190);
    let c = mix(C.white, C.crown, clamp(smooth(-0.03, 0.02, h + 0.014 * grit) * smooth(-0.085, -0.02, f) + 0.6 * bump(h, -0.03, 0.03) * smooth(0.0, 0.03, f), 0, 1));
    c = mix(c, C.nape, 0.95 * smooth(-0.02, -0.055, f - 0.35 * Math.min(0, h + 0.02) + 0.008 * grit)); // nuca castaña
    c = mix(c, C.face, 0.95 * smooth(0.05, 0.064, f + 0.1 * Math.max(0, -h) - 0.3 * Math.max(0, h - 0.02)));
    c = mix(c, C.face, 0.8 * smooth(0.04, 0.032, near(x, y, z)));
    return mix(c, C.ring, 0.92 * smooth(0.032, 0.029, near(x, y, z)) * (0.75 + 0.25 * grit));
  };
  put(mold(field, [-0.085, HY - 0.15, HZ - 0.105], [0.085, HY + 0.09, HZ + 0.115], 0.0036), {
    kind: KIND.feather, ao: 1.12,
    decal: (u, v, x, y, z) => (near(x, y, z) < 0.031 || z - HZ > 0.062 - 0.35 * Math.max(0, y - HY) ? [-2, 0] : [-1, 0]),
    tint: paint,
  }, (x, y) => nape(x, y));

  for (const s of [-1, 1]) {
    const k = s > 0 ? 'L' : 'R';
    const [ex, ey, ez] = [s * EYE[0], HY + EYE[1], HZ + EYE[2]];
    const look = unit([s * 0.72, 0.02, 0.7]); // hacia dónde mira el ojo en reposo
    put(new THREE.SphereGeometry(R, 48, 60).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...look))).translate(ex, ey, ez), {
      kind: KIND.gloss, ao: 1.3,
      tint(x, y, z) {
        const d = [(x - ex) / R, (y - ey) / R, (z - ez) / R];
        const a = Math.acos(clamp(d[0] * look[0] + d[1] * look[1] + d[2] * look[2], -1, 1));
        const fleck = 1 + 0.12 * Math.sin(Math.atan2(d[1], d[2] * look[0] - d[0] * look[2]) * 23);
        if (a < (C.pupil ?? 0.3)) return [0.004, 0.004, 0.005];
        const iris = mix([0.72, 0.56, 0.2], [0.86, 0.8, 0.55], smooth(0.3, 0.62, a)).map((c) => c * fleck);
        return mix(iris, C.around ?? [0.25, 0.1, 0.08], C.around ? smooth(0.7, 0.8, a) : smooth(0.84, 0.98, a));
      },
    }, `eye${k}`);
    // Anillo de piel rosada con pliegues.
    const A = unit(cross([0, 1, 0], look));
    const up = cross(look, A);
    for (const [r, thick, out, color] of [[0.0192, 0.0027, 0.0088, '#c0675d'], [0.0235, 0.0025, 0.0035, '#9a4f4f']]) put(rope(Array.from({ length: 37 }, (_, i) => {
      const a = (i / 36) * TAU;
      const q = r * (1 + 0.02 * Math.sin(a * 5));
      return [ex, ey, ez].map((c, j) => c + look[j] * out + A[j] * Math.cos(a) * q + up[j] * Math.sin(a) * q * 0.96);
    }), thick, 72, 8), { color, kind: KIND.feather, decal: SKIN, ao: 1.1 }, 'head');
    // Párpado de arriba, recogido hasta que parpadea: gira sobre el eje horizontal del ojo.
    put(surface(36, 18, (u, v) => {
      const az = (u - 0.5) * 2.9;
      const el = 0.78 + v * 1.25;
      const r = R + 0.0011;
      const [a, b, c] = [Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(az) * Math.cos(el) * r];
      return [ex, ey, ez].map((o, j) => o + A[j] * a + up[j] * b + look[j] * c);
    }), { kind: KIND.feather, decal: SKIN, ao: 1.1, tint: (x, y, z, u, v) => mix(tone('#c98a7c'), tone('#4a2c2c'), smooth(0.08, 0.01, v)) }, `lid${k}`);
  }
  // Para cubrirla de plumón: su campo, su color y si ahí hay piel.
  return { field, paint, bare: (x, y, z) => near(x, y, z) < 0.034 || z - HZ > 0.056 - 0.35 * Math.max(0, y - HY) };
}

export function addBeak(put, tones) {
  const C = { ...PAINT, ...tones };
  const kind = KIND.feather;
  // Parte de arriba: lomo, flancos y el gancho de la punta.
  put(surface(40, 80, (u, v) => {
    const a = u * TAU;
    const c = Math.cos(a);
    const wide = (0.0345 * (1 - 0.5 * v) * (0.78 + 0.3 * smooth(0.45, 0.85, v)) + 0.008 * smooth(0.12, 0, v)) * Math.sqrt(smooth(1.015, 0.93, v)) + 0.0008;
    const thick = (0.026 * (1 - 0.62 * v) + 0.011 * smooth(0.16, 0, v)) * Math.sqrt(smooth(1.02, 0.94, v)) + 0.0016;
    const hook = -0.031 * smooth(0.885, 1, v) ** 1.7;
    const ridge = 0.0045 * bump(Math.sin(a), 0, 0.3) * (c > 0 ? 1 : 0) * (1 - v);
    const [y, z] = along(v, (c > 0 ? c ** 0.9 * thick + ridge : c * thick * 0.28) + hook);
    return [Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.85 * wide, y, z];
  }), {
    kind, decal: SKIN, ao: (x, y, z, u) => 1.12 - 0.4 * smooth(-0.1, -0.5, Math.cos(u * TAU)),
    tint(x, y, z, u, v) {
      const c = Math.cos(u * TAU);
      if (c < -0.2 && v < 0.9) return C.dark;              // paladar: oscuro como un agujero
      let t = mix(mix(C.bill, tone('#cdb99b'), 0.6 * smooth(0.35, 1, c)), C.rose, 0.85 * smooth(0.25, 0.8, v) * smooth(1.0, 0.2, c));
      t = mix(t, C.face, 0.75 * smooth(0.11, 0.0, v) * smooth(1.1, 0.3, c));
      t = mix(t, C.deep, 0.35 * bump(c, 0.42, 0.06) * smooth(0.05, 0.15, v) * smooth(0.95, 0.85, v)); // surco a lo largo
      return mix(t, C.hook, smooth(0.9, 0.935, v));
    },
  }, 'head');

  // Mandíbula: dos varas que se juntan en la punta y la bolsa de piel entre ellas.
  const halfWide = (v) => (0.034 * (1 - 0.46 * v) + 0.006 * smooth(0.15, 0, v)) * Math.sqrt(smooth(1.02, 0.9, v)) + 0.0012;
  const rim = (s, v, off = 0) => {
    const [y, z] = along(v * 0.965 - 0.02, -0.0125 - 0.004 * v + off);
    return [s * halfWide(v), y, z];
  };
  for (const s of [-1, 1]) put(loft(Array.from({ length: 15 }, (_, i) => rim(s, i / 14)), (v) => {
    const r = (0.0062 - 0.0016 * v) * Math.sqrt(smooth(1.01, 0.97, v) + 0.01);
    return [r * 0.8, r * 1.15];
  }, 14, 60), { kind, decal: SKIN, ao: 1.1, tint: (x, y, z, u, v) => mix(mix(mix(C.face, C.rim, smooth(0.02, 0.14, v)), C.hook, smooth(0.88, 0.95, v)), C.dark, smooth(0.0006, -0.0016, s * x - halfWide(v)) * smooth(0.96, 0.9, v)) }, 'jaw');
  put(ball(0.0062, 0, ...along(0.948, -0.0165), 1.25, 0.8, 1.9, 20), { kind, decal: SKIN, tint: () => C.hook }, 'jaw');

  const pouchFollow = (x, y, z) => {
    const back = smooth(HZ + 0.06, HZ - 0.02, z);               // pegada a la garganta
    const low = smooth(0.012, 0.055, along(clamp((z - BEAK.from[1]) / (BEAK.way[1] * BEAK.long), 0, 1), 0)[0] - y);
    const t = smooth(1.66, 1.75, y);
    return [['head', back * t], ['neck2', back * (1 - t)], ['jaw', (1 - back) * (1 - 0.55 * low)], ['pouch', (1 - back) * 0.55 * low]];
  };
  const sag = (v) => 0.017 + 0.082 * Math.sin(Math.PI * clamp(0.3 + 0.74 * v, 0, 1)) ** 1.25 * (1 - 0.35 * v);
  put(surface(48, 80, (u, v) => {
    const a = (u - 0.5) * Math.PI;
    const d = v * 0.965 - 0.02 - 0.1 * (1 - v) ** 6 * Math.cos(a);
    const wave = 0.0012 * Math.sin(u * 46) * Math.sin(Math.PI * v) * Math.cos(a);
    const [y, z] = along(d, -0.0135 - 0.004 * v - Math.cos(a) ** 0.85 * sag(v) - wave);
    return [Math.sin(a) * (halfWide(v) * (1 - 0.0) + 0.006 * Math.sin(2 * Math.abs(a)) * Math.sin(Math.PI * v)), y, z];
  }), {
    kind, decal: SKIN, glow: 0.35, ao: 1.05,
    tint(x, y, z, u, v) {
      const side = Math.abs(u - 0.5) * 2;
      const vein = smooth(0.72, 0.98, Math.sin(u * 62 + 2.2 * Math.sin(v * 13)) * 0.5 + 0.5);
      let t = mix(mix(C.pouch, C.blush, 0.55 * smooth(0.25, 0.9, v)), C.deep, 0.42 * vein + 0.25 * smooth(0.5, 0.0, side) * smooth(0.5, 0.1, v));
      t = mix(t, C.face, 0.7 * smooth(0.12, 0, v));
      return mix(t, C.rim, 0.75 * smooth(0.84, 0.98, side));
    },
  }, pouchFollow);
  // Interior de la boca: un forro casi negro, hundido, para que se vea como un hueco.
  put(surface(24, 60, (u, v) => {
    const a = (u - 0.5) * Math.PI;
    const [y, z] = along(v * 0.95 - 0.02, -0.0125 - 0.004 * v - Math.cos(a) * sag(v) * 0.35);
    return [Math.sin(a) * (halfWide(v) - 0.001), y, z];
  }), { kind: KIND.feather, decal: DOWN, ao: 0.25, tint: () => C.dark }, 'jaw');
  // Garganta: cierra el fondo, detrás de la comisura.
  put(ball(0.02, 0, HY - 0.027, HZ + 0.066, 1.6, 0.95, 1.35, 24), { kind: KIND.feather, decal: DOWN, ao: 0.25, tint: () => C.dark }, 'head');
}


function addNeck(put) {
  const shade = (y, u) => {
    const a = Math.min(u, 1 - u) * 2;      // 0 delante, 1 en la nuca
    const tuft = 0.02 * Math.sin(u * 47) + 0.012 * Math.sin(u * 101 + y * 30);
    const edge = 1.545 - 0.075 * bump(a, 0, 0.22) + tuft; // pico blanco que baja por delante
    let c = mix(C.brown, C.white, smooth(edge - 0.012, edge + 0.016, y));
    c = mix(c, C.straw, 0.75 * bump(a, 0, 0.2) * smooth(1.6, 1.52, y) * smooth(1.44, 1.5, y));
    return mix(c, C.nape, 0.95 * smooth(0.4, 0.56, a + 1.6 * tuft) * smooth(1.47, 1.53, y)); // el pardo lleva castaña la nuca
  };
  const line = [[0, 1.37, -0.01], [0, 1.47, -0.006], [0, 1.555, -0.012], [0, 1.64, -0.016], [0, 1.715, -0.006], [0, 1.77, 0.008]];
  put(loft(line, (v, a) => {
    const r = 0.052 + 0.05 * (1 - smooth(0.05, 0.5, v)) + 0.003 * smooth(0.75, 1, v);
    const shag = 0.001 * Math.sin(a * 17 + 5 * Math.sin(v * 21)) * Math.sin(v * 60 + a * 3) + 0.0007 * Math.sin(a * 31 - v * 44);
    return [r * 0.97 + shag, r * 1.02 + shag];
  }, 48, 44), {
    kind: KIND.feather, decal: DOWN, ao: 1.08,
    tint: (x, y, z, u) => shade(y, u),
  }, nape);
  // Plumón: plumitas estrechas en teja por todo el cuello, con el color del sitio donde nacen.
  const spine = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p)));
  const many = 640;
  const girth = (v) => 0.0518 + 0.05 * (1 - smooth(0.05, 0.5, v)) + 0.003 * smooth(0.75, 1, v);
  const span = spine.getLength();
  for (let i = 0; i < many; i++) {
    const v = 0.97 - 0.85 * ((i + 0.5) / many);
    const a = i * 2.39996;
    const o = spine.getPoint(v);
    const r = girth(v);
    const flare = 0.16 + 1.45 * Math.max(0, (girth(v - 0.03 / span) - r) / 0.03); // sigue el ensanche del cuello, sin hundirse
    const n = [Math.sin(a), 0, Math.cos(a)];
    const base = [o.x + n[0] * r * 0.97, o.y, o.z + n[2] * r * 1.02];
    if (base[1] > HY - 0.055 && n[2] > 0.25) continue; // ahí está la bolsa del pico
    const wobble = Math.sin(i * 12.9);
    const u = (a / TAU) % 1;
    const own = 0.9 + 0.16 * ((i * 0.377) % 1);
    addFeather(put, nape, {
      base, dir: [n[0] * flare + 0.14 * wobble * n[2], -1, n[2] * flare - 0.14 * wobble * n[0]], face: n,
      long: 0.029 + 0.004 * wobble + 0.01 * smooth(0.45, 0.15, v), wide: 0.0115 + 0.006 * smooth(0.45, 0.15, v), curve: 0.1, tiny: true,
      paint: () => shade(base[1] - 0.012, u).map((c) => c * own),
    });
  }
}


/** Una pluma: lámina con raquis, curvada hacia el dorso. */
let count = 0;
function addFeather(put, follow, { base, dir, face, long, wide, curve = 0.06, dark = 0, fine = false, tiny = false, paint }) {
  const D = unit(dir);
  const S = unit(cross(D, face));
  const N = cross(S, D);
  const n = ++count;
  const seed = (n * 0.618) % 1;
  const [nu, nv] = fine ? [10, 26] : tiny ? [4, 7] : [6, 11];
  const tip = Math.max(0.3, 1 - (0.95 * wide) / long); // la punta es casi medio círculo
  const near = (v) => 1 - (1 - v) ** 1.9;  // más filas de vértices en la punta, para que salga redonda
  put(surface(nu, nv, (u, q) => {
    const v = near(q);
    const k = (u - 0.5) * 2;
    const round = Math.sqrt(Math.max(0, 1 - (Math.max(0, v - tip) / (1 - tip)) ** 2.2)) * (1 - 0.2 * smooth(0.35, 1, v));
    const half = (wide / 2) * (0.35 + 0.65 * smooth(0, 0.3, v)) * round * (k > 0 ? 1.08 : 0.92);
    const notch = 1 - (fine ? 0.05 : 0.03) * smooth(0.75, 1, Math.sin(v * 23 + seed * 20)) * Math.abs(k) ** 4;
    const h = -curve * long * v * v - 0.035 * wide * k * k + 0.0009 * Math.max(0, 1 - 5 * Math.abs(k)) * (1 - v);
    const bend = 0.07 * long * v * v * (seed - 0.5);
    return base.map((b, i) => b + D[i] * long * v + S[i] * (k * half * notch + bend) + N[i] * h);
  }), {
    kind: KIND.feather, decal: (u, v) => [n + 0.002 + u * 0.996, 2 * n + 0.02 + near(v) * 0.94],
    ao: (x, y, z, u, v) => 0.5 + 0.56 * smooth(0.1, 0.62, near(v)), // la tapa la hilera de encima
    tint(x, y, z, u, q) {
      const v = near(q);
      const k = Math.abs(u - 0.5) * 2;
      if (paint) return paint(x, y, z, k, v);
      let c = mix(mix(C.covert, C.vane, 0.35 + 0.4 * seed), C.flight, clamp(dark * (0.7 + 0.3 * v), 0, 1));
      return mix(c, C.edge, (fine ? 0.35 : 0.6) * Math.max(smooth(0.84, 1, k) * smooth(0.3, 0.7, v), smooth(0.95, 1, v))); // filo claro: separa cada pluma de la siguiente
    },
  }, follow);
}

/** Ala que hace de brazo: cuerpo de plumón, dedos de plumas largas y hileras que cuelgan del antebrazo. */
function addWing(put, arm, { open }) {
  const on = (t) => arm.elbow.map((c, i) => c + (arm.wrist[i] - c) * t);
  const upper = (t, r) => [...arm.elbow.map((c, i) => c + (arm.shoulder[i] - c) * t), r];
  const bones = [upper(0.6, 0.041), upper(0.2, open ? 0.033 : 0.042), [...on(0.05), open ? 0.029 : 0.046], [...on(0.45), open ? 0.038 : 0.042], [...on(0.9), 0.031]];
  const field = (x, y, z) => {
    const [u, v, w] = arm.toHand(x, y, z);
    let d = chain(x, y, z, bones, 0.006);
    return blend(d, limb(u * 0.62, v, w, [0, 0, 0, 0.022], [-0.002, 0.062, 0, 0.0165]), 0.025);
  };
  const points = [upper(0.6, 0), arm.elbow, arm.wrist, arm.place(0, 0.08, 0)];
  const min = [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i])) - 0.065);
  const max = [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i])) + 0.065);
  put(mold(field, min, max, 0.008), {
    kind: KIND.feather, ao: 1.05,
    decal: DOWN,
    tint(x, y, z) {
      return mix(C.brown, C.covert, 0.7 * smooth(-0.16, 0.03, arm.toHand(x, y, z)[1]));
    },
  }, arm.follow);

  const { U, V, W } = arm;
  const front = open ? W : W.map((c) => -c);  // cara que ve la cámara
  const k = arm === ARMS.L ? 'L' : 'R';
  const inHand = (a) => V.map((c, i) => c * Math.cos(a) + U[i] * Math.sin(a));
  // Línea del ala: s va de la punta de la mano (0) al codo (1), y todas las hileras nacen de ella.
  const WRIST = 0.38;
  const root = (s) => (s < WRIST ? arm.place(0.008 - 0.016 * (s / WRIST), 0.072 * (1 - s / WRIST), 0) : on(1 - 1.04 * ((s - WRIST) / (1 - WRIST))));
  const ways = open
    ? [inHand(0.3), inHand(-0.3), inHand(-0.85), inHand(-1.35), unit([-0.9, -0.42, -0.05]), unit([-0.62, -0.8, -0.05]), unit([-0.3, -0.95, -0.05])]
    : [inHand(0.02), inHand(-0.38), inHand(-0.72), inHand(-1.02), unit([-0.24, -1, 0.1]), unit([-0.04, -1, 0.06]), unit([0.2, -1, 0.02])];
  // Hacia fuera de la piel: en la mano, su cara; en el antebrazo, perpendicular al hueso, que viene hacia la cámara.
  const F = unit(arm.wrist.map((c, i) => c - arm.elbow[i]));
  const lean = front.reduce((t, c, i) => t + c * F[i], 0);
  const skin = unit(front.map((c, i) => c - F[i] * lean));
  const outAt = (s) => unit(front.map((c, i) => c + (skin[i] - c) * smooth(WRIST - 0.1, WRIST + 0.12, s)));
  const wayAt = (s) => {
    const q = clamp(s, 0, 1) * (ways.length - 1);
    const i = Math.min(ways.length - 2, Math.floor(q));
    const t = smooth(0, 1, q - i) * 0.4 + (q - i) * 0.6;
    return unit(ways[i].map((c, j) => c + (ways[i + 1][j] - c) * t));
  };
  const thick = (s) => (s < WRIST ? 0.019 + 0.012 * (s / WRIST) ** 2 : 0.031 + (open ? 0.009 * bump(s, 0.68, 0.3) : 0.015 * smooth(WRIST, 0.75, s)));
  const reach = (s) => 0.23 - 0.03 * bump(s, 0, 0.07) - 0.1 * smooth(0.12, 0.62, s) - 0.012 * smooth(0.8, 1, s);
  const followAt = (s) => {
    const h = smooth(WRIST + 0.1, WRIST - 0.06, s);
    return (x, y, z) => {
      const t = smooth(0.06, 0.17, Math.hypot(...[x, y, z].map((c, i) => c - arm.wrist[i])));
      return [[`fore${k}`, 1 - h], [`hand${k}`, h * (1 - t)], [`fan${k}`, h * t]].filter(([, w]) => w > 1e-3);
    };
  };
  // Plumas menudas alrededor del brazo, desde la manga hasta el codo, y en la base de la mano.
  const U2 = unit(arm.elbow.map((c, i) => c - arm.shoulder[i]));
  const ahead = [0, 0, 1];
  const A = unit(cross(U2, ahead));
  const B = cross(A, U2);
  for (let i = 0; i < 190; i++) {
    const q = (i + 0.5) / 190;
    const t = 0.6 - 0.56 * q;          // de arriba abajo: cada una tapa la raíz de la siguiente
    const a = (((i * 0.618) % 1) - 0.5) * 5.2; // casi toda la vuelta
    const n = A.map((c, j) => c * Math.sin(a) + B[j] * Math.cos(a));
    const base = upper(t, 0).slice(0, 3).map((c, j) => c + n[j] * ((open ? 0.0345 + 0.008 * smooth(0.2, 0.55, t) : 0.0425) + 0.0015 + 0.006 * q));
    addFeather(put, arm.follow, { base, dir: U2.map((c, j) => c + (0.05 + 0.15 * smooth(0.1, 0.5, q)) * (1 + 0.35 * Math.sin(i * 5.3)) * n[j]), face: n, tiny: true, long: 0.058 + 0.009 * Math.sin(i * 3.7), wide: 0.026, curve: 0.13, dark: 0.2 + (open ? 0.55 * q : 0) + 0.14 * Math.sin(i * 2.3) });
  }
  // El codo: plumitas que lo rodean y se tienden hacia el borde del ala, sin puntas al aire.
  const tipOut = open ? outAt(1) : unit(U2.map((c, j) => c - F[j])); // abierta se ve de frente; cerrada, por la punta
  const sweep = wayAt(0.97);
  const E1 = unit(sweep.map((c, j) => c - tipOut[j] * sweep.reduce((q, w, m) => q + w * tipOut[m], 0)));
  const E2 = cross(tipOut, E1);
  for (let i = 0; i < (open ? 60 : 120); i++) {
    const far = (open ? 0.5 : 1.15) - (open ? 1.7 : 2.5) * ((i + 0.5) / (open ? 60 : 120));           // del borde del ala hacia dentro, en teja
    const wide = (((i * 0.618) % 1) - 0.5) * 3.3;
    const n = unit(tipOut.map((c, j) => c * Math.cos(far) * Math.cos(wide) + E1[j] * Math.sin(far) + E2[j] * Math.cos(far) * Math.sin(wide)));
    const lie = E1.map((c, j) => c - n[j] * n.reduce((q, w, m) => q + w * E1[m], 0));
    addFeather(put, arm.follow, { base: arm.elbow.map((c, j) => c + n[j] * (open ? 0.0295 : 0.0488)), dir: unit(lie).map((c, j) => c + 0.02 * n[j] + (open ? 0.9 * E1[j] : 0)), face: n, tiny: true, long: (open ? 0.044 : 0.033) + 0.004 * Math.sin(i * 2.9), wide: 0.0215, curve: open ? 0.14 : 0.3, dark: (open ? 0.3 : 0.16) + 0.12 * Math.sin(i * 1.7) });
  }
  // La mano, envuelta: desde la muñeca hasta la raíz de las remeras, también por el canto de arriba.
  for (let i = 0; i < 120; i++) {
    const v = 0.07 - 0.125 * ((i + 0.5) / 120);
    const a = (open ? 0.35 : -0.35) + (open ? 1.8 : 2.5) * ((i * 0.618) % 1);
    const n = front.map((c, j) => c * Math.cos(a) + U[j] * Math.sin(a));
    const r = 0.022 + 0.013 * smooth(0.02, -0.03, v);
    const edge = 0.0375 + 0.003 * bump(v, 0, 0.04);
    const base = arm.place(edge * Math.sin(a), v, 0).map((c, j) => c + front[j] * r * Math.cos(a));
    addFeather(put, arm.follow, { base, dir: V.map((c, j) => c - U[j] * (0.3 - 0.18 * Math.sin(a)) + 0.07 * n[j]), face: n, tiny: true, long: 0.04 + 0.006 * Math.sin(i * 3.1), wide: 0.0205, curve: 0.16, dark: 0.1 + 0.1 * Math.sin(i * 2.7) });
  }
  // Canto de arriba del antebrazo: plumas cortas que lo rodean y bajan hacia las hileras.
  for (let i = 0; i < 130; i++) {
    const from = WRIST + (open ? 0.1 : -0.06);
    const s = from + (1 - from) * ((i * 0.618) % 1);
    const a = (open ? 2.3 : 1.75) - (open ? 1.75 : 1.2) * ((i + 0.5) / 130);      // de detrás hacia delante: cada una tapa la raíz de la siguiente
    const out = outAt(s);
    const down = wayAt(s);
    const low = unit(down.map((c, j) => c - out[j] * down.reduce((t, q, m) => t + q * out[m], 0)));
    const n = out.map((c, j) => c * Math.cos(a) - low[j] * Math.sin(a));
    const along = out.map((c, j) => c * Math.sin(a) + low[j] * Math.cos(a));
    const base = root(s).map((c, j) => c + n[j] * (thick(s) * 1.02 + 0.005 * smooth(WRIST + 0.12, WRIST, s)));
    addFeather(put, arm.follow, { base, dir: along.map((c, j) => c + F[j] * (open ? 0.05 : 0.5) + 0.1 * n[j]), face: n, tiny: true, long: 0.037 + 0.005 * Math.sin(i * 3.3), wide: 0.021, curve: 0.3, dark: 0.12 + 0.12 * Math.sin(i * 1.9) });
  }
  // Álula: las plumas cortas del canto, pegadas a la primera remera.
  for (let i = 0; i < 4; i++) {
    const a = (open ? 0.27 : 0.08) - 0.05 * i;
    addFeather(put, followAt(0.05), { base: arm.place(0.019 - 0.004 * i, 0.034 - 0.006 * i, 0).map((c, j) => c + front[j] * (0.009 + 0.0035 * i)), dir: inHand(a), face: front, long: 0.118 - 0.016 * i, wide: 0.027, curve: 0.08, dark: 0.55 - 0.1 * i });
  }

  // Hileras en teja, de abajo arriba: remeras, coberteras grandes, medianas y dos de pequeñas que se funden con el plumón.
  const ROWS = [
    { n: 25, end: 1, from: 0.02, wide: 0.037, dark: 0.72, fine: true },
    { n: 29, end: 0.52, from: 0.02, wide: 0.029, dark: 0.34 },
    { n: 29, end: 0.335, from: -0.02, wide: 0.026, dark: 0.16 },
    { n: 27, end: 0.2, from: -0.07, wide: 0.0225, dark: 0.05, skip: 0.14 },
    { n: 25, end: 0.07, from: -0.16, wide: 0.0205, dark: 0, skip: 0.3 },
    { n: 27, end: -0.07, from: -0.29, wide: 0.0195, dark: 0.1, skip: 0.36 },
  ];
  ROWS.forEach((row, r) => {
    if (r === 5 && !open) return; // ahí el antebrazo viene de frente y se verían de canto
    for (let i = 0; i < row.n; i++) {
      // Las primarias se abren más que las del antebrazo.
      const loose = r ? 0.16 * Math.sin(i * 7.3 + r * 2.1) : 0;
      const s = clamp((i + (r % 2) * 0.5 + loose) / (row.n - 0.5), 0, 1) ** 0.86;
      if (s < (row.skip ?? 0) || (r && !open && s > 0.985)) continue; // en la mano no caben las más pequeñas
      const out = outAt(s);
      const raw = wayAt(s);
      const sink = raw.reduce((t, c, j) => t + c * out[j], 0) * smooth(WRIST - 0.1, WRIST + 0.12, s);
      const d = unit(raw.map((c, j) => c - out[j] * sink)); // pegada al brazo, sin hundirse en él
      const full = reach(s) * (1 - (r ? (open ? 0 : 0.3) : 0.12) * smooth(0.84, 1, s)) * (1 + (r ? 0.07 : 0.025) * Math.sin(i * 5.1 + r));
      const [a, b] = [row.from * full, row.end * full];
      const t = thick(s);
      const lift = (q) => t * 1.04 * Math.exp(-((q / (1.3 * t)) ** 2)) + 0.0026 * r;
      const [la, lb] = r ? [lift(a), lift(b)] : [-0.004, -0.002];
      const o = root(s);
      const base = o.map((c, j) => c + d[j] * a + out[j] * la);
      const end = o.map((c, j) => c + d[j] * b + out[j] * lb);
      const way = end.map((c, j) => c - base[j]);
      const across = unit(cross(d, out));
      const over = out.map((c, j) => c + across[j] * (open ? 0.16 : -0.16)); // cada pluma monta sobre la siguiente
      addFeather(put, followAt(s), { base, dir: way, face: over, long: Math.hypot(...way), wide: row.wide * (r ? 1 : 1 - 0.1 * s), dark: row.dark - (r ? 0 : 0.14 * s), curve: r ? 0.05 : 0.07, fine: row.fine });
    }
  });
}

export function buildPelican
() {
  const { put, build } = createSculptor(BONES);
  addHead(put);
  addBeak(put);
  addNeck(put);
  const hat = addBucketHat(put, { at: [HY - 0.002, HZ - 0.016], size: 0.94, tilt: -0.12, stains: 0.8 }, 'head');
  // Los dos anzuelos prendidos en la cinta, a cada lado para que se vean mire hacia donde mire.
  for (const s of [-1, 1]) for (const [a, turn] of [[0.55, 1], [0.95, -1]]) {
    const shape = [[0, 0.036], [0, 0.02], [0, -0.004], [0.004, -0.013], [0.011, -0.0155], [0.0175, -0.011], [0.0185, -0.001]];
    const at = ([q, d]) => {
      const p = hat(s * a + (turn * q) / 0.085, 0.4, 0.0052);
      return [p[0], p[1] + d, p[2]];
    };
    put(rope(shape.map(at), 0.0015, 40, 8), { color: '#77746c', kind: KIND.metal }, 'head');
    const [x, y, z] = at([0, 0.039]);
    put(new THREE.TorusGeometry(0.0032, 0.0011, 8, 18).rotateY(s * a).translate(x, y, z), { color: '#77746c', kind: KIND.metal }, 'head');
    const tip = at([0.0185, -0.001]);
    put(new THREE.ConeGeometry(0.0023, 0.007, 8).translate(tip[0], tip[1] + 0.002, tip[2]), { color: '#77746c', kind: KIND.metal }, 'head');
  }
  addTank(put, 0.75);
  addOpenShirt(put, ARMS);
  addWing(put, ARMS.R, { open: true });
  addWing(put, ARMS.L, { open: false });
  return build();
}
