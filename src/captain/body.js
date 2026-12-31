// Emma, Santiago y el equipo de las boyas (src/buoys), con ropa de trabajo. Comparten esqueleto y piezas con el biólogo.
import * as THREE from '../three.js';
import {
  addCollar, addHand, addHead, addShoe, arm, ball, bump, dresser, leg, loft, mix, nape, only, ribbon, smooth, tone, trunk, trunkAt, withFigure,
} from '../biologist/body.js';
import { box, rod, surface } from '../visual/geometry.js';
import { KIND } from '../visual/solidMaterial.js';
import { CAPTAINS } from './looks.js';

const TAU = Math.PI * 2;
const cloth = KIND.shirt;
const flip = (points, s) => points.map(([x, y, z]) => [x * s, y, z]);

const FACES = {
  emma: {
    f: 1.7, grin: 0.1, cell: 0.0041, SKIN: tone('#ad7350'), TAN: tone('#94593c'), HAIR: tone('#2a1b14'), STUBBLE: tone('#2a1b14'), beard: 0, crow: 0,
    lip: '#99503f', ear: '#a56c4b', fold: '#7d4a34', iris: [[0.075, 0.035, 0.016], [0.03, 0.013, 0.007]], brows: ['#23160f', '#2c1c13', '#1c110c'], hat: '#c8ad7a', band: '#7c3529',
  },
  santiago: {
    f: 0, grin: 0.1, cell: 0.0041, SKIN: tone('#d3a086'), TAN: tone('#c07f63'), HAIR: tone('#4d3524'), STUBBLE: tone('#5a4030'), beard: 0.75, crow: 0.25,
    lip: '#b8776a', ear: '#cf957b', fold: '#a56b57', iris: [[0.1, 0.16, 0.11], [0.045, 0.06, 0.035]], brows: ['#49321f', '#573c28', '#3c2919'],
  },
  keeper: {
    f: 0, grin: 0.35, cell: 0.0041, skin: '#b9825f', SKIN: tone('#b9825f'), TAN: tone('#9d6545'), HAIR: tone('#8b867d'), STUBBLE: tone('#8d877c'), beard: 1, crow: 0.9,
    lip: '#a4695a', ear: '#b27a59', fold: '#87543b', iris: [[0.075, 0.04, 0.02], [0.03, 0.015, 0.008]], brows: ['#7e786d', '#8f887b', '#6a655b'],
  },
  deckhand: {
    f: 0, grin: 0.1, cell: 0.0041, skin: '#8f5f42', SKIN: tone('#8f5f42'), TAN: tone('#774a31'), HAIR: tone('#1d1512'), STUBBLE: tone('#2a1f1a'), beard: 0.35, crow: 0.1,
    lip: '#85503f', ear: '#87573c', fold: '#643d29', iris: [[0.06, 0.03, 0.015], [0.025, 0.012, 0.006]], brows: ['#1c1410', '#261b15', '#15100c'],
  },
  engineer: {
    f: 1.7, grin: 0.1, cell: 0.0041, skin: '#c99a78', SKIN: tone('#c99a78'), TAN: tone('#b27857'), HAIR: tone('#4a2c1c'), STUBBLE: tone('#4a2c1c'), beard: 0, crow: 0.15,
    lip: '#ad6656', ear: '#c18f6e', fold: '#94614a', iris: [[0.09, 0.07, 0.03], [0.04, 0.028, 0.012]], brows: ['#3c2417', '#4a2e1e', '#2f1c12'], hat: '#d9d3c2', band: '#d06a28',
  },
};
const LOOK = {
  emma: { shirt: '#c9b99a', stripe: '#8c4b3c', seam: '#a3917a', trousers: '#b98a2f', trouserSeam: '#8f6820', boot: '#d5d0c2', sole: '#8d877a' },
  santiago: { shirt: '#5d7f8c', stripe: '#5d7f8c', seam: '#45626d', trousers: '#6b6250', trouserSeam: '#4f4839', boot: '#23272a', sole: '#3a3a38' },
  keeper: { shirt: '#d8d2c0', stripe: '#d8d2c0', seam: '#b3ac98', trousers: '#33414f', trouserSeam: '#25303b', boot: '#2a2723', sole: '#4a453d', vest: '#cf5f1f', pockets: ['#d97232', '#b04f18'], cap: ['#24415c', '#1c3349', '#172a3c'] },
  deckhand: { shirt: '#4f5d63', stripe: '#4f5d63', seam: '#3c474c', trousers: '#7a6d55', trouserSeam: '#5d523f', boot: '#23272a', sole: '#3a3a38', vest: '#cf5f1f', pockets: ['#d97232', '#b04f18'], cap: ['#c9c2ae', '#7b3b2a', '#6a3022'] },
  engineer: { shirt: '#e0dccd', stripe: '#6f8ba0', seam: '#b9b4a2', trousers: '#c65f22', trouserSeam: '#96430f', boot: '#d5d0c2', sole: '#8d877a' },
};

