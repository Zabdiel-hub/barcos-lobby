// Mallas de los animales salvajes. Miden 1 de largo y miran a +Z, como los peces.
// Ballena jorobada (Megaptera novaeangliae), cocodrilo americano (Crocodylus acutus) y
// tiburón martillo común (Sphyrna lewini): los tres viven en el Golfo Dulce.
import * as THREE from '../three.js';
import { curve } from '../fishing/view/curve.js';
import { createBuilder, surface } from '../visual/geometry.js';
import { KIND, createSolidMaterial } from '../visual/solidMaterial.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (hex) => new THREE.Color(hex).toArray();
const noise = (x, y, z) => 0.5 + 0.25 * (Math.sin(x * 61 + 3 * Math.sin(z * 23)) + Math.sin(y * 83 + z * 47 + 2 * Math.sin(x * 37)));

/**
 * largo: metros en el mundo (escala de la panga) · sway: amplitud, ondas por largo ·
 * stiff: parte del cuerpo que no ondula. El agua dibuja la sombra con los mismos números.
 */
export const BEASTS = {
  crocodile: { length: 1.65, sway: [0.085, 7.5], stiff: 0.3 },
  shark: { length: 1.35, sway: [0.05, 6.5], stiff: 0.32 },
  whale: { length: 5.8, sway: [0.03, 4], stiff: 0.45 },
};
const waveOf = ({ stiff }) => (x, y, z) => 0.05 + Math.max(0, (0.5 - z - stiff) / (1 - stiff)) ** 1.5;

/** Cuerpo por secciones. shape(s, ángulo) -> desplazamiento hacia fuera. */
function body({ add }, spec, { top, bottom, half, square = 1, relief = () => 0, rings = 96, around = 48, ...skin }) {
  const [t, b, w] = [top, bottom, half].map(curve);
  add(surface(rings, around, (u, v) => {
    const s = u ** 1.1;
    const a = v * Math.PI * 2;
    const c = Math.cos(a);
    const n = Math.sin(a);
    const tall = (t(s) + b(s)) / 2;
    const pow = (x) => Math.sign(x) * Math.abs(x) ** square;
    const out = 1 + relief(s, a) / Math.max(0.02, tall);
    const close = u === 0 ? 0 : 1; // el hocico se cierra en un punto
    return [pow(n) * w(s) * close * out, (t(s) - b(s)) / 2 + pow(c) * tall * close * out, 0.5 - s + (u === 0 ? 0.004 : 0)];
  }), { color: 0xffffff, kind: KIND.hide, wave: waveOf(spec), ...skin });
  return { t, b, w };
}

/** Aleta con grosor: base, dirección del largo, dirección de la cuerda (hacia atrás) y perfil. */
function fin({ add }, spec, { at, span, back, length, chord, sweep = () => 0, thick = 0.12, steps = 16, bump = () => 0, ...skin }) {
  const [S, B] = [span, back].map((v) => new THREE.Vector3(...v).normalize());
  const N = new THREE.Vector3().crossVectors(S, B).normalize();
  const width = curve(chord);
  add(surface(steps, 14, (u, v) => {
    const a = v * Math.PI * 2;
    const c = width(u);
    const x = (0.5 - 0.5 * Math.cos(a)) * c + sweep(u) + (Math.cos(a) > 0 ? -bump(u) : 0);
    const y = Math.sin(a) * thick * c * 0.5 * (1 - 0.55 * (0.5 - 0.5 * Math.cos(a)));
    return [0, 1, 2].map((i) => at[i] + S.getComponent(i) * u * length + B.getComponent(i) * x + N.getComponent(i) * y);
  }), { color: 0xffffff, kind: KIND.hide, wave: waveOf(spec), ...skin });
}

