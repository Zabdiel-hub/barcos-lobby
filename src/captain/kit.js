// Lo que llevan encima los camarógrafos: mochila, auriculares, pañuelo, bolso, reloj y riñonera.
import { arm, ball, bump, mix, nape, only, ribbon, smooth, tone, trunk, trunkAt } from '../biologist/body.js';
import { blend, limb } from '../fishing/view/sdf.js';
import { box, rope, surface } from '../visual/geometry.js';
import { KIND } from '../visual/solidMaterial.js';
import { mold, seal } from './sculpt.js';

const TAU = Math.PI * 2;
const hips = only('hips');
/** Caja de cantos redondeados: centro, medias medidas y radio. */
export function soft(x, y, z, [cx, cy, cz], [a, b, c], r) {
  const [u, v, w] = [Math.abs(x - cx) - a + r, Math.abs(y - cy) - b + r, Math.abs(z - cz) - c + r];
  return Math.hypot(Math.max(u, 0), Math.max(v, 0), Math.max(w, 0)) + Math.min(0, Math.max(u, v, w)) - r;
}

/** Mochila de fotógrafo: cuerpo acolchado, bolsillo, cremalleras y tirantes. */
function addPack(put, colors, coarse) {
  const [cloth, dark, strap] = colors.map(tone);
  const field = (x, y, z) => {
    const fold = 0.0016 * Math.sin(y * 70 + x * 24) * Math.sin(x * 38);
    let d = soft(x, y, z, [0, 1.23, -0.205], [0.128, 0.178, 0.062], 0.04) + fold;
    d = blend(d, soft(x, y, z, [0, 1.165, -0.272], [0.096, 0.09, 0.026], 0.02), 0.008);
    return blend(d, soft(Math.abs(x), y, z, [0.13, 1.13, -0.2], [0.018, 0.062, 0.038], 0.014), 0.008);
  };
  put(mold(field, [-0.16, 1.035, -0.312], [0.16, 1.42, -0.13], 0.0095 * coarse), {
    kind: KIND.shirt,
    tint(x, y, z) {
      const zip = bump(Math.hypot(Math.max(0, Math.abs(x) - 0.07), Math.max(0, y - 1.3)), 0.052, 0.0035) * smooth(-0.24, -0.255, z) * smooth(1.28, 1.3, y);
      const pocket = bump(y, 1.243, 0.0045) * smooth(0.092, 0.086, Math.abs(x)) * smooth(-0.27, -0.28, z);
      return mix(mix(cloth, dark, 0.55 * smooth(1.1, 1.06, y)), dark, Math.min(1, zip + pocket));
    },
  }, trunk);
  put(rope([[-0.03, 1.4, -0.19], [-0.022, 1.432, -0.19], [0.022, 1.432, -0.19], [0.03, 1.4, -0.19]], 0.007, 16, 8), { color: colors[1], kind: KIND.cloth }, trunk);
  for (const s of [-1, 1]) {
    ribbon(put, [[s * 0.078, 1.385, -0.14], [s * 0.096, 1.474, -0.07], [s * 0.103, 1.482, -0.005], trunkAt(1.4, s * 0.86, 0.055), trunkAt(1.28, s * 1.12, 0.05), trunkAt(1.16, s * 1.5, 0.045), [s * 0.135, 1.1, -0.15]], 0.021, { color: colors[2], kind: KIND.shirt });
    const [x, y, z] = trunkAt(1.3, s * 1.07, 0.056);
    put(box(0.03, 0.022, 0.008, x, y, z), { tint: () => mix(strap, [0.02, 0.02, 0.02], 0.6), kind: KIND.plastic }, trunk);
  }
}

/** Auriculares colgados del cuello. */
function addHeadphones(put) {
  const band = [[-0.082, 1.462, 0.05], [-0.094, 1.485, 0.01], [-0.083, 1.512, -0.055], [0, 1.522, -0.096], [0.083, 1.512, -0.055], [0.094, 1.485, 0.01], [0.082, 1.462, 0.05]];
  put(rope(band, 0.0068, 60, 10), { color: '#1d1f21', kind: KIND.plastic }, trunk);
  for (const s of [-1, 1]) {
    put(ball(0.036, s * 0.082, 1.448, 0.066, 0.95, 1.08, 0.5, 26), { color: '#232629', kind: KIND.plastic }, trunk);
    put(ball(0.03, s * 0.0815, 1.449, 0.0765, 0.9, 1.02, 0.46, 24), { color: '#3c4043', kind: KIND.plastic }, trunk);
    put(ball(0.034, s * 0.0825, 1.446, 0.054, 0.95, 1.06, 0.42, 24), { color: '#14130f', kind: KIND.cloth }, trunk);
  }
}

/** Reloj en la muñeca izquierda. */
function addWatch(put, color) {
  const at = (r, y) => (u, v) => {
    const a = u * TAU;
    return [0.2435 + Math.sin(a) * r * 0.86, y + (v - 0.5) * 0.019, 0.001 + Math.cos(a) * r];
  };
  put(seal(surface(40, 2, at(0.0335, 0.925)), 40), { color, kind: KIND.cloth }, arm(1));
  put(ball(0.0165, 0.2705, 0.925, 0.002, 0.42, 1, 1, 22), { color: '#1a1d20', kind: KIND.plastic }, arm(1));
  put(ball(0.0125, 0.274, 0.925, 0.002, 0.36, 1, 1, 20), { color: '#8fa7a4', kind: KIND.gloss }, arm(1));
}