/** Trenza y mechones de Emma. */
function addLongHair(put, face) {
  const head = only('head');
  const shade = (u, v) => face.HAIR.map((c) => c * (0.75 + 0.7 * Math.sin(u * 60 + v * 25) ** 2));
  // Pelo recogido hacia la nuca, con más cuerpo que el rapado.
  put(surface(90, 22, (u, v) => {
    const a = Math.PI + (u - 0.5) * 3.9;
    const b = 0.1 + 2.12 * v;
    const edge = smooth(0, 0.06, Math.min(u, 1 - u)) * smooth(1, 0.85, v);
    const r = 0.011 * edge + 0.0014 * Math.sin(a * 34 + v * 9) * edge - 0.001;
    return [Math.sin(a) * Math.sin(b) * (0.0755 + r), 1.665 + Math.cos(b) * (0.09 + r), 0.004 + Math.cos(a) * Math.sin(b) * (0.095 + r)];
  }), { kind: cloth, wave: 1, tint: (x, y, z, u, v) => shade(u * 3, v) }, head);
  const sway = (x, y) => (y > 1.5 ? ['chest', 'head', smooth(1.48, 1.58, y)] : ['spine', 'chest', smooth(1.17, 1.33, y)]);
  put(loft([[0, 1.58, -0.083], [0.004, 1.53, -0.105], [0.012, 1.45, -0.128], [0.026, 1.34, -0.142], [0.036, 1.24, -0.142], [0.04, 1.17, -0.137]], (v, a) => {
    const knots = 1 + 0.2 * Math.cos(2 * a + Math.sin(v * 48) * 1.5) + 0.11 * Math.sin(v * 48 + (Math.sin(a) > 0 ? 1.6 : 0));
    const r = (0.023 - 0.009 * v) * knots * smooth(1.02, 0.95, v);
    return [r * 1.12, r * 0.85];
  }, 18, 70), { kind: cloth, wave: 1, tint: (x, y, z, u, v) => (v > 0.9 && v < 0.93 ? tone('#7c3529') : shade(u, v * 2)) }, sway);
  for (const s of [-1, 1]) for (const [dx, long] of [[0, 0.095], [0.004, 0.07]]) {
    put(loft([[s * (0.066 + dx), 1.672, 0.055], [s * (0.0725 + dx), 1.64, 0.05], [s * (0.074 + dx), 1.672 - long * 0.75, 0.042], [s * (0.069 + dx), 1.672 - long - 0.01, 0.046]], (v) => {
      const r = 0.0042 * Math.sin(Math.PI * (0.18 + 0.8 * v));
      return [r * 0.7, r * 1.5];
    }, 7, 14), { kind: cloth, wave: 1, tint: (x, y, z, u, v) => shade(u, v) }, head);
  }
}

