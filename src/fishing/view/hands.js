// Manos y antebrazos. Ejes de la caña: +Y hacia la punta, +Z arriba, +X derecha.
// Medidas reales en metros; el grupo que las contiene las escala a la panga.
import * as THREE from '../../three.js';
import { createBuilder } from '../../visual/geometry.js';
import { PALETTE as C } from '../../visual/settings.js';
import { KIND } from '../../visual/solidMaterial.js';
import { blend, chain, limb, meshField, phalanx } from './sdf.js';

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
  min: [-0.125, -0.210, -0.060], max: [0.020, 0.052, 0.055],
};

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => {
  const m = Math.hypot(...a) || 1;
  return a.map((v) => v / m);
};
const near = (x, y, z, p, size) => Math.exp(-((x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2) / size);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Hacia dónde mira el dorso en la articulación i: por fuera de la curva del dedo. */
function dorsal(f, i) {
  const a = f[Math.max(0, i - 1)];
  const b = f[Math.min(3, i + 1)];
  const p = i === 3 ? f[2] : f[i];
  const q = i === 3 ? f[1] : a;
  const r = i === 3 ? f[3] : b;
  const axis = unit(sub(r, q));
  const out = sub(p, q);
  const along = dot(out, axis);
  const raw = unit(out.map((v, k) => v - axis[k] * along));
  // En la yema se endereza para quedar perpendicular a la última falange.
  const tip = unit(sub(f[i === 0 ? 1 : i], f[i === 0 ? 0 : i - 1]));
  const t = i === 3 ? dot(raw, tip) : 0;
  return unit(raw.map((v, k) => v - tip[k] * t));
}

function buildHand({ fingers, thumb, palm, wrist, sleeve, min, max }) {
  const { add, build } = createBuilder();
  const digits = [...fingers, thumb];
  const backs = digits.map((f) => [0, 1, 2, 3].map((i) => dorsal(f, i)));
  const digit = (x, y, z, f, k) => blend(
    blend(phalanx(x, y, z, f[0], f[1], 0.0011), phalanx(x, y, z, f[1], f[2], 0.0009), k),
    phalanx(x, y, z, f[2], f[3], 0.0003), k * 0.7,
  );
  const [elbowward, forearm] = wrist;
  const armAxis = unit(sub(forearm, elbowward));

  const field = (x, y, z) => {
    let palmD = chain(x, y, z, wrist);
    for (const [a, b] of palm) palmD = blend(palmD, limb(x, y, z, a, b), 0.014);
    // Eminencia tenar y pliegue entre pulgar e índice.
    palmD = blend(palmD, limb(x, y, z, thumb[0], [...palm[0][0].slice(0, 3).map((v, i) => (v + thumb[1][i] * 0.6 + thumb[0][i] * 0.4) / 2), 0.0085]), 0.016);
    let d = 1;
    for (const f of fingers) d = blend(d, digit(x, y, z, f, 0.005), 0.0022); // los dedos se tocan sin fundirse
    d = blend(d, palmD, 0.010);
    d = blend(d, digit(x, y, z, thumb, 0.006), 0.007);
    if (d > 0.008 || d < -0.008) return d;
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i];
      const back = backs[i];
      // Nudillos marcados, con la cabeza del hueso hacia el dorso.
      for (const [j, lift, size] of [[0, 0.0022, 0.00009], [1, 0.0011, 0.00005], [2, 0.0006, 0.00003]]) {
        const r = f[j][3] * 0.7;
        d -= lift * near(x, y, z, [f[j][0] + back[j][0] * r, f[j][1] + back[j][1] * r, f[j][2] + back[j][2] * r], size);
      }
      // Tendón: cordón suave del nudillo a la muñeca, con valles a los lados.
      const w = palm[Math.min(palm.length - 1, i)][1];
      const cord = limb(x, y, z, [f[0][0] + back[0][0] * 0.007, f[0][1] + back[0][1] * 0.007, f[0][2] + back[0][2] * 0.007, 0], [w[0] + back[0][0] * 0.012, w[1], w[2] + back[0][2] * 0.012, 0]);
      d -= 0.0012 * Math.exp(-(cord ** 2) / 0.000018);
    }
    return d;
  };

  const tone = (x, y, z) => { // rubor en nudillos y yemas
    let r = 0;
    for (const f of digits) for (const i of [0, 1, 2, 3]) r = Math.max(r, near(x, y, z, f[i], 0.0002) * (i === 3 ? 1 : 0.75));
    return r;
  };
  // Hueco entre dedos: cuanto más metido respecto a la superficie inflada, más oscuro.
  const cavity = (x, y, z) => {
    let close = 0;
    for (const f of digits) close += Math.max(0, 1 - digit(x, y, z, f, 0.006) / 0.007);
    return close > 1.1 ? Math.max(0.3, 1 - (close - 1.1) * 0.95) : 1;
  };
  // Pliegues de las articulaciones: distancia al pliegue a lo largo del dedo y cuánto se marca.
  const creases = (u, v, x, y, z) => {
    let best = [0, 0];
    digits.forEach((f, i) => {
      for (const j of [1, 2]) {
        const p = f[j];
        const strength = near(x, y, z, p.slice(0, 3).map((c, a) => c + backs[i][j][a] * p[3]), j === 1 ? 0.000045 : 0.000022);
        const mild = i === digits.length - 1 && j === 1 ? 0.55 : 1; // la base del pulgar casi no se arruga
        if (strength * mild > best[1]) best = [dot(sub([x, y, z], p), unit(sub(f[j + 1], f[j - 1]))), strength * mild];
      }
    });
    return best;
  };
  // Peso del antebrazo: la muñeca se dobla en el shader sin que se mueva la mano.
  const arm = (x, y, z) => {
    const t = clamp01((dot(sub([x, y, z], elbowward), armAxis) + 0.012) / 0.05);
    return t * t * (3 - 2 * t);
  };
  add(meshField(field, min, max, 0.002), { color: C.skin, ao: cavity, glow: 0.12, band: tone, wave: arm, decal: creases, kind: KIND.skin });

  // Uñas: placa curva encajada en el dorso de cada yema.
  digits.forEach((f, i) => {
    const r = f[3][3];
    const forward = new THREE.Vector3(...unit(sub(f[3], f[2])));
    const out = new THREE.Vector3(...backs[i][3]);
    const side = new THREE.Vector3().crossVectors(forward, out).normalize();
    out.crossVectors(side, forward).normalize();
    const plate = new THREE.SphereGeometry(1, 18, 12).scale(r * 0.66, r * 0.74, r * 0.2);
    const p = plate.attributes.position;
    for (let k = 0; k < p.count; k++) p.setZ(k, p.getZ(k) - ((p.getX(k) / r) ** 2) * r * 0.5 - ((p.getY(k) / r) ** 2) * r * 0.3);
    plate.computeVertexNormals();
    plate.applyMatrix4(new THREE.Matrix4().makeBasis(side, forward, out).setPosition(
      f[3][0] + forward.x * r * 0.14 + out.x * r * 0.86, f[3][1] + forward.y * r * 0.14 + out.y * r * 0.86, f[3][2] + forward.z * r * 0.14 + out.z * r * 0.86,
    ));
    add(plate, { color: C.nail, kind: KIND.skin, band: -1, decal: () => [0, -2] });
  });

  // Manga con puño, costura y pliegues que se agolpan hacia el codo.
  const [cuff, , end] = sleeve;
  const cloth = (x, y, z) => {
    const from = sub([x, y, z], cuff);
    const along = dot(from, unit(sub(end, cuff)));
    const around = Math.atan2(from[2], from[0]);
    const loose = clamp01(along / 0.05);
    const folds = 0.0030 * loose * Math.sin(along * 95 + 1.9 * Math.sin(around + along * 9) + 0.8 * Math.sin(around * 3))
      + 0.0016 * loose * Math.sin(along * 210 - around * 2);
    const hem = 0.0016 * Math.exp(-(((along - 0.004) / 0.004) ** 2)) - 0.0012 * Math.exp(-(((along - 0.016) / 0.003) ** 2));
    let d = chain(x, y, z, sleeve, 0.02) - folds - hem;
    d = Math.max(d, -along - 0.001); // boca recta
    return Math.max(d, -(limb(x, y, z, forearm, [...cuff.slice(0, 3).map((v, i) => v - armAxis[i] * 0.05), 0.0290]))); // hueca por dentro
  };
  const lo = [0, 1, 2].map((i) => Math.min(...sleeve.map((p) => p[i])) - 0.055);
  const hi = [0, 1, 2].map((i) => Math.max(...sleeve.map((p) => p[i])) + 0.055);
  hi[1] = cuff[1] + 0.02;
  add(meshField(cloth, lo, hi, 0.006), { color: C.sleeve, glow: 0.15, kind: KIND.shirt, wave: arm });
  return { geometry: build(), wrist: new THREE.Vector3(...elbowward), arm: new THREE.Vector3(...sub(end, elbowward)) };
}

export const buildRightHand = () => buildHand(RIGHT);
export const buildLeftHand = () => buildHand(LEFT);
