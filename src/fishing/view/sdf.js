// Modelado por campos de distancia: piezas redondeadas que se funden entre sí y se
// convierten en malla una sola vez, al arrancar (surface nets).
import * as THREE from '../../three.js';

/** Unión suave: k = radio de la fusión en metros. */
export function blend(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Distancia a una cápsula de radio variable. a y b: [x, y, z, radio]. */
export function limb(x, y, z, a, b) {
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const px = x - a[0];
  const py = y - a[1];
  const pz = z - a[2];
  const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (a[3] + (b[3] - a[3]) * t);
}

/** Falange: como limb, pero más fina a media altura que en las articulaciones. */
export function phalanx(x, y, z, a, b, pinch) {
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const px = x - a[0];
  const py = y - a[1];
  const pz = z - a[2];
  const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (a[3] + (b[3] - a[3]) * t - pinch * 4 * t * (1 - t));
}

/** Cadena de cápsulas fundidas. */
export function chain(x, y, z, joints, k = 0.004) {
  let d = limb(x, y, z, joints[0], joints[1]);
  for (let i = 1; i < joints.length - 1; i++) d = blend(d, limb(x, y, z, joints[i], joints[i + 1]), k);
  return d;
}

export function meshField(field, min, max, cell) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1);
  const at = (i, j, k) => i + n[0] * (j + n[1] * k);
  // Primero a saltos de 4: lejos de la superficie no hace falta mirar punto por punto.
  const values = new Float32Array(n[0] * n[1] * n[2]);
  const B = 4;
  const far = cell * B * 1.5;
  for (let k = 0; k < n[2]; k += B) for (let j = 0; j < n[1]; j += B) for (let i = 0; i < n[0]; i += B) {
    const c = (B - 1) / 2;
    const d = field(min[0] + (i + c) * cell, min[1] + (j + c) * cell, min[2] + (k + c) * cell);
    for (let kk = k; kk < Math.min(k + B, n[2]); kk++) for (let jj = j; jj < Math.min(j + B, n[1]); jj++) for (let ii = i; ii < Math.min(i + B, n[0]); ii++) {
      values[at(ii, jj, kk)] = Math.abs(d) > far ? d : field(min[0] + ii * cell, min[1] + jj * cell, min[2] + kk * cell);
    }
  }

  const positions = [];
  const normals = [];
  const index = [];
  const ids = new Int32Array(values.length).fill(-1);
  // Normal: gradiente de la rejilla, interpolado. Mucho más barato que volver a evaluar el campo.
  const slope = (i, j, k, a) => {
    const o = at(i, j, k);
    const s = a === 0 ? 1 : a === 1 ? n[0] : n[0] * n[1];
    const c = [i, j, k][a];
    return values[o + (c < n[a] - 1 ? s : 0)] - values[o - (c > 0 ? s : 0)];
  };
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) if (values[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let x = 0;
    let y = 0;
    let z = 0;
    let count = 0;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      const b = a | bit;
      if (a === b || ((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const va = values[at(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))];
      const vb = values[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))];
      const t = va / (va - vb);
      x += (a & 1) + (bit === 1 ? t : 0);
      y += ((a >> 1) & 1) + (bit === 2 ? t : 0);
      z += (a >> 2) + (bit === 4 ? t : 0);
      count++;
    }
    const p = [min[0] + (i + x / count) * cell, min[1] + (j + y / count) * cell, min[2] + (k + z / count) * cell];
    ids[at(i, j, k)] = positions.length / 3;
    positions.push(...p);
    const g = [0, 0, 0];
    for (let c = 0; c < 8; c++) {
      const w = (c & 1 ? x / count : 1 - x / count) * ((c >> 1) & 1 ? y / count : 1 - y / count) * (c >> 2 ? z / count : 1 - z / count);
      for (let a = 0; a < 3; a++) g[a] += w * slope(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2), a);
    }
    const m = Math.hypot(g[0], g[1], g[2]) || 1;
    normals.push(g[0] / m, g[1] / m, g[2] / m);
  }

  // Un cuadrado por cada arista de la rejilla que cruza la superficie.
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) index.push(a, c, b, b, c, d);
    else index.push(a, b, c, b, d, c);
  };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const inside = values[at(i, j, k)] < 0;
    if (inside !== values[at(i + 1, j, k)] < 0) quad(ids[at(i, j - 1, k - 1)], ids[at(i, j, k - 1)], ids[at(i, j - 1, k)], ids[at(i, j, k)], !inside);
    if (inside !== values[at(i, j + 1, k)] < 0) quad(ids[at(i - 1, j, k - 1)], ids[at(i, j, k - 1)], ids[at(i - 1, j, k)], ids[at(i, j, k)], inside);
    if (inside !== values[at(i, j, k + 1)] < 0) quad(ids[at(i - 1, j - 1, k)], ids[at(i, j - 1, k)], ids[at(i - 1, j, k)], ids[at(i, j, k)], !inside);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2));
  geometry.setIndex(index);
  return geometry;
}
