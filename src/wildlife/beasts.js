// Animales salvajes esculpidos y con esqueleto. Miden 1 de largo y miran a +Z, como los peces.
// Ballena jorobada (Megaptera novaeangliae), cocodrilo americano (Crocodylus acutus) y
// tiburón martillo común (Sphyrna lewini): los tres viven en el Golfo Dulce.
import * as THREE from '../three.js';
import { curve } from '../fishing/view/curve.js';
import { blend, limb, meshField } from '../fishing/view/sdf.js';
import { bakeOcclusion } from '../visual/bake.js';
import { createBuilder, rope, surface } from '../visual/geometry.js';
import { addOutline, castsShadow } from '../visual/living.js';
import { createRig, limbAt, rigid, spineAt } from '../visual/rig.js';
import { KIND, createSolidMaterial } from '../visual/solidMaterial.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (hex) => new THREE.Color(hex).toArray();
const noise = (x, y, z) => 0.5 + 0.25 * (Math.sin(x * 61 + 3 * Math.sin(z * 23)) + Math.sin(y * 83 + z * 47 + 2 * Math.sin(x * 37)));
const bump = (v, at, wide) => Math.exp(-(((v - at) / wide) ** 2));

/**
 * largo: metros en el mundo (escala de la panga) · sway: amplitud, ondas por largo ·
 * stiff: parte del cuerpo que no ondula. El agua dibuja la sombra con los mismos números.
 */
export const BEASTS = {
  crocodile: { length: 1.65, sway: [0.085, 7.5], stiff: 0.3 },
  shark: { length: 1.35, sway: [0.05, 6.5], stiff: 0.32 },
  whale: { length: 5.8, sway: [0.062, 3.1], stiff: 0.4 },
};
const HIDE = { color: 0xffffff, kind: KIND.hide, bone: spineAt };

/** Cuerpo por secciones, de la altura s = from a to. relief(s, ángulo): músculos, placas y pliegues. */
function body({ add }, { top, bottom, half, square = 1, relief = () => 0, rings = 96, around = 48, from = 0, to = 1, ...skin }) {
  const [t, b, w] = [top, bottom, half].map(curve);
  add(surface(rings, around, (u, v) => {
    const s = from + (to - from) * u ** 1.1;
    const a = v * Math.PI * 2;
    const c = Math.cos(a);
    const n = Math.sin(a);
    const tall = (t(s) + b(s)) / 2;
    const pow = (x) => Math.sign(x) * Math.abs(x) ** square;
    const out = 1 + relief(s, a) / Math.max(0.02, tall);
    const close = u === 0 ? 0 : 1; // el hocico se cierra en un punto
    return [pow(n) * w(s) * close * out, (t(s) - b(s)) / 2 + pow(c) * tall * close * out, 0.5 - s + (u === 0 ? 0.004 : 0)];
  }), { ...HIDE, ...skin });
  return { t, b, w };
}

/** Aleta con grosor: base, dirección del largo, dirección de la cuerda (hacia atrás) y perfil. La raíz se ensancha y se funde con el cuerpo. */
function fin({ add }, { at, span, back, length, chord, sweep = () => 0, thick = 0.12, steps = 20, bump: nick = () => 0, flare = 1, ...skin }) {
  const [S, B] = [span, back].map((v) => new THREE.Vector3(...v).normalize());
  const N = new THREE.Vector3().crossVectors(S, B).normalize();
  const width = curve(chord);
  add(surface(steps, 18, (u, v) => {
    const a = v * Math.PI * 2;
    const root = flare * Math.max(0, 1 - u / 0.2) ** 2;
    const c = width(u) * (1 + 0.3 * root);
    const x = (0.5 - 0.5 * Math.cos(a)) * c + sweep(u) + (Math.cos(a) > 0 ? -nick(u) : 0) - 0.15 * root * width(u);
    const y = Math.sin(a) * thick * (1 + 1.6 * root) * c * 0.5 * (1 - 0.55 * (0.5 - 0.5 * Math.cos(a)));
    return [0, 1, 2].map((i) => at[i] + S.getComponent(i) * u * length + B.getComponent(i) * x + N.getComponent(i) * y);
  }), { ...HIDE, ...skin });
}
const ball = (rx, ry, rz, x, y, z, n = 16) => new THREE.SphereGeometry(1, n, Math.ceil(n * 0.7)).scale(rx, ry, rz).translate(x, y, z);

