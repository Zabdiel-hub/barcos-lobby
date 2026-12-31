// Herramientas para esculpir a las personas como piezas continuas: campos de distancia hechos malla.
import { blend, meshField } from '../fishing/view/sdf.js';

/** Lo que tienen en común dos volúmenes, con el canto redondeado. */
export const cut = (a, b, k) => -blend(-a, -b, k);

const STEP = 4e-4;
/** Normales del propio campo: sin escalones aunque la malla sea gruesa. */
function polish(geometry, field) {
  const p = geometry.attributes.position.array;
  const n = geometry.attributes.normal.array;
  for (let i = 0; i < p.length; i += 3) {
    const [x, y, z] = [p[i], p[i + 1], p[i + 2]];
    const gx = field(x + STEP, y, z) - field(x - STEP, y, z);
    const gy = field(x, y + STEP, z) - field(x, y - STEP, z);
    const gz = field(x, y, z + STEP) - field(x, y, z - STEP);
    const m = Math.hypot(gx, gy, gz) || 1;
    n[i] = gx / m;
    n[i + 1] = gy / m;
    n[i + 2] = gz / m;
  }
  return geometry;
}
export const mold = (field, min, max, cell) => polish(meshField(field, min, max, cell), field);

/** Como mold, pero con la rejilla apretada en el centro de la cara: `tight` es cuánto, 0..1. */
export function moldFace(field, min, max, cell, center, tight) {
  const bend = (v, a) => {
    const half = v > center[a] ? max[a] - center[a] : center[a] - min[a];
    const q = (v - center[a]) / half;
    return center[a] + half * q * (tight + (1 - tight) * q * q);
  };
  const geometry = meshField((x, y, z) => field(bend(x, 0), bend(y, 1), z), min, max, cell);
  const p = geometry.attributes.position.array;
  for (let i = 0; i < p.length; i += 3) {
    p[i] = bend(p[i], 0);
    p[i + 1] = bend(p[i + 1], 1);
  }
  return polish(geometry, field);
}

/** Une la costura de una superficie que da la vuelta entera (u = 0 y u = 1 son el mismo sitio). */
export function seal(geometry, around) {
  const n = geometry.attributes.normal.array;
  const row = around + 1;
  for (let a = 0; a < n.length / 3; a += row) {
    const b = a + around;
    const sum = [0, 1, 2].map((k) => n[a * 3 + k] + n[b * 3 + k]);
    const m = Math.hypot(...sum) || 1;
    for (let k = 0; k < 3; k++) n[a * 3 + k] = n[b * 3 + k] = sum[k] / m;
  }
  return geometry;
}