function buildWhale() {
  const builder = createBuilder();
  const spec = BEASTS.whale;
  const DARK = rgb(0x262c31);
  const GREY = rgb(0x4d565b);
  const PALE = rgb(0xc9c8bd);
  const { t, w } = body(builder, spec, {
    top: [[0, 0.004], [0.04, 0.02], [0.12, 0.038], [0.19, 0.052], [0.32, 0.076], [0.47, 0.082], [0.62, 0.066], [0.77, 0.04], [0.89, 0.02], [0.97, 0.009]],
    bottom: [[0, 0.012], [0.04, 0.05], [0.12, 0.092], [0.24, 0.115], [0.38, 0.108], [0.55, 0.076], [0.74, 0.042], [0.88, 0.021], [0.97, 0.008]],
    half: [[0, 0.012], [0.03, 0.042], [0.1, 0.068], [0.22, 0.09], [0.36, 0.096], [0.55, 0.072], [0.74, 0.036], [0.88, 0.014], [0.97, 0.008]],
    rings: 110, around: 64,
    tint: (x, y, z) => {
      const s = 0.5 - z;
      const low = smooth(-0.045, -0.09, y + 0.03 * noise(x, y, z)) * smooth(0.72, 0.5, s);
      return mix(mix(DARK, GREY, 0.45 * noise(x * 0.6, y, z * 0.5)), PALE, low);
    },
    // Surcos de la garganta, del mentón al ombligo.
    decal: (u, v, x, y, z) => {
      const s = 0.5 - z;
      return [Math.atan2(x, -y - 0.01) * 9.5, smooth(-0.02, -0.05, y) * smooth(0.03, 0.08, s) * smooth(0.56, 0.48, s)];
    },
    ao: (x, y) => 0.75 + 0.25 * smooth(-0.1, 0.02, y),
  });
  // Tubérculos de la cabeza: filas de bultos en el morro y la mandíbula.
  for (const side of [-1, 1]) for (let i = 0; i < 7; i++) for (const row of [0, 1]) {
    const s = 0.025 + i * 0.019;
    const r = 0.0042 - 0.0004 * row;
    builder.add(new THREE.SphereGeometry(r, 8, 6).translate(side * w(s) * (row ? 0.98 : 0.55), row ? -0.028 - s * 0.12 : t(s) * 0.86, 0.5 - s), { color: 0x3a4247, kind: KIND.hide, wave: 0.05 });
  }
  // Espiráculo: dos crestas sobre la cabeza.
  for (const side of [-1, 1]) builder.add(new THREE.SphereGeometry(1, 12, 8).scale(0.006, 0.006, 0.017).translate(side * 0.007, t(0.17) - 0.001, 0.33), { color: 0x20262a, kind: KIND.hide, wave: 0.05 });
  fin(builder, spec, { // joroba con aleta pequeña
    at: [0, t(0.63) * 0.8, -0.095], span: [0, 1, -0.55], back: [0, -0.1, -1], length: 0.042, chord: [[0, 0.085], [0.5, 0.045], [1, 0.006]], thick: 0.2, tint: () => DARK,
  });
  for (const side of [-1, 1]) {
    fin(builder, spec, { // pectorales: un tercio del cuerpo, con el borde nudoso
      at: [side * 0.07, -0.05, 0.225], span: [side * 0.86, -0.3, -0.42], back: [side * -0.42, 0, -0.9], length: 0.31, steps: 40,
      chord: [[0, 0.055], [0.25, 0.072], [0.6, 0.062], [0.9, 0.034], [1, 0.006]], thick: 0.17,
      sweep: (u) => 0.03 * u * u, bump: (u) => 0.0055 * Math.max(0, Math.sin(u * 30)) * (1 - u * 0.5),
      band: (x) => clamp01((Math.abs(x) - 0.07) / 0.27),
      tint: (x, y, z, u, v) => mix(v < 0.5 === side > 0 ? PALE : DARK, GREY, 0.35 * noise(x, y, z)),
    });
    fin(builder, spec, { // cola horizontal, dentada por detrás
      at: [0, 0, -0.44], span: [side, 0, -0.16], back: [0, 0, -1], length: 0.178, steps: 36,
      chord: [[0, 0.075], [0.3, 0.07], [0.7, 0.045], [1, 0.004]], thick: 0.13,
      sweep: (u) => 0.055 * u ** 1.6 - 0.02, bump: () => 0,
      tint: (x, y, z, u, v) => mix(v < 0.5 === side > 0 ? PALE : DARK, DARK, v < 0.5 === side > 0 ? smooth(0.55, 0.95, u) * 0.8 + 0.25 * noise(x * 3, 0, z * 3) : 0),
    });
    builder.add(new THREE.SphereGeometry(0.0055, 12, 8).translate(side * (w(0.17) * 0.96), -0.022, 0.33), { color: 0x101214, kind: KIND.gloss, wave: 0.05 });
  }
  return builder.build();
}

