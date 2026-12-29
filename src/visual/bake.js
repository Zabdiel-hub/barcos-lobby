// Oclusión ambiental calculada una vez, al construir la malla: cuánto cielo ve cada punto del cuerpo.
// Se mira la malla desde muchas direcciones y se anota qué queda tapado por otra parte de ella.
const GRID = 72;

/** Oscurece aSurface.x (la oclusión del material) en pliegues, axilas y uniones. */
export function bakeOcclusion(geometry, { views = 24, strength = 0.75 } = {}) {
  const p = geometry.attributes.position.array;
  const n = geometry.attributes.normal.array;
  const { array: surface } = geometry.attributes.aSurface;
  const faces = geometry.index.array;
  const count = p.length / 3;
  geometry.computeBoundingSphere();
  const { center, radius } = geometry.boundingSphere;
  const cell = (radius * 2) / GRID;
  const depth = new Float32Array(GRID * GRID);
  const open = new Float32Array(count);
  const total = new Float32Array(count).fill(1e-4);
  const [cx, cy, cz] = center.toArray();
  for (let k = 0; k < views; k++) {
    // Direcciones repartidas por la esfera y dos ejes perpendiculares.
    const y = 1 - (2 * k + 1) / views;
    const r = Math.sqrt(1 - y * y);
    const a = k * 2.39996;
    const d = [Math.cos(a) * r, y, Math.sin(a) * r];
    const m = Math.hypot(d[2], d[0]) || 1;
    const u = [d[2] / m, 0, -d[0] / m];
    const v = [d[1] * u[2], d[2] * u[0] - d[0] * u[2], -d[1] * u[0]];
    depth.fill(-1e9);
    const spot = (x, y0, z) => {
      const i = Math.min(GRID - 1, Math.max(0, ((x * u[0] + z * u[2] + radius) / cell) | 0));
      const j = Math.min(GRID - 1, Math.max(0, ((x * v[0] + y0 * v[1] + z * v[2] + radius) / cell) | 0));
      return j * GRID + i;
    };
    const mark = (x, y0, z) => {
      const o = spot(x, y0, z);
      const h = x * d[0] + y0 * d[1] + z * d[2];
      if (h > depth[o]) depth[o] = h;
    };
    for (let i = 0; i < count; i++) mark(p[i * 3] - cx, p[i * 3 + 1] - cy, p[i * 3 + 2] - cz);
    for (let i = 0; i < faces.length; i += 3) {
      const [A, B, C] = [faces[i] * 3, faces[i + 1] * 3, faces[i + 2] * 3];
      mark((p[A] + p[B] + p[C]) / 3 - cx, (p[A + 1] + p[B + 1] + p[C + 1]) / 3 - cy, (p[A + 2] + p[B + 2] + p[C + 2]) / 3 - cz);
    }
    for (let i = 0; i < count; i++) {
      const o = i * 3;
      const facing = n[o] * d[0] + n[o + 1] * d[1] + n[o + 2] * d[2];
      if (facing <= 0.05) continue;
      const [x, y0, z] = [p[o] - cx + n[o] * cell, p[o + 1] - cy + n[o + 1] * cell, p[o + 2] - cz + n[o + 2] * cell];
      const over = depth[spot(x, y0, z)] - (x * d[0] + y0 * d[1] + z * d[2]) - cell;
      total[i] += facing;
      open[i] += facing * (1 - Math.min(1, Math.max(0, over / (cell * 1.5))));
    }
  }
  // Media con los vecinos: sin manchas de la rejilla.
  for (let i = 0; i < count; i++) open[i] /= total[i];
  for (let pass = 0; pass < 2; pass++) {
    const sum = Float32Array.from(open);
    const near = new Float32Array(count).fill(1);
    for (let i = 0; i < faces.length; i += 3) for (let k = 0; k < 3; k++) {
      const a = faces[i + k];
      const b = faces[i + ((k + 1) % 3)];
      sum[a] += open[b];
      sum[b] += open[a];
      near[a]++;
      near[b]++;
    }
    for (let i = 0; i < count; i++) open[i] = sum[i] / near[i];
  }
  for (let i = 0; i < count; i++) surface[i * 4] *= 1 - strength + strength * Math.min(1, open[i] * 1.08);
  return geometry;
}
