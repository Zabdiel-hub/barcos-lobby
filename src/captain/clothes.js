// Ropa de trabajo esculpida de una pieza: camisa remangada, pantalón o peto, chaleco, cuello y cinturón.
import { arm, ball, bump, carve, leg, mix, nape, ribbon, smooth, tone, trunk, trunkAt, trunkGap } from '../biologist/body.js';
import { blend, chain, limb } from '../fishing/view/sdf.js';
import { box, rod, surface } from '../visual/geometry.js';
import { KIND } from '../visual/solidMaterial.js';
import { cut, mold, seal } from './sculpt.js';

const cloth = KIND.shirt;
const TAU = Math.PI * 2;
const turn = (x, z) => Math.abs(Math.atan2(x, z + 0.006)); // 0 en el pecho, pi en la espalda
const V = (y) => 0.004 + 0.05 * smooth(1.345, 1.46, y);    // escote

/** Cuello y escote de piel. */
export function addNeck(put, look, slim, coarse) {
  const field = (x0, y, z) => {
    const x = Math.abs(x0);
    let d = limb(x, y, z, [0, 1.43, -0.018, 0.056 - 0.008 * slim], [0, 1.575, 0.004, 0.0515 - 0.0075 * slim]);
    d = blend(d, limb(x, y, z, [0.041, 1.57, -0.016, 0.011], [0.011, 1.462, 0.04, 0.009]), 0.016); // músculo del cuello
    d = blend(d, limb(x, y, z, [0, 1.535, 0.043 - 0.004 * slim, 0.009 - 0.004 * slim], [0, 1.515, 0.043, 0.008 - 0.003 * slim]), 0.012); // nuez
    let chest = cut(trunkGap(x, y, z) - 0.002, y - 1.462, 0.03);
    chest = blend(chest, limb(x, y, z, [0.014, 1.449, 0.057, 0.006], [0.07, 1.452, 0.04, 0.005]), 0.012); // clavículas
    return blend(d, chest, 0.03);
  };
  const [skin, tan] = [tone(look.skin), look.TAN];
  put(mold(field, [-0.1, 1.32, -0.1], [0.1, 1.59, 0.15], 0.007 * coarse), {
    kind: KIND.skin, decal: () => [0, 0], ao: (x, y) => 1 - 0.35 * smooth(1.5, 1.56, y),
    band: (x, y) => 0.25 * bump(y, 1.42, 0.05), tint: (x, y) => mix(skin, tan, 0.3 * smooth(1.5, 1.4, y)),
  }, nape);
}

