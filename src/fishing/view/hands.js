// Manos y antebrazos. Ejes de la caña: +Y hacia la punta, +Z arriba, +X derecha.
// Medidas reales en metros; el grupo que las contiene las escala a la panga.
import * as THREE from '../../three.js';
import { createBuilder } from '../../visual/geometry.js';
import { PALETTE as C } from '../../visual/settings.js';
import { KIND } from '../../visual/solidMaterial.js';
import { blend, chain, limb, meshField } from './sdf.js';

// Derecha: envuelve la empuñadura (eje Y en el origen), pulgar por encima.
const finger = (y, r, reach = 1) => [
  [0.031, y * 0.92, 0.016, r * 1.18],
  [0.030 * reach, y, -0.020, r * 1.04],
  [-0.004, y, -0.030 * reach, r * 0.95],
  [-0.025, y + 0.001, -0.010, r * 0.84],
];
const RIGHT = {
  fingers: [finger(0.034, 0.0096), finger(0.0125, 0.0100), finger(-0.0125, 0.0096), finger(-0.033, 0.0084, 0.95)],
  thumb: [[0.016, -0.058, 0.022, 0.0155], [0.002, -0.020, 0.029, 0.0120], [-0.007, 0.014, 0.026, 0.0104], [-0.005, 0.037, 0.0225, 0.0088]],
  palm: [
    [[0.030, 0.030, 0.017, 0.0125], [0.026, -0.080, 0.018, 0.0170]],
    [[0.031, 0.006, 0.018, 0.0130], [0.026, -0.080, 0.016, 0.0180]],
    [[0.032, -0.026, 0.013, 0.0125], [0.030, -0.084, 0.008, 0.0170]],
  ],
  wrist: [[0.028, -0.084, 0.013, 0.0205], [0.040, -0.165, -0.004, 0.0235]],
  sleeve: [[0.0375, -0.148, -0.001, 0.0335], [0.062, -0.300, -0.036, 0.0430], [0.085, -0.440, -0.070, 0.0500]],
  nails: [{ at: [-0.0052, 0.0375, 0.0302], tilt: [-0.25, 0.05, 0] }],
  min: [-0.045, -0.185, -0.050], max: [0.075, 0.055, 0.052],
};

// Izquierda: pellizca el pomo de la manivela (origen), con la palma hacia atrás.
const LEFT = {
  fingers: [
    [[-0.058, -0.020, 0.030, 0.0112], [-0.040, 0.020, 0.032, 0.0100], [-0.016, 0.026, 0.020, 0.0092], [-0.003, 0.013, 0.007, 0.0080]],
    [[-0.066, -0.016, 0.012, 0.0116], [-0.050, 0.028, 0.012, 0.0104], [-0.024, 0.030, 0.001, 0.0095], [-0.009, 0.013, -0.008, 0.0082]],
    [[-0.071, -0.022, -0.007, 0.0112], [-0.058, 0.021, -0.011, 0.0100], [-0.034, 0.020, -0.022, 0.0092], [-0.025, -0.002, -0.024, 0.0082]],
    [[-0.073, -0.032, -0.024, 0.0098], [-0.063, 0.004, -0.031, 0.0088], [-0.043, 0.002, -0.040, 0.0080], [-0.036, -0.016, -0.039, 0.0072]],
  ],
  thumb: [[-0.060, -0.072, 0.022, 0.0150], [-0.036, -0.046, 0.026, 0.0118], [-0.013, -0.027, 0.020, 0.0102], [0.004, -0.012, 0.010, 0.0086]],
  palm: [
    [[-0.058, -0.022, 0.028, 0.0130], [-0.076, -0.108, 0.006, 0.0175]],
    [[-0.066, -0.020, 0.010, 0.0135], [-0.080, -0.108, 0.000, 0.0180]],
    [[-0.071, -0.030, -0.014, 0.0130], [-0.082, -0.108, -0.006, 0.0170]],
  ],
  wrist: [[-0.080, -0.108, 0.000, 0.0205], [-0.098, -0.190, -0.014, 0.0235]],
  sleeve: [[-0.094, -0.172, -0.011, 0.0335], [-0.128, -0.320, -0.040, 0.0430], [-0.160, -0.460, -0.070, 0.0500]],
  nails: [
    { at: [0.0035, -0.0095, 0.0180], tilt: [0.45, 0.35, -0.9] },
    { at: [-0.0065, 0.0200, 0.0165], tilt: [0.75, -0.5, 0.6] },
  ],
  min: [-0.125, -0.210, -0.060], max: [0.020, 0.052, 0.055],
};