function buildWhale() {
  const builder = createBuilder();
  const DARK = rgb(0x2a3640);
  const GREY = rgb(0x586873);
  const PALE = rgb(0xc9c8bd);
  // Comisura: del morro baja despacio y cae detrás, bajo el ojo.
  const mouth = (s) => -0.004 - 0.05 * s - 0.03 * smooth(0.1, 0.19, s);
  const { t, b: belly, w } = body(builder, {
    top: [[0, 0.004], [0.04, 0.02], [0.12, 0.038], [0.19, 0.052], [0.32, 0.076], [0.47, 0.082], [0.62, 0.066], [0.77, 0.04], [0.89, 0.02], [0.97, 0.009]],
    bottom: [[0, 0.012], [0.04, 0.05], [0.12, 0.092], [0.24, 0.115], [0.38, 0.108], [0.55, 0.076], [0.74, 0.042], [0.88, 0.021], [0.97, 0.008]],
    half: [[0, 0.012], [0.03, 0.042], [0.1, 0.068], [0.22, 0.09], [0.36, 0.096], [0.55, 0.072], [0.74, 0.036], [0.88, 0.014], [0.97, 0.008]],
    rings: 150, around: 84,
    relief: (s, a) => {
      const up = Math.cos(a);
      const flank = Math.abs(Math.sin(a));
      return 0.004 * smooth(0.9, 1, up) * smooth(0.64, 0.7, s) * smooth(0.95, 0.85, s) * Math.max(0, Math.sin(s * 210)) // nudillos tras la joroba
        + 0.005 * smooth(0.93, 1, up) * smooth(0.02, 0.05, s) * smooth(0.18, 0.13, s)                              // quilla del morro
        + 0.006 * bump(s, 0.27, 0.05) * smooth(0.5, 0.9, flank)                                                    // hombro
        - 0.005 * bump(s, 0.205, 0.022) * smooth(0.3, 0.9, flank)                                                  // cuello
        + 0.004 * bump(s, 0.62, 0.1) * bump(up, 0.35, 0.25);                                                       // músculo del pedúnculo
    },
    tint: (x, y, z) => {
      const s = 0.5 - z;
      const low = smooth(-0.045, -0.09, y + 0.03 * noise(x, y, z)) * smooth(0.72, 0.5, s);
      const skin = mix(mix(DARK, GREY, 0.45 * noise(x * 0.6, y, z * 0.5) + 0.2 * smooth(0.03, 0.08, y)), PALE, low);
      return mix(skin, [0.006, 0.008, 0.01], 0.9 * bump(y, mouth(s), 0.0028) * smooth(0.2, 0.18, s) * smooth(0.004, 0.02, Math.abs(x)));
    },
    // Surcos de la garganta, del mentón al ombligo.
    decal: (u, v, x, y, z) => {
      const s = 0.5 - z;
      return [Math.atan2(x, -y - 0.01) * 9.5, smooth(-0.02, -0.05, y) * smooth(0.03, 0.08, s) * smooth(0.56, 0.48, s)];
    },
  });
  // Tubérculos de la cabeza: filas de bultos en el morro y la mandíbula. Y balanos en el mentón.
  for (const side of [-1, 1]) for (let i = 0; i < 8; i++) for (const row of [0, 1]) {
    const s = 0.022 + i * 0.018 + 0.004 * noise(i, row, side);
    const r = 0.0052 - 0.0005 * row - 0.0016 * noise(i * 3, side, row);
    builder.add(ball(r, r * 0.55, r * 1.25, side * w(s) * (row ? 0.965 : 0.52 + 0.06 * noise(i, side, 4)), row ? -0.026 - s * 0.12 : t(s) * 0.85, 0.5 - s, 16), { ...HIDE, color: 0x333d44 });
  }
  for (let i = 0; i < 16; i++) {
    const s = 0.03 + 0.05 * noise(i * 1.7, i, 0.2);
    const x = (noise(i, 3, i * 0.7) - 0.5) * 0.05;
    builder.add(ball(0.0026, 0.002, 0.0026, x, -belly(s) * Math.sqrt(1 - Math.min(0.9, (x / w(s)) ** 2)) + 0.0004, 0.5 - s, 8), { ...HIDE, color: 0xb9b4a2 });
  }
  // Espiráculo: dos crestas sobre la cabeza y las ranuras entre ellas.
  for (const side of [-1, 1]) {
    builder.add(ball(0.0062, 0.0075, 0.019, side * 0.0075, t(0.17) - 0.001, 0.33, 18), { ...HIDE, color: 0x2a3237 });
    builder.add(ball(0.0012, 0.004, 0.011, side * 0.0022, t(0.17) + 0.0025, 0.33, 10), { ...HIDE, color: 0x050607 });
  }
  fin(builder, { // joroba con aleta pequeña
    at: [0, t(0.63) * 0.8, -0.095], span: [0, 1, -0.55], back: [0, -0.1, -1], length: 0.045, chord: [[0, 0.09], [0.5, 0.05], [1, 0.006]], thick: 0.26, tint: () => DARK,
  });
  [-1, 1].forEach((side, k) => {
    fin(builder, { // pectorales: un tercio del cuerpo, con el borde nudoso
      at: [side * 0.07, -0.05, 0.225], span: [side * 0.86, -0.3, -0.42], back: [side * -0.42, 0, -0.9], length: 0.31, steps: 52,
      chord: [[0, 0.055], [0.25, 0.072], [0.6, 0.062], [0.9, 0.034], [1, 0.006]], thick: 0.2, bone: limbAt(k, 0.2),
      sweep: (u) => 0.03 * u * u, bump: (u) => 0.0065 * Math.max(0, Math.sin(u * 30)) * (1 - u * 0.5) * smooth(0.05, 0.15, u),
      tint: (x, y, z, u, v) => mix(mix(v < 0.5 === side > 0 ? PALE : DARK, GREY, 0.35 * noise(x, y, z)), DARK, 0.7 * smooth(0.14, 0, u)),
    });
    fin(builder, { // cola horizontal, dentada por detrás
      at: [0, 0, -0.44], span: [side, 0, -0.16], back: [0, 0, -1], length: 0.178, steps: 40, flare: 0.5,
      chord: [[0, 0.075], [0.3, 0.07], [0.7, 0.045], [1, 0.004]], thick: 0.15, bone: limbAt(2 + k, -0.44),
      sweep: (u) => 0.055 * u ** 1.6 - 0.02,
      tint: (x, y, z, u, v) => mix(v < 0.5 === side > 0 ? PALE : DARK, DARK, v < 0.5 === side > 0 ? smooth(0.55, 0.95, u) * 0.8 + 0.25 * noise(x * 3, 0, z * 3) : 0),
    });
    // Ojo entre dos párpados carnosos.
    const x = side * w(0.17) * 0.975;
    builder.add(ball(0.0045, 0.008, 0.0125, x - side * 0.0012, -0.021, 0.33, 18), { ...HIDE, color: 0x39434a });
    builder.add(ball(0.0045, 0.0042, 0.0058, x + side * 0.0012, -0.021, 0.33, 16), { ...HIDE, color: 0x0c0b0a, kind: KIND.gloss });
  });
  return builder.build();
}