const SLEEVE = [[0.128, 1.402, -0.01, 0.049], [0.178, 1.37, -0.012, 0.0545], [0.205, 1.265, -0.014, 0.0505], [0.225, 1.135, -0.013, 0.0465], [0.2355, 1.035, -0.007, 0.046]];
export function addShirt(put, L, slim, coarse) {
  const sleeve = SLEEVE.map(([x, y, z, r]) => [x - 0.007 * slim * smooth(1.2, 1.35, y), y, z, r - 0.0105 * slim * smooth(1.05, 1.25, y)]);
  const arms = (x, y, z) => {
    let d = chain(x, y, z, sleeve, 0.012);
    const near = bump(y, 1.14, 0.05) + 0.45 * bump(y, 1.3, 0.05) + 0.25;
    d += 0.0042 * near * Math.sin(y * 105 + z * 38 + 1.6 * Math.sin(z * 34 + y * 21)); // arrugas del codo
    d -= 0.0055 * smooth(1.088, 1.082, y) - 0.0016 * bump(y, 1.064, 0.004); // vuelta de la manga
    return cut(d, 1.042 - y, 0.004);
  };
  const torso = (x, y, z) => {
    const tucked = smooth(L.tuck[0], L.tuck[1], y); // por dentro del pantalón va pegada
    const slack = 0.001 + 0.0095 * tucked + 0.006 * bump(y, 1.045, 0.03) * tucked;
    const folds = 0.0036 * Math.sin(x * 46 + y * 34 + 1.7 * Math.sin(y * 27 + z * 9)) * smooth(1.42, 1.2, y) * tucked + 0.002 * tucked * Math.sin(y * 74 - Math.abs(x) * 58);
    return cut(cut(trunkGap(x, y, z) - slack - folds, y - 1.462, 0.014), 0.94 - y, 0.01);
  };
  const field = (x0, y, z) => {
    const x = Math.abs(x0);
    let d = blend(torso(x0, y, z), limb(x, y, z, [0.05, 1.468, -0.022, 0.026], [0.15, 1.424, -0.014, 0.0365 - 0.009 * slim]), 0.03);
    d = blend(d, arms(x, y, z), 0.003 + 0.023 * smooth(1.18, 1.3, y)); // más abajo la manga no se pega a la cintura
    if (z > 0) {
      d -= 0.0024 * smooth(0.0165, 0.0145, Math.abs(x0 - 0.002)) * smooth(1.44, 1.4, y); // tapeta de los botones
      d = carve(d, Math.max(x - V(y), 1.343 - y, -0.007 - trunkGap(x0, y, z)), 0.003);
    }
    return d;
  };
  const isArm = (x, y, z) => arms(Math.abs(x), y, z) < torso(x, y, z);
  const [base, seam] = [tone(L.shirt), tone(L.seam)];
  put(mold(field, [-0.295, 0.93, -0.155], [0.295, 1.505, 0.165], 0.0105 * coarse), {
    kind: cloth, ao: 1,
    tint: (x, y, z) => mix(base, seam, isArm(x, y, z) ? 0.55 * smooth(1.09, 1.08, y) : 0.4 * Number(z > 0 && Math.abs(x) < 0.013)),
    // Rayas tejidas: cuántas van desde el borde. Las dibuja el material.
    decal: L.striped ? (u, v, x, y, z) => [1 + (1.52 - y) * 44, 0] : undefined,
  }, (x, y, z) => (isArm(x, y, z) ? arm(Math.sign(x) || 1)(x, y) : trunk(x, y)));
  for (let i = 0; i < 5; i++) {
    const y = 1.03 + i * 0.079;
    let z = 0.22;
    for (let k = 0; k < 40; k++) z -= field(0.002, y, z) * 0.7;
    put(ball(0.0056, 0.002, y, z + 0.001, 1, 1, 0.45, 10), { color: '#e2dbc9', kind: KIND.gloss }, trunk);
  }
  // Cuello: se levanta pegado a la nuca, dobla y cae en dos picos.
  const profile = [[0.058, 0.06, 1.462], [0.0605, 0.0625, 1.488], [0.0635, 0.066, 1.506], [0.0695, 0.072, 1.511], [0.079, 0.081, 1.5], [0.09, 0.09, 1.482], [0.101, 0.098, 1.464]];
  put(surface(64, 12, (u, v) => {
    const a = 0.36 + (TAU - 0.72) * u;
    const front = smooth(1.55, 0.36, Math.min(a, TAU - a));
    const q = v * 6;
    const i = Math.min(5, Math.floor(q));
    const [rx, rz, y] = profile[i].map((p, k) => p + (profile[i + 1][k] - p) * (q - i));
    const wide = 1 - 0.07 * slim;
    return [Math.sin(a) * (rx * wide + 0.004 * front * v), y - front * (0.016 + 0.046 * v * v + 0.006 * v), -0.014 + Math.cos(a) * (rz * wide + front * 0.024 * v)];
  }), { kind: cloth, ao: (x, y, z, u, v) => 0.62 + 0.38 * smooth(0.1, 0.5, v), tint: (x, y, z, u, v) => mix(base, seam, 0.45 * smooth(0.9, 0.95, Math.max(v, Math.abs(u - 0.5) * 1.95))) }, trunk);
}