/** Estuche de baterías en el cinturón. */
function addPouch(put, color, coarse) {
  const [x, , z] = trunkAt(0.95, 1.12, 0.045);
  const base = tone(color);
  const field = (a, y, c) => blend(soft(a, y, c, [x, 0.935, z], [0.03, 0.048, 0.034], 0.013), soft(a, y, c, [x + 0.003, 0.962, z + 0.003], [0.033, 0.019, 0.037], 0.011), 0.003);
  put(mold(field, [x - 0.045, 0.87, z - 0.05], [x + 0.045, 1.0, z + 0.05], 0.0055 * coarse), { kind: KIND.shirt, tint: (a, y) => base.map((c) => c * (y > 0.943 ? 1 : 0.78)) }, hips);
  put(ball(0.0055, x + 0.02, 0.95, z + 0.035, 1, 1, 0.6, 10), { color: '#b9b3a0', kind: KIND.metal }, hips);
}

/** Pañuelo al cuello, con el pico por delante. */
function addScarf(put, color) {
  const [base, line] = [tone(color), tone('#e9d9b8')];
  put(seal(surface(110, 16, (u, v) => {
    const a = (u - 0.5) * TAU;
    const front = smooth(1.15, 0, Math.abs(a));
    const fold = 0.0036 * Math.sin(a * 9 + v * 7) * (0.4 + v) + 0.0026 * Math.sin(v * 17 + a * 3);
    const r = 0.068 + 0.024 * Math.sin(Math.PI * Math.min(1, v * 1.35)) ** 0.7 + fold + 0.034 * front * v;
    return [Math.sin(a) * r * (1 - 0.42 * front * v * v), 1.528 - 0.052 * v - 0.09 * front * v * v, -0.01 + Math.cos(a) * r * (1.02 + 0.16 * front * v)];
  }), 110), {
    kind: KIND.shirt, ao: (x, y, z, u, v) => 0.66 + 0.34 * smooth(0, 0.3, v),
    tint: (x, y, z, u, v) => mix(base, line, 0.75 * bump(v, 0.9, 0.018) + 0.6 * Number(Math.sin(u * 190) * Math.sin(v * 21 + Math.round(u * 30)) > 0.86)),
  }, nape);
}

/** Bolso de cuero y lona cruzado, atrás de la cadera derecha. */
function addSatchel(put, [cloth, leather], coarse) {
  const c = [-0.118, 0.945, -0.168];
  const [body, flap] = [cloth, leather].map(tone);
  const field = (x, y, z) => blend(soft(x, y, z, c, [0.088, 0.072, 0.036], 0.022) + 0.0015 * Math.sin(x * 60 + y * 41), soft(x, y, z, [c[0], c[1] + 0.03, c[2] - 0.006], [0.092, 0.046, 0.038], 0.02), 0.003);
  put(mold(field, [c[0] - 0.105, 0.855, c[2] - 0.055], [c[0] + 0.105, 1.035, c[2] + 0.05], 0.0075 * coarse), {
    kind: KIND.shirt, tint: (x, y) => mix(body, flap, smooth(0.925, 0.932, y)),
  }, hips);
  for (const dx of [-0.045, 0.045]) {
    put(box(0.014, 0.05, 0.005, c[0] + dx, 0.915, c[2] - 0.042), { color: leather, kind: KIND.gloss }, hips);
    put(box(0.02, 0.014, 0.007, c[0] + dx, 0.91, c[2] - 0.044), { color: '#b79a5c', kind: KIND.metal }, hips);
  }
  const strap = [[-0.168, 0.99, -0.13], trunkAt(1.05, -1.35, 0.022), trunkAt(1.14, -0.72, 0.023), trunkAt(1.25, -0.05, 0.03), trunkAt(1.36, 0.6, 0.028), [0.092, 1.462, 0.045], [0.086, 1.482, -0.012], [0.07, 1.43, -0.092], trunkAt(1.3, Math.PI - 0.12, 0.024), trunkAt(1.14, Math.PI + 0.5, 0.024), [-0.07, 1.0, -0.15]];
  ribbon(put, strap, 0.0135, { color: leather, kind: KIND.gloss });
}

/** Cordones y costura de bota de montaña sobre la caña. */
function addLaces(put) {
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const y = 0.095 + i * 0.026;
    const z = 0.046 + 0.05 * smooth(0.16, 0.08, y) - 0.004 * i * 0.4;
    const x = s * 0.1045;
    put(rope([[x - 0.02, y, z - 0.008], [x, y + 0.01, z + 0.002], [x + 0.02, y + 0.002, z - 0.008]], 0.0023, 8, 6), { color: '#c9b88f', kind: KIND.rope }, () => [`shin${s > 0 ? 'L' : 'R'}`, `foot${s > 0 ? 'L' : 'R'}`, smooth(0.115, 0.065, y)]);
  }
}

export function addKit(put, kit, coarse) {
  if (kit.pack) addPack(put, kit.pack, coarse);
  if (kit.headphones) addHeadphones(put);
  if (kit.watch) addWatch(put, kit.watch);
  if (kit.pouch) addPouch(put, kit.pouch, coarse);
  if (kit.scarf) addScarf(put, kit.scarf);
  if (kit.satchel) addSatchel(put, kit.satchel, coarse);
  if (kit.laces) addLaces(put);
}