/** Pata de cocodrilo modelada: hombro, codo, muñeca y dedos palmeados, todo en una pieza. */
function leg({ add }, side, k, joints, radii, toes, tint) {
  const P = joints.map(([x, y, z], i) => [x * side, y, z, radii[i]]);
  const paw = P[2];
  const claws = Array.from({ length: toes }, (_, i) => {
    const a = (i / (toes - 1) - 0.5) * 1.5;
    const long = 0.026 * (1 - 0.25 * Math.abs(a));
    return [paw[0] + side * (0.006 + Math.sin(a + 0.35) * long), paw[1] - 0.006, paw[2] - Math.cos(a + 0.35) * long, 0.0022];
  });
  const field = (x, y, z) => {
    let d = blend(limb(x, y, z, P[0], P[1]), limb(x, y, z, P[1], P[2]), 0.008);
    // Músculo del muslo y web entre los dedos.
    d = blend(d, Math.hypot(x - (P[0][0] * 0.55 + P[1][0] * 0.45), y - P[1][1] - 0.006, z - (P[0][2] * 0.5 + P[1][2] * 0.5)) - radii[0] * 0.72, 0.012);
    let hand = 1;
    for (const c of claws) hand = blend(hand, limb(x, y, z, [paw[0], paw[1], paw[2], 0.0058], c), 0.0045);
    return blend(d, hand, 0.006);
  };
  const all = [...P, ...claws];
  const lo = [0, 1, 2].map((i) => Math.min(...all.map((p) => p[i] - p[3])) - 0.008);
  const hi = [0, 1, 2].map((i) => Math.max(...all.map((p) => p[i] + p[3])) + 0.008);
  const reach = Math.hypot(...[0, 1, 2].map((i) => paw[i] - P[0][i]));
  add(meshField(field, lo, hi, 0.003), {
    ...HIDE, tint, decal: () => [-9, 0],
    bone: limbAt(k, joints[0][2], (x, y, z) => Math.hypot(x - P[0][0], y - P[0][1], z - P[0][2]) / reach),
  });
  for (const c of claws) add(ball(0.0014, 0.0014, 0.0042, c[0] + side * 0.0012, c[1], c[2] - 0.0028, 8), { ...HIDE, color: 0x1c1a15, kind: KIND.gloss, bone: limbAt(k, joints[0][2], () => 1) });
}