/** Pantalón de trabajo; con `bib`, peto impermeable con pechera. */
export function addTrousers(put, L, slim, bib, coarse) {
  const line = [[0.079, 0.9, -0.004, 0.0945], [0.0915, 0.72, 0.002, 0.0815], [0.099, 0.5, 0.006, 0.0675], [0.102, 0.375, -0.01, 0.0605], [0.1025, 0.3, -0.012, 0.046]].map(([x, y, z, r]) => [x, y, z, r - 0.004 * slim]);
  const top = bib ? 1.075 : 1.004;
  const field = (x0, y, z) => {
    const x = Math.abs(x0);
    const crush = 0.8 * bump(y, 0.5, 0.06) + 0.9 * bump(y, 0.4, 0.035) + 0.45 * bump(y, 0.68, 0.12);
    const wrinkle = 0.0026 * crush * (Math.sin(y * 92 + z * 42 + x * 30 + 1.8 * Math.sin(z * 34 + x0 * 13)) + 0.8 * Math.sin(y * 57 - z * 63 + x0 * 47)) + 0.003 * bump(y, 0.87, 0.06) * Math.sin(y * 85 - x * 95) * smooth(-0.02, 0.05, z);
    let legs = chain(x, y, z, line, 0.03) + wrinkle;
    legs = -blend(-legs, x + 0.0035, 0.006) > legs ? cut(legs, -x + 0.0015, 0.008) : legs; // las perneras no se funden
    let d = cut(trunkGap(x0, y, z) - (bib ? 0.011 : 0.0145) + 0.05 * smooth(0.95, 0.83, y) + wrinkle * 0.6, 0.82 - y, 0.04);
    d = cut(d, y - top, 0.008);
    d = blend(d, legs, 0.035);
    if (bib) {
      const arc = turn(x0, z) * 0.15;
      const gap = trunkGap(x0, y, z);
      const lift = 0.012 + 0.0115 * smooth(1.0, 1.11, y); // la pechera se despega sobre la camisa
      const front = cut(cut(gap - lift, arc - (0.163 - 0.062 * smooth(1.07, 1.25, y)), 0.007), Math.abs(y - 1.14) - 0.187, 0.007);
      const behind = cut(cut(gap - lift, (Math.PI * 0.15 - arc) - (0.18 - 0.115 * smooth(1.06, 1.22, y)), 0.007), Math.abs(y - 1.09) - 0.135, 0.007);
      d = blend(d, Math.min(front, behind), 0.012);
      // Bolsillo del pecho.
      const pocket = cut(cut(gap - 0.0275, Math.abs(x0) - 0.054, 0.004), Math.abs(y - 1.185) - 0.052, 0.004);
      d = blend(d, pocket, 0.003);
    } else {
      // Bolsillos de carga con tapa.
      const side = Math.max(Math.abs(x - 0.1665) - 0.0125, Math.abs(y - 0.7) - 0.062, Math.abs(z) - 0.05);
      const flap = Math.max(Math.abs(x - 0.168) - 0.0155, Math.abs(y - 0.752) - 0.017, Math.abs(z) - 0.0535);
      d = blend(d, Math.min(side, flap), 0.006);
    }
    return cut(d, 0.312 - y, 0.004);
  };
  const [base, seam] = [tone(L.trousers), tone(L.trouserSeam)];
  put(mold(field, [-0.215, 0.3, -0.165], [0.215, bib ? 1.34 : 1.015, 0.19], 0.0108 * coarse), {
    kind: bib ? KIND.plastic : cloth, ao: 1,
    tint(x, y, z) {
      const arc = turn(x, z) * 0.15;
      let k = 0;
      if (bib) {
        const hem = smooth(1.306, 1.312, y) + smooth(0.0085, 0.0045, Math.abs(arc - (0.163 - 0.062 * smooth(1.07, 1.25, y)))) * smooth(1.07, 1.09, y) * Number(z > 0);
        const pocket = Number(z > 0) * smooth(0.0085, 0.0045, Math.abs(y - 1.232)) * smooth(0.058, 0.054, Math.abs(x));
        k = Math.min(1, hem + pocket);
      } else k = smooth(0.006, 0.003, Math.abs(x)) * Number(z > 0 && y > 0.87) + 0.5 * smooth(0.985, 0.99, y);
      return mix(base, seam, 0.6 * k).map((c) => c * (1 - 0.14 * smooth(0.42, 0.33, y)));
    },
  }, (x, y) => {
    if (y > 0.93) return bib && y > 1.12 ? trunk(x, y) : ['hips', 'spine', smooth(0.99, 1.13, y)];
    const [a, b, t] = leg(Math.sign(x) || 1)(x, y);
    return [a, b, y > 0.7 ? t * smooth(0, 0.03, Math.abs(x)) : t]; // el centro sigue a la cadera
  });
  if (bib) {
    for (const s of [-1, 1]) {
      const strap = [trunkAt(1.29, s * 0.56, 0.03), trunkAt(1.37, s * 0.62, 0.026), [s * 0.094, 1.447, 0.05], [s * 0.09, 1.474, -0.012], [s * 0.082, 1.43, -0.094], trunkAt(1.32, Math.PI - s * 0.34, 0.025), trunkAt(1.19, Math.PI - s * 0.3, 0.031)];
      ribbon(put, strap, 0.0165, { color: '#33373a', kind: cloth });
      const [x, y, z] = trunkAt(1.293, s * 0.56, 0.0335);
      put(box(0.036, 0.03, 0.0045, x, y, z), { color: '#b4b0a4', kind: KIND.metal }, trunk);
      put(ball(0.0062, x, y - 0.002, z + 0.004, 1, 1, 0.5, 10), { color: '#d9d4c4', kind: KIND.metal }, trunk);
    }
    return;
  }
  // Cinturón de cuero con hebilla.
  put(seal(surface(72, 6, (u, v) => trunkAt(0.977 + 0.034 * v, u * TAU + Math.PI, 0.0185 + 0.005 * Math.sin(Math.PI * v) ** 0.4)), 72), { color: '#4a3020', kind: KIND.gloss, ao: 0.9 }, trunk);
  const [x, y, z] = trunkAt(0.994, 0, 0.026);
  for (const [w, h, dx, dy] of [[0.046, 0.0055, 0, 0.0185], [0.046, 0.0055, 0, -0.0185], [0.0055, 0.042, 0.0205, 0], [0.0055, 0.042, -0.0205, 0], [0.0035, 0.004, 0, 0]]) {
    put(box(w + (dx || dy ? 0 : 0.03), h, 0.005, x + dx, y + dy, z), { color: '#b9b3a0', kind: KIND.metal }, trunk);
  }
}