function buildCrocodile() {
  const builder = createBuilder();
  const spec = BEASTS.crocodile;
  const OLIVE = rgb(0x4f4d36);
  const BLACK = rgb(0x24261f);
  const CREAM = rgb(0xa9a07c);
  const keel = (x) => Math.max(0, 1 - Math.abs((x - Math.floor(x)) * 2 - 1) * 1.5);
  const { t, w } = body(builder, spec, {
    top: [[0, 0.006], [0.015, 0.011], [0.06, 0.0115], [0.1, 0.016], [0.125, 0.022], [0.15, 0.021], [0.19, 0.022], [0.27, 0.034], [0.37, 0.037], [0.5, 0.029], [0.72, 0.02], [0.9, 0.012], [1, 0.004]],
    bottom: [[0, 0.005], [0.03, 0.009], [0.1, 0.017], [0.18, 0.022], [0.3, 0.036], [0.42, 0.032], [0.55, 0.022], [0.75, 0.015], [1, 0.003]],
    half: [[0, 0.01], [0.012, 0.017], [0.035, 0.0145], [0.075, 0.0185], [0.11, 0.03], [0.14, 0.037], [0.175, 0.032], [0.22, 0.044], [0.32, 0.06], [0.42, 0.056], [0.52, 0.036], [0.72, 0.017], [1, 0.003]],
    square: 0.82, rings: 190, around: 56,
    // Osteodermos: placas con quilla en seis filas sobre el lomo.
    relief: (s, a) => {
      const side = Math.sin(a);
      const up = smooth(0.25, 0.6, Math.cos(a)) * smooth(0.165, 0.2, s) * smooth(1, 0.85, s);
      return 0.0052 * up * keel(side * 3.6 + 0.5) * (0.3 + 0.7 * keel(s * 46)) + 0.0012 * noise(s * 3, a, s) * smooth(0.02, 0.05, s);
    },
    tint: (x, y, z) => {
      const s = 0.5 - z;
      const bands = smooth(0.35, 0.7, 0.5 + 0.5 * Math.sin(s * 62 + noise(x, y, z) * 2)) * smooth(0.3, 0.6, s);
      const skin = mix(OLIVE, BLACK, 0.55 * bands + 0.4 * noise(x * 1.6, y, z * 1.3));
      return mix(skin, CREAM, smooth(-0.004, -0.018, y));
    },
  });
  // Cresta de la cola: dos filas de púas que se juntan en una.
  for (let i = 0; i < 34; i++) {
    const s = 0.5 + i * 0.0142;
    const pair = s < 0.76 ? [-1, 1] : [0];
    const h = 0.018 * smooth(0.46, 0.62, s) * smooth(1.03, 0.9, s) + 0.004;
    for (const side of pair) builder.add(new THREE.ConeGeometry(0.0068, h, 5).scale(0.35, 1, 1).rotateX(-0.45).translate(side * w(s) * 0.45, t(s) * 0.94 + h * 0.35, 0.5 - s), { color: 0x35362a, kind: KIND.hide, wave: waveOf(spec) });
  }
  for (const side of [-1, 1]) {
    // Ojos en alto y narinas: lo único que asoma cuando acecha.
    builder.add(new THREE.SphereGeometry(1, 16, 12).scale(0.0085, 0.0085, 0.0115).translate(side * 0.0165, 0.0225, 0.5 - 0.122), { color: 0x45442f, kind: KIND.hide, wave: 0.05 });
    builder.add(new THREE.SphereGeometry(0.0052, 14, 10).translate(side * 0.0212, 0.0245, 0.5 - 0.118), { color: 0xb5822e, kind: KIND.hide, wave: 0.05, decal: () => [0, -2] });
    builder.add(new THREE.SphereGeometry(1, 10, 8).scale(0.0045, 0.004, 0.006).translate(side * 0.006, 0.0105, 0.5 - 0.016), { color: 0x33342a, kind: KIND.hide, wave: 0.05 });
    for (const [s, l] of [[0.235, 0.075], [0.455, 0.09]]) fin(builder, spec, { // patas pegadas al cuerpo
      at: [side * w(s) * 0.85, -0.012, 0.5 - s], span: [side * 0.55, -0.2, -0.8], back: [0, -1, 0], length: l,
      chord: [[0, 0.026], [0.45, 0.018], [0.8, 0.014], [1, 0.012]], thick: 0.75, steps: 10, tint: () => OLIVE,
    });
  }
  return builder.build();
}