const CROC_LEGS = [ // [articulaciones, grosores, dedos]
  [[[0.036, -0.012, 0.262], [0.074, -0.022, 0.232], [0.08, -0.034, 0.192]], [0.019, 0.0125, 0.008], 5],
  [[[0.03, -0.01, 0.052], [0.07, -0.016, 0.02], [0.074, -0.03, -0.032]], [0.023, 0.0155, 0.009], 4],
];
const JAW = 4; // extremidad que hace de mandíbula

function buildCrocodile() {
  const builder = createBuilder();
  const OLIVE = rgb(0x6a6446);
  const BLACK = rgb(0x26271e);
  const CREAM = rgb(0xb5ab86);
  const keel = (x) => Math.max(0, 1 - Math.abs((x - Math.floor(x)) * 2 - 1) * 1.5);
  const hide = (x, y, z) => {
    const s = 0.5 - z;
    const bands = smooth(0.35, 0.7, 0.5 + 0.5 * Math.sin(s * 62 + noise(x, y, z) * 2)) * smooth(0.3, 0.6, s);
    const skin = mix(OLIVE, BLACK, 0.55 * bands + 0.42 * noise(x * 0.5, y * 0.35, z * 1.6));
    return mix(skin, CREAM, smooth(-0.002, -0.02, y));
  };
  const half = [[0, 0.01], [0.012, 0.0175], [0.035, 0.0145], [0.075, 0.019], [0.11, 0.03], [0.14, 0.038], [0.175, 0.034], [0.22, 0.046], [0.32, 0.062], [0.42, 0.057], [0.52, 0.036], [0.72, 0.017], [1, 0.003]];
  // Hocico, cráneo y tronco. Bajo el hocico el cuerpo es solo el maxilar: la mandíbula va aparte.
  const { t, w } = body(builder, {
    top: [[0, 0.006], [0.015, 0.0115], [0.03, 0.0105], [0.06, 0.0115], [0.1, 0.016], [0.125, 0.0225], [0.15, 0.022], [0.19, 0.022], [0.27, 0.036], [0.37, 0.039], [0.5, 0.03], [0.72, 0.02], [0.9, 0.012], [1, 0.004]],
    bottom: [[0, 0.001], [0.03, 0.0015], [0.1, 0.003], [0.135, 0.006], [0.17, 0.02], [0.22, 0.028], [0.3, 0.036], [0.42, 0.032], [0.55, 0.022], [0.75, 0.015], [1, 0.003]],
    half, square: 0.82, rings: 260, around: 72,
    relief: (s, a) => {
      const side = Math.sin(a);
      const flank = Math.abs(side);
      // Osteodermos: placas con quilla en seis filas sobre el lomo.
      const up = smooth(0.25, 0.6, Math.cos(a)) * smooth(0.175, 0.205, s) * smooth(1, 0.85, s);
      const row = Math.floor(s * 46);
      return 0.0068 * up * keel(side * 3.6 + 0.5) * (0.25 + 0.75 * keel(s * 46)) * (0.8 + 0.4 * noise(row, side, 0))
        + 0.004 * bump(s, 0.142, 0.016) * smooth(0.55, 1, flank)                       // músculo de la quijada
        - 0.004 * bump(s, 0.185, 0.013) * smooth(0.2, 0.9, flank)                      // cuello
        + 0.003 * bump(s, 0.3, 0.09) * bump(Math.cos(a), -0.2, 0.3) * Math.sin(s * 150) // pliegues del costado
        + 0.0016 * noise(s * 3, a, s) * smooth(0.02, 0.05, s)
        + 0.0014 * smooth(0.7, 1, flank) * Math.sin(s * 330) * smooth(0.01, 0.03, s) * smooth(0.13, 0.1, s); // labio ondulado
    },
    tint: hide, decal: () => [-9, 0],
  });
  const jaw = { ...HIDE, bone: rigid(JAW) };
  body(builder, {
    top: [[0.006, -0.003], [0.03, -0.0035], [0.1, -0.005], [0.165, -0.006]],
    bottom: [[0.006, 0.008], [0.03, 0.0115], [0.08, 0.014], [0.12, 0.019], [0.165, 0.022]],
    half: half.map(([s, x]) => [s, x * 0.84]), square: 0.85, rings: 50, around: 40, from: 0.008, to: 0.165,
    tint: (x, y, z) => mix(hide(x, y, z), [0.34, 0.16, 0.13], smooth(-0.0065, -0.0045, y) * smooth(0.62, 0.48, Math.abs(x) / Math.max(0.004, w(0.5 - z)))),
    decal: () => [-9, 0], bone: rigid(JAW),
  });
  // Dientes: los de arriba caen por fuera; el cuarto de abajo es el que se ve con la boca cerrada.
  for (const side of [-1, 1]) for (let i = 0; i < 15; i++) {
    const s = 0.012 + i * 0.0072;
    const big = i === 3 || i === 8 ? 1.5 : 0.75 + 0.4 * noise(i, side, 1);
    const tooth = (h) => new THREE.ConeGeometry(0.0015 * big, h * big, 7);
    builder.add(tooth(0.0062).rotateX(Math.PI).rotateZ(side * 0.12).translate(side * w(s) * 0.93, -0.0035, 0.5 - s), { ...HIDE, color: 0xd8cfb0 });
    if (i % 2 || i === 4) builder.add(tooth(0.0055).rotateZ(side * -0.15).translate(side * w(s + 0.0035) * 0.86, -0.0015, 0.5 - s - 0.0035), { ...jaw, color: 0xcfc5a4 });
  }
  // Cresta de la cola: dos filas de púas que se juntan en una.
  for (let i = 0; i < 34; i++) {
    const s = 0.5 + i * 0.0142;
    const pair = s < 0.76 ? [-1, 1] : [0];
    const h = 0.02 * smooth(0.46, 0.62, s) * smooth(1.03, 0.9, s) + 0.004;
    for (const side of pair) builder.add(new THREE.ConeGeometry(0.0085, h, 10, 3).scale(0.35, 1, 1).rotateX(-0.45).translate(side * w(s) * 0.45, t(s) * 0.94 + h * 0.33, 0.5 - s), { ...HIDE, color: 0x3d3d2f });
  }
  for (const side of [-1, 1]) {
    // Ojos en alto, con ceja ósea y pupila de rendija, y narinas: lo único que asoma cuando acecha.
    const [ex, ey, ez] = [side * 0.0205, 0.0245, 0.5 - 0.1185];
    builder.add(ball(0.0088, 0.0086, 0.0125, side * 0.0165, 0.0222, 0.5 - 0.122, 22), { ...HIDE, tint: hide, decal: () => [-9, 0] });
    builder.add(ball(0.0058, 0.0024, 0.0098, side * 0.0185, 0.0302, 0.5 - 0.1205, 16), { ...HIDE, color: 0x4a4833 });
    builder.add(ball(0.0056, 0.0054, 0.0058, ex, ey, ez, 30), {
      ...HIDE, decal: () => [0, -2],
      tint: (x, y, z) => mix(rgb(0xc08a2c), [0.004, 0.004, 0.004], smooth(0.0013, 0.0007, Math.abs(z - ez)) * smooth(0.0048, 0.004, Math.abs(y - ey))),
    });
    builder.add(ball(0.005, 0.0042, 0.0065, side * 0.0062, 0.0112, 0.5 - 0.0165, 14), { ...HIDE, color: 0x4b4935 });
    builder.add(ball(0.0018, 0.0012, 0.003, side * 0.0066, 0.0148, 0.5 - 0.016, 8), { ...HIDE, color: 0x070706 });
    CROC_LEGS.forEach(([joints, radii, toes], i) => leg(builder, side, i * 2 + (side > 0 ? 1 : 0), joints, radii, toes, hide));
  }
  return builder.build();
}