/** Chaleco de pesca abierto, con cuatro bolsillos y una mosca prendida. */
export function addVest(put, L, coarse) {
  const open = (y) => 0.077 + 0.02 * smooth(1.2, 1.42, y); // medio hueco del pecho
  const field = (x0, y, z) => {
    const x = Math.abs(x0);
    const gap = trunkGap(x0, y, z);
    const arc = turn(x0, z) * 0.15;
    const sag = 0.0028 * Math.sin(arc * 60 + y * 30) * smooth(1.35, 1, y);
    let d = cut(gap - 0.0225 - 0.02 * smooth(1.37, 1.44, y) - sag, Math.abs(y - 1.232) - 0.214, 0.008);
    d = blend(d, cut(limb(x, y, z, [0.05, 1.468, -0.022, 0.0355], [0.15, 1.424, -0.014, 0.047]), x - 0.143, 0.012), 0.02); // hombros
    d = carve(d, arc - open(y), 0.006);
    d = carve(d, Math.hypot((x - 0.215) / 0.062, (y - 1.335) / 0.1, (z + 0.012) / 0.088) * 0.075 - 0.075, 0.008); // sisa
    d = carve(d, Math.hypot(x, z + 0.012) - 0.07 + 2 * Math.max(0, 1.45 - y), 0.008);
    if (z > -0.02) for (const [yc, h, lift] of [[1.084, 0.05, 0.0135], [1.236, 0.04, 0.0105]]) {
      const pad = cut(cut(gap - 0.0225 - lift, Math.abs(arc - 0.146) - 0.036, 0.008), Math.abs(y - yc) - h, 0.008);
      const flap = cut(cut(gap - 0.0265 - lift, Math.abs(arc - 0.146) - 0.0385, 0.005), Math.abs(y - yc - h + 0.008) - 0.0135, 0.005);
      d = blend(d, Math.min(pad, flap), 0.005);
    }
    return d;
  };
  const base = tone(L.vest ?? '#646b48');
  const [pocket, flap] = (L.pockets ?? ['#6d7450', '#525a3b']).map(tone);
  put(mold(field, [-0.235, 1.0, -0.175], [0.235, 1.5, 0.19], 0.0105 * coarse), {
    kind: cloth,
    tint(x, y, z) {
      const arc = turn(x, z) * 0.15;
      const patch = Number(z > -0.02) * smooth(0.041, 0.037, Math.abs(arc - 0.146));
      const inPocket = patch * Math.max(smooth(0.055, 0.05, Math.abs(y - 1.084)), smooth(0.043, 0.038, Math.abs(y - 1.236)));
      const inFlap = patch * Math.max(smooth(0.017, 0.013, Math.abs(y - 1.126)), smooth(0.017, 0.013, Math.abs(y - 1.268)));
      const hem = Math.max(Number(z > 0) * smooth(0.013, 0.008, arc - open(y)), smooth(1.03, 1.025, y));
      return mix(mix(mix(base, pocket, inPocket), flap, inFlap), flap, 0.55 * hem);
    },
  }, trunk);
  const [x, y, z] = trunkAt(1.36, -0.72, 0.03);
  put(rod([x - 0.012, y - 0.008, z], [x + 0.014, y + 0.006, z + 0.004], 0.0014, 6), { color: '#c4c0b4', kind: KIND.metal }, trunk);
  put(ball(0.0055, x, y, z + 0.004, 1.5, 0.8, 0.8, 10), { color: '#b2402d', kind: cloth }, trunk);
}