function buildShark() {
  const builder = createBuilder();
  const spec = BEASTS.shark;
  const BRONZE = rgb(0x5d5a4e);
  const PALE = rgb(0xb9b7aa);
  const shade = (x, y, z) => mix(mix(BRONZE, rgb(0x46453d), 0.5 * noise(x, y, z)), PALE, smooth(-0.004, -0.03, y));
  const { t, w } = body(builder, spec, {
    top: [[0, 0.004], [0.03, 0.014], [0.1, 0.036], [0.24, 0.068], [0.38, 0.066], [0.55, 0.045], [0.72, 0.023], [0.86, 0.013], [0.93, 0.01]],
    bottom: [[0, 0.004], [0.04, 0.014], [0.12, 0.036], [0.26, 0.056], [0.42, 0.052], [0.6, 0.034], [0.75, 0.018], [0.93, 0.008]],
    half: [[0, 0.02], [0.05, 0.03], [0.14, 0.05], [0.27, 0.06], [0.42, 0.052], [0.6, 0.032], [0.76, 0.015], [0.93, 0.006]],
    tint: shade,
  });
  const vertical = (at, length, chord, lean, sweep) => fin(builder, spec, { at, span: [0, 1, -lean], back: [0, 0, -1], length, chord, sweep, thick: 0.14, steps: 20, tint: () => BRONZE });
  vertical([0, t(0.32) * 0.85, 0.22], 0.15, [[0, 0.105], [0.3, 0.075], [0.7, 0.042], [1, 0.006]], 0.45, (u) => 0.02 * u * u);
  vertical([0, t(0.72) * 0.8, -0.205], 0.034, [[0, 0.045], [1, 0.012]], 0.6);
  vertical([0, 0, -0.405], 0.225, [[0, 0.062], [0.3, 0.05], [0.8, 0.036], [1, 0.008]], 0.95);
  fin(builder, spec, { at: [0, 0, -0.405], span: [0, -1, -0.55], back: [0, 0, -1], length: 0.085, chord: [[0, 0.055], [1, 0.006]], thick: 0.14, tint: () => BRONZE });
  for (const side of [-1, 1]) {
    fin(builder, spec, { // la «cabeza de martillo», con el borde ondulado
      at: [side * 0.012, 0.0, 0.492], span: [side, 0, -0.12], back: [0, 0, -1], length: 0.128,
      chord: [[0, 0.066], [0.5, 0.05], [0.9, 0.044], [1, 0.03]], thick: 0.4, steps: 18, bump: (u) => 0.004 * Math.cos(u * 11), tint: shade,
    });
    builder.add(new THREE.SphereGeometry(0.0062, 12, 8).translate(side * 0.139, 0, 0.452), { color: 0x14140f, kind: KIND.gloss, wave: 0.05 });
    fin(builder, spec, { // pectorales
      at: [side * w(0.24) * 0.85, -0.026, 0.27], span: [side * 0.85, -0.25, -0.5], back: [0, 0, -1], length: 0.16,
      chord: [[0, 0.085], [0.5, 0.05], [1, 0.006]], thick: 0.13, tint: shade,
    });
  }
  return builder.build();
}

const BUILD = { whale: buildWhale, crocodile: buildCrocodile, shark: buildShark };

export function createBeast(kind, shared, absorption) {
  const spec = BEASTS[kind];
  const uSwim = { value: new THREE.Vector4(0, spec.sway[0], spec.sway[1], 0) }; // fase, amplitud, ondas, arco
  const uBody = { value: new THREE.Vector2(kind === 'whale' ? 1 : 0, 0) };      // ondula en vertical, pectorales
  const mesh = new THREE.Mesh(BUILD[kind](), createSolidMaterial(shared, { defines: { DRY: '', BEAST: '' }, uniforms: { uAbsorption: absorption, uSwim, uBody } }));
  mesh.scale.setScalar(spec.length);
  mesh.rotation.order = 'YXZ';
  mesh.frustumCulled = false;
  if (kind === 'whale') mesh.layers.enable(1); // reflejo; de los otros, bajo el agua solo se ve la sombra
  return { mesh, swim: uSwim.value, body: uBody.value, length: spec.length, sway: spec.sway[0] };
}