/** Gorra gastada de Santiago: copa de paneles y visera curva. */
function addCap(put, colors = ['#d3cbb7', '#38505c', '#2f434d']) {
  const head = only('head');
  const [front, side, brim] = colors.map(tone);
  put(surface(72, 20, (u, v) => {
    const a = u * TAU;
    const b = 0.001 + 1.42 * v;
    const seam = 0.0014 * bump(Math.abs(Math.sin(a * 3)), 0, 0.09) + 0.0012 * Math.sin(a * 5 + v * 7);
    const r = 0.0125 - seam;
    return [Math.sin(a) * Math.sin(b) * (0.0745 + r), 1.67 + Math.cos(b) * (0.084 + r) + 0.012 * smooth(0.4, 1, Math.cos(a)) * Math.sin(b), 0.006 + Math.cos(a) * Math.sin(b) * (0.0945 + r)];
  }), {
    kind: cloth,
    tint(x, y, z, u, v) {
      const a = Math.abs(Math.atan2(Math.sin(u * TAU), Math.cos(u * TAU)));
      const c = mix(front, side, smooth(0.98, 1.02, a));
      return v < 0.05 ? side : c.map((q) => q * (0.9 + 0.1 * Math.sin(x * 60) * Math.sin(z * 50)) * (v > 0.95 ? 0.75 : 1));
    },
  }, head);
  for (const under of [0, 1]) put(surface(28, 12, (u, v) => {
    const a = (u - 0.5) * 2.05;
    const reach = 0.0785 * v * Math.cos(a * 0.76) ** 0.5;
    const x = Math.sin(a) * (0.083 + 0.018 * v);
    return [x, 1.6935 - 4.2 * x * x - 0.2 * reach - under * 0.0032, 0.004 + Math.cos(a) * 0.104 + reach];
  }), { kind: cloth, ao: under ? 0.6 : 1, tint: (x, y, z, u, v) => brim.map((c) => c * (under ? 0.8 : v > 0.93 ? 1.6 : 1 + 0.12 * Math.sin(v * 50))) }, head);
}