function buildShark() {
  const builder = createBuilder();
  const BRONZE = rgb(0x68706f);
  const DEEP = rgb(0x414a4d);
  const PALE = rgb(0xc3c2b6);
  const shade = (x, y, z) => mix(mix(BRONZE, DEEP, 0.45 * noise(x, y, z) + 0.45 * smooth(0.02, 0.06, y)), PALE, smooth(-0.004, -0.026, y + 0.006 * noise(x, y, z * 2)));
  const { t, w } = body(builder, {
    top: [[0, 0.004], [0.03, 0.014], [0.1, 0.036], [0.24, 0.068], [0.38, 0.066], [0.55, 0.045], [0.72, 0.023], [0.86, 0.013], [0.93, 0.01]],
    bottom: [[0, 0.004], [0.04, 0.014], [0.12, 0.036], [0.26, 0.056], [0.42, 0.052], [0.6, 0.034], [0.75, 0.018], [0.93, 0.008]],
    half: [[0, 0.02], [0.05, 0.03], [0.14, 0.05], [0.27, 0.06], [0.42, 0.052], [0.6, 0.032], [0.76, 0.015], [0.93, 0.006]],
    rings: 190, around: 64,
    relief: (s, a) => {
      const flank = Math.abs(Math.sin(a));
      return -0.0022 * smooth(0.6, 0.9, flank) * smooth(0.185, 0.195, s) * smooth(0.25, 0.24, s) * (0.5 + 0.5 * Math.cos(s * 620)) // branquias
        + 0.004 * bump(s, 0.29, 0.05) * smooth(0.5, 1, flank)
        + 0.003 * smooth(0.85, 1, flank) * smooth(0.7, 0.8, s) // quilla de la cola
        - 0.0012 * bump(Math.cos(a), 0.1, 0.1) * smooth(0.3, 0.4, s) * smooth(0.85, 0.75, s); // línea lateral
    },
    tint: shade,
    // Cinco hendiduras branquiales por lado.
    decal: (u, v, x, y, z) => {
      const s = 0.5 - z;
      return [Math.max(-2, (s - 0.19) * 95), smooth(0.186, 0.192, s) * smooth(0.247, 0.241, s) * smooth(0.026, 0.018, Math.abs(y + 0.004)) * smooth(0.02, 0.035, Math.abs(x)) * 1.2];
    },
  });
  const upright = (at, length, chord, lean, sweep, bone) => fin(builder, { at, span: [0, 1, -lean], back: [0, 0, -1], length, chord, sweep, thick: 0.16, steps: 28, bone: bone ?? spineAt, tint: (x, y, z, u) => mix(BRONZE, DEEP, 0.3 + 0.5 * smooth(0.6, 1, u)) });
  upright([0, t(0.32) * 0.85, 0.22], 0.15, [[0, 0.105], [0.3, 0.075], [0.7, 0.042], [1, 0.006]], 0.45, (u) => 0.02 * u * u);
  upright([0, t(0.72) * 0.8, -0.205], 0.034, [[0, 0.045], [1, 0.012]], 0.6);
  upright([0, 0, -0.405], 0.225, [[0, 0.062], [0.3, 0.05], [0.8, 0.036], [1, 0.008]], 0.95, undefined, limbAt(2, -0.405));
  fin(builder, { at: [0, 0, -0.405], span: [0, -1, -0.55], back: [0, 0, -1], length: 0.085, chord: [[0, 0.055], [1, 0.006]], thick: 0.16, tint: () => BRONZE });
  fin(builder, { at: [0, -0.02, -0.19], span: [0, -1, -0.7], back: [0, 0, -1], length: 0.035, chord: [[0, 0.04], [1, 0.008]], thick: 0.16, tint: () => PALE });
  // Boca en media luna por debajo, con su fila de dientes.
  builder.add(rope([[-0.026, -0.021, 0.392], [-0.017, -0.026, 0.412], [0, -0.0265, 0.42], [0.017, -0.026, 0.412], [0.026, -0.021, 0.392]], 0.0032, 26, 8), { ...HIDE, color: 0x2a1614 });
  for (let i = -7; i <= 7; i++) builder.add(new THREE.ConeGeometry(0.0016, 0.005, 5).rotateX(Math.PI).translate(i * 0.003, -0.029, 0.419 - 0.00042 * i * i), { ...HIDE, color: 0xdad6c6, kind: KIND.gloss });
  [-1, 1].forEach((side, k) => {
    fin(builder, { // la «cabeza de martillo», con el borde ondulado
      at: [side * 0.012, 0.0, 0.492], span: [side, 0, -0.12], back: [0, 0, -1], length: 0.128,
      chord: [[0, 0.066], [0.5, 0.05], [0.9, 0.044], [1, 0.03]], thick: 0.42, steps: 26, flare: 0.5, bump: (u) => 0.004 * Math.cos(u * 11), tint: shade,
    });
    builder.add(ball(0.0066, 0.0085, 0.0095, side * 0.1385, 0, 0.4525, 18), { ...HIDE, tint: shade });
    builder.add(ball(0.0045, 0.0062, 0.0066, side * 0.1425, 0, 0.4525, 18), { ...HIDE, color: 0x0d0d0a, kind: KIND.gloss });
    builder.add(ball(0.0022, 0.0014, 0.005, side * 0.1, -0.008, 0.481, 8), { ...HIDE, color: 0x141412 }); // narina
    fin(builder, { // pectorales
      at: [side * w(0.24) * 0.85, -0.026, 0.27], span: [side * 0.85, -0.25, -0.5], back: [0, 0, -1], length: 0.16, steps: 26,
      chord: [[0, 0.085], [0.5, 0.05], [1, 0.006]], thick: 0.15, bone: limbAt(k, 0.24), tint: (x, y, z, u, v) => mix(v < 0.5 === side > 0 ? PALE : BRONZE, DEEP, 0.6 * smooth(0.75, 1, u)),
    });
    fin(builder, { at: [side * w(0.6) * 0.6, -0.026, -0.06], span: [side * 0.7, -0.5, -0.6], back: [0, 0, -1], length: 0.05, chord: [[0, 0.045], [1, 0.008]], thick: 0.16, tint: () => PALE });
  });
  return builder.build();
}