const hash = (x) => {
  const s = Math.sin(x * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

function buildHand({ fingers, thumb, palm, wrist, sleeve, nails, min, max }) {
  const { add, build } = createBuilder();
  const field = (x, y, z) => {
    let palmD = chain(x, y, z, wrist);
    for (const [a, b] of palm) palmD = blend(palmD, limb(x, y, z, a, b), 0.014);
    let d = 1;
    for (const f of fingers) d = blend(d, chain(x, y, z, f, 0.006), 0.0025); // los dedos se tocan sin fundirse
    d = blend(d, palmD, 0.010);
    d = blend(d, chain(x, y, z, thumb, 0.007), 0.007);
    // Nudillos y tendones: relieve muy leve en el dorso.
    for (const f of fingers) {
      const k = f[1];
      d -= 0.0007 * Math.exp(-((x - k[0]) ** 2 + (y - k[1]) ** 2 + (z - k[2]) ** 2) / 0.00008);
      const m = f[0];
      d -= 0.0014 * Math.exp(-((x - m[0]) ** 2 + (y - m[1]) ** 2 + (z - m[2]) ** 2) / 0.00012);
    }
    return d;
  };
  // Rubor en nudillos y yemas.
  const flush = (x, y, z) => {
    let r = 0;
    for (const f of [...fingers, thumb]) for (const i of [0, 1, 2, 3]) {
      const m = f[i];
      r = Math.max(r, Math.exp(-((x - m[0]) ** 2 + (y - m[1]) ** 2 + (z - m[2]) ** 2) / 0.00022) * (i === 3 ? 1 : 0.7));
    }
    return r;
  };
  // Hueco entre dedos: cuanto más metido respecto a la superficie inflada, más oscuro.
  const cavity = (x, y, z) => {
    let near = 0;
    for (const f of fingers) near += Math.max(0, 1 - chain(x, y, z, f, 0.006) / 0.006);
    return near > 1.15 ? Math.max(0.42, 1 - (near - 1.15) * 0.75) : 1;
  };
  add(meshField(field, min, max, 0.0026), { color: C.skin, ao: cavity, glow: 0.12, band: flush, kind: KIND.skin });

  for (const { at, tilt } of nails) {
    const nail = new THREE.SphereGeometry(1, 14, 10).scale(0.0060, 0.0078, 0.0016)
      .rotateX(tilt[0]).rotateY(tilt[1]).rotateZ(tilt[2]).translate(...at);
    add(nail, { color: C.nail, kind: KIND.skin, band: 0 });
  }

  // Manga con puño y pliegues irregulares.
  const [cuff] = sleeve;
  const cloth = (x, y, z) => {
    const along = Math.hypot(x - cuff[0], y - cuff[1], z - cuff[2]);
    const around = Math.atan2(z - cuff[2], x - cuff[0]);
    const row = Math.floor(along / 0.034);
    const folds = 0.0022 * Math.sin(along * 150 + 1.6 * Math.sin(around * 2 + hash(row) * 6)) * Math.min(1, along / 0.05);
    let d = chain(x, y, z, sleeve, 0.02) + folds;
    d = Math.max(d, y - cuff[1] - 0.004); // boca recta
    return Math.max(d, -(limb(x, y, z, wrist[1], [cuff[0], cuff[1] + 0.05, cuff[2], 0.0285]))); // hueca por dentro
  };
  const lo = [0, 1, 2].map((i) => Math.min(...sleeve.map((p) => p[i])) - 0.055);
  const hi = [0, 1, 2].map((i) => Math.max(...sleeve.map((p) => p[i])) + 0.055);
  hi[1] = cuff[1] + 0.02;
  add(meshField(cloth, lo, hi, 0.0065), { color: C.sleeve, glow: 0.15, kind: KIND.shirt });
  return build();
}

export const buildRightHand = () => buildHand(RIGHT);
export const buildLeftHand = () => buildHand(LEFT);