function build(id, open) {
  const { put, build: finish } = dresser();
  const face = FACES[id];
  const L = LOOK[id];
  const woman = face.f > 0;
  const skin = { color: face.skin ?? CAPTAINS[id].skin, kind: KIND.skin, decal: () => [0, 0] };
  addHead(put, { hat: woman, look: face });
  if (woman) addLongHair(put, face); else addCap(put, L.cap);
  const thin = woman ? 0.009 : 0;
  put(loft([[0, 1.43, -0.014], [0, 1.5, -0.01], [0, 1.585, 0.008]], (v) => [0.066 - thin - 0.013 * smooth(0, 0.6, v), 0.063 - thin - 0.008 * smooth(0, 0.6, v)], 22, 10), { ...skin, ao: (x, y) => 1 - 0.45 * smooth(1.5, 1.55, y) }, nape);
  put(surface(16, 8, (u, v) => trunkAt(1.33 + 0.12 * v, (u - 0.5) * 1.1, 0.002)), skin, trunk);

  // Camisa de trabajo de manga larga remangada; la de Emma, a rayas finas.
  const fabric = (x, y, z, stripes) => {
    const worn = 0.93 + 0.09 * Math.sin(x * 27 + 2 * Math.sin(y * 19)) * Math.sin(y * 23 + z * 17);
    return mix(tone(L.shirt), tone(L.stripe), woman ? 0.75 * smooth(0.55, 0.9, Math.sin(stripes)) : 0).map((c) => c * worn);
  };
  const shirtAt = (u, v, out = 0) => {
    const y = 0.93 + 0.52 * v;
    const a = 0.16 * smooth(1.33, 1.45, y) + (TAU - 0.32 * smooth(1.33, 1.45, y)) * u;
    return trunkAt(y, a, (0.013 + 0.004 * Math.sin(a * 6 + y * 14) * smooth(1.4, 1.1, y) + 0.0025 * Math.sin(a * 13 - y * 33)) * smooth(1.47, 1.42, y) + 0.004 + out);
  };
  put(surface(80, 40, (u, v) => shirtAt(u, v)), { kind: cloth, tint: (x, y, z) => fabric(x, y, z, y * 330) }, trunk);
  put(surface(2, 26, (u, v) => shirtAt(0.008 + (u - 0.5) * 0.03, v, 0.003)), { color: L.seam, kind: cloth }, trunk);
  for (let i = 0; i < 6; i++) {
    const [x, y, z] = shirtAt(0.008, 0.06 + i * 0.155, 0.006);
    put(ball(0.0058, x, y, z, 1, 1, 0.5, 8), { color: '#d9d2c0', kind: KIND.gloss }, trunk);
  }
  addCollar(put, L.shirt);
  for (const s of [-1, 1]) {
    const line = flip([[0.13, 1.4, -0.01], [0.18, 1.368, -0.012], [0.206, 1.265, -0.014], [0.226, 1.135, -0.014], [0.235, 1.035, -0.007]], s);
    put(loft(line, (v, a) => {
      const elbow = bump(v, 0.7, 0.12);
      const cuff = smooth(0.86, 0.885, v);
      const r = 0.045 - thin * 0.7 + 0.014 * smooth(0, 0.3, v) - 0.012 * smooth(0.45, 1, v) + 0.004 * Math.sin(a * 3 + v * 21) * (0.4 + elbow) + 0.006 * cuff;
      return [r, r + 0.005];
    }, 26, 44), { kind: cloth, tint: (x, y, z, u, v) => (v > 0.86 ? tone(L.seam) : fabric(x, y, z, v * 170)) }, arm(s));
    const fore = flip([[0.23, 1.09, -0.01], [0.238, 1.0, -0.004], [0.246, 0.88, 0.004]], s);
    put(loft(fore, (v) => [0.039 - 0.0185 * smooth(0, 1, v) - thin * 0.4, 0.044 - 0.017 * smooth(0, 1, v) - thin * 0.4], 18, 16), skin, arm(s));
    addHand(put, s, skin, s < 0 && !open); // la derecha empuña el timón
  }

  // Pantalón largo metido en botas de hule.
  const drill = (x, y, z) => tone(L.trousers).map((c) => c * (0.92 + 0.1 * Math.sin(x * 31 + y * 13) * Math.sin(y * 27 + z * 21)));
  const shiny = woman ? KIND.plastic : cloth; // el peto de Emma es impermeable
  put(surface(44, 14, (u, v) => {
    const a = u * TAU;
    const y = 0.83 + (woman ? 0.27 : 0.2) * v;
    return trunkAt(y, a, (woman ? 0.031 : 0.027) + 0.003 * Math.sin(a * 5 + y * 20));
  }), { kind: shiny, tint: drill, ao: 0.9 }, (x, y) => ['hips', 'spine', smooth(0.99, 1.13, y)]);
  for (const s of [-1, 1]) {
    put(loft(flip([[0.082, 0.915, -0.004], [0.094, 0.72, 0.003], [0.1, 0.5, 0.006], [0.102, 0.31, -0.012]], s), (v, a) => {
      const r = 0.099 - 0.027 * smooth(0, 1, v) + 0.0045 * Math.sin(a * 4 + v * 17) * (0.3 + v) + 0.003 * Math.sin(v * 46 + a) * bump(v, 0.66, 0.16);
      return [r - 0.004, r + 0.002];
    }, 26, 36), { kind: shiny, tint: drill }, leg(s));
    put(loft(flip([[0.101, 0.375, -0.008], [0.102, 0.3, -0.013], [0.104, 0.16, -0.014], [0.104, 0.06, -0.008]], s), (v) => {
      const r = 0.071 - 0.014 * smooth(0.05, 0.8, v) - 0.011 * smooth(0.27, 0.17, v) + // por dentro del pantalón, más ceñida
         0.003 * (bump(v, 0, 0.03) + 0.4 * Math.sin(v * 24) * smooth(0.4, 0.8, v));
      return [r - 0.004, r + 0.003];
    }, 24, 24), { color: L.boot, kind: KIND.plastic }, leg(s));
    addShoe((geometry, options, follow) => { // la caña de la bota pide un pie más ancho
      const p = geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, s * 0.104 + (p.getX(i) - s * 0.104) * 1.14, p.getY(i) * 1.12, p.getZ(i) * 1.05);
      put(geometry, options, follow);
    }, s, L.boot, L.sole, 0);
    if (!woman) {
      put(box(0.018, 0.12, 0.105, s * 0.187, 0.7, 0.002), { color: '#5f5747', kind: cloth }, leg(s));
      put(box(0.023, 0.032, 0.11, s * 0.187, 0.752, 0.002), { color: '#544d3e', kind: cloth }, leg(s));
    }
  }

  if (woman) {
    // Peto impermeable: pechera, espalda, tirantes con hebilla y bolsillo.
    const bibAt = (u, v, out = 0) => trunkAt(1.06 + 0.265 * v, (u - 0.5) * (1.95 - 0.55 * v), 0.034 + out);
    const edge = (u, v) => smooth(0.05, 0.025, Math.min(u, 1 - u, 1 - v));
    put(surface(26, 18, (u, v) => bibAt(u, v, 0.003 * edge(u, v))), { kind: shiny, tint: (x, y, z, u, v) => mix(drill(x, y, z), tone(L.trouserSeam), 0.6 * edge(u, v)) }, trunk);
    put(surface(20, 12, (u, v) => trunkAt(1.06 + 0.16 * v, Math.PI + (u - 0.5) * (1.9 - 0.9 * v), 0.034)), { kind: shiny, tint: drill }, trunk);
    put(surface(10, 6, (u, v) => bibAt(0.3 + 0.4 * u, 0.3 + 0.4 * v, 0.006)), { kind: shiny, tint: (x, y, z, u, v) => mix(drill(x, y, z), tone(L.trouserSeam), v > 0.8 || Math.min(u, 1 - u) < 0.06 ? 0.6 : 0.12) }, trunk);
    for (const s of [-1, 1]) {
      const strap = [trunkAt(1.3, s * 0.6, 0.041), trunkAt(1.37, s * 0.66, 0.034), [s * 0.1, 1.445, 0.05], [s * 0.098, 1.476, -0.012], [s * 0.088, 1.42, -0.1], trunkAt(1.32, Math.PI - s * 0.36, 0.032), trunkAt(1.2, Math.PI - s * 0.3, 0.041)];
      ribbon(put, strap, 0.017, { color: '#2c2f31', kind: cloth });
      const [x, y, z] = trunkAt(1.302, s * 0.6, 0.046);
      put(box(0.034, 0.026, 0.006, x, y, z), { color: '#a9a69c', kind: KIND.metal }, trunk);
    }
  } else {
    // Chaleco de pesca abierto, con bolsillos y una mosca prendida.
    const open = (y) => 0.5 + 0.12 * smooth(1.2, 1.42, y);
    const olive = tone(L.vest ?? '#5b6243');
    const vestAt = (u, v, out = 0) => {
      const y = 0.96 + 0.475 * v;
      const a = open(y) + (TAU - 2 * open(y)) * u;
      return trunkAt(y, a, 0.037 + 0.005 * Math.sin(a * 7 + y * 12) * smooth(1.35, 1, y) + out);
    };
    // La sisa: cerca del hombro la tela se mete hacia el cuello para dejar salir la manga.
    put(surface(70, 26, (u, v) => {
      const [x, y, z] = vestAt(u, v);
      const pit = smooth(0.12, 0.17, Math.abs(x)) * smooth(1.27, 1.36, y);
      return [x * (1 - 0.13 * pit), y + 0.02 * pit, z];
    }), { kind: cloth, tint: (x, y, z, u, v) => olive.map((c) => c * (Math.min(u, 1 - u) < 0.02 || v < 0.03 ? 0.7 : 0.93 + 0.09 * Math.sin(x * 33 + y * 21) * Math.sin(y * 17 + z * 29))) }, trunk);
    for (const s of [-1, 1]) for (const [y0, h, w] of [[1.0, 0.115, 0.5], [1.2, 0.085, 0.4]]) {
      const patch = (lift, from, to) => surface(10, 6, (u, v) => {
        const y = y0 + h * (from + (to - from) * v);
        const rim = smooth(0, 0.12, Math.min(u, 1 - u)) * (0.6 + 0.4 * smooth(0, 0.15, v));
        return trunkAt(y, s * (0.68 + w * u), 0.042 + lift * rim);
      });
      put(patch(0.014, 0, 1), { color: L.pockets?.[0] ?? '#666d4b', kind: cloth }, trunk);
      put(patch(0.02, 0.68, 1.04), { color: L.pockets?.[1] ?? '#4c5338', kind: cloth }, trunk);
    }
    const [x, y, z] = trunkAt(1.36, -0.62, 0.044);
    put(rod([x - 0.012, y - 0.008, z], [x + 0.014, y + 0.006, z + 0.004], 0.0016, 5), { color: '#b8b4aa', kind: KIND.metal }, trunk);
    put(ball(0.006, x, y, z + 0.004, 1.5, 0.8, 0.8, 8), { color: '#a83c2a', kind: cloth }, trunk);
  }
  return finish();
}

const made = new Map();
/** La malla se crea la primera vez que alguien la lleva y se comparte entre barcos. */
export function captainBody(id, open = false) { // open: con la mano derecha abierta
  const key = open ? `${id}+` : id;
  if (!made.has(key)) made.set(key, withFigure(FACES[id].f > 0 ? 1 : 0, () => build(id, open)));
  return made.get(key);
}