// Extremidades de cada uno: dónde nacen y dónde se doblan. Mismo orden que los índices de limbAt.
const both = (at, joint) => [-1, 1].map((s) => ({ at: [at[0] * s, at[1], at[2]], joint: [joint[0] * s, joint[1], joint[2]] }));
const MODEL = {
  whale: {
    build: buildWhale,
    limbs: [...both([0.075, -0.05, 0.2], [0.2, -0.1, 0.13]), ...both([0.01, 0, -0.45], [0.09, 0, -0.48])],
    pose({ swim, body }, turn) {
      const lift = Math.atan2(body.y, 0.3);
      const power = swim.y / 0.062;
      const beat = Math.cos(swim.x - 0.45 * swim.z) * power; // velocidad vertical de la cola
      const late = Math.cos(swim.x - 0.45 * swim.z - 0.7) * power;
      [-1, 1].forEach((s, k) => {
        turn[k][0].set(0.1 * Math.sin(swim.x * 0.6), 0, s * lift);
        turn[k][1].set(0, 0, s * (lift * 0.45 + 0.1 * Math.sin(swim.x * 0.6 - 0.8)));
        turn[2 + k][0].set(-0.42 * beat, 0, 0); // la aleta entera se inclina y empuja el agua hacia atrás
        turn[2 + k][1].set(0, 0, s * -0.3 * late); // las puntas llegan tarde
      });
    },
  },
  crocodile: {
    build: buildCrocodile,
    limbs: [...both(CROC_LEGS[0][0][0], CROC_LEGS[0][0][1]), ...both(CROC_LEGS[1][0][0], CROC_LEGS[1][0][1]), { at: [0, -0.008, 0.5 - 0.155] }],
    pose({ swim, body, sway }, turn) {
      const still = clamp01(1.2 - swim.y / sway); // despacio rema con las patas; deprisa las pega al cuerpo
      for (let k = 0; k < 4; k++) {
        const s = k % 2 ? 1 : -1;
        const phase = swim.x * 0.9 + (k === 0 || k === 3 ? 0 : Math.PI);
        turn[k][0].set(0.2 * still * Math.cos(phase), s * (-0.12 + 0.42 * still * (0.6 + 0.4 * Math.sin(phase))), s * 0.12 * still);
        turn[k][1].set(0, s * 0.35 * still * Math.sin(phase - 0.9), 0);
      }
      turn[JAW][0].set(body.x, 0, 0);
    },
  },
  shark: {
    build: buildShark,
    limbs: [...both([0.052, -0.026, 0.24], [0.11, -0.045, 0.17]), { at: [0, 0, -0.42], joint: [0, 0.09, -0.5] }],
    pose({ swim }, turn) {
      [-1, 1].forEach((s, k) => {
        turn[k][0].set(0, 0, s * 0.05 * Math.sin(swim.x * 0.4) - swim.w * 0.5);
        turn[k][1].set(0, 0, s * 0.08 * Math.sin(swim.x * 0.4 - 0.7));
      });
      const lag = Math.cos(swim.x - 0.45 * swim.z) * swim.y * 5;
      turn[2][0].set(0, lag * 0.5, 0);
      turn[2][1].set(0, lag, 0); // la punta de la cola va detrás
    },
  },
};

export function createBeast(kind, shared, absorption) {
  const spec = BEASTS[kind];
  const { build, limbs, pose } = MODEL[kind];
  const beast = {
    swim: new THREE.Vector4(0, spec.sway[0], spec.sway[1], 0), // fase, amplitud, ondas, arco
    body: new THREE.Vector2(),                                  // boca abierta (rad), pectorales arriba
    length: spec.length, sway: spec.sway[0],
  };
  const rig = createRig({
    swim: beast.swim, vertical: kind === 'whale', limbs, pose: (turn) => pose(beast, turn),
    // La ballena nada solo con el tercio de atrás: el movimiento nace ahí y crece hasta la cola.
    wave: (z) => (kind === 'whale' ? 0.02 : 0.05) + Math.max(0, (0.5 - z - spec.stiff) / (1 - spec.stiff)) ** (kind === 'whale' ? 1.9 : 1.5),
  });
  const mesh = rig.skin(bakeOcclusion(build()), createSolidMaterial(shared, { defines: { DRY: '', RIGGED: '', LIVE: '1.0', SHADED: '' }, uniforms: { uAbsorption: absorption } }));
  mesh.scale.setScalar(spec.length);
  mesh.rotation.order = 'YXZ';
  if (kind === 'whale') mesh.layers.enable(1); // reflejo; de los otros, bajo el agua solo se ve la sombra
  castsShadow(mesh);
  addOutline(mesh, 0.006 * spec.length);
  return Object.assign(beast, { mesh });
}
