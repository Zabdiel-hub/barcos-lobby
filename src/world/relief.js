// Forma de la bahía: costa y altura reales de Golfito (golfito.bin) en las unidades del juego.
// Sin render: la usan el dibujo, las colisiones, la pesca y los tests.
import { clamp, noise, smooth } from './noise.js';

export const SEA_FLOOR = 2.4; // profundidad máxima, en unidades del juego

/** Distancia con signo a un polígono en metros: + dentro. */
function insideBy(points, x, z) {
  let best = Infinity;
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, az] = points[j];
    const [bx, bz] = points[i];
    const dx = bx - ax;
    const dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, (ax + t * dx - x) ** 2 + (az + t * dz - z) ** 2);
    if ((az > z) !== (bz > z) && x < ax + ((z - az) / dz) * dx) inside = !inside;
  }
  return Math.sqrt(best) * (inside ? 1 : -1);
}

const REACH = 317; // m: hasta donde llega golfito.bin
/** Suma tierra que falta en los datos. Donde ya había costa sigue la playa; lo nuevo es manglar si lo dice. */
function addLand(grid, coast, swamp, { points, mangrove }) {
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[1]);
  const index = (v, o, max) => clamp(Math.round((v - o) / grid.cell), 0, max - 1);
  for (let j = index(Math.min(...zs) - REACH, grid.z, grid.height); j <= index(Math.max(...zs) + REACH, grid.z, grid.height); j++) {
    for (let i = index(Math.min(...xs) - REACH, grid.x, grid.width); i <= index(Math.max(...xs) + REACH, grid.x, grid.width); i++) {
      const o = j * grid.width + i;
      const d = insideBy(points, grid.x + i * grid.cell, grid.z + j * grid.cell);
      if (mangrove && d > -45) swamp[o] = Math.max(swamp[o], 255 * smooth(-22, -52, coast[o] * 2.5));
      coast[o] = Math.max(coast[o], clamp(Math.round(d / 2.5), -127, 127));
    }
  }
}

export function createRelief(map, buffer) {
  const { grid, scale: S, spawn } = map;
  const { width: W, height: H } = grid;
  const n = W * H;
  if (buffer.byteLength !== n * 3) throw new Error('golfito.bin no encaja con golfito_map.json');
  const coast = new Int8Array(buffer.slice(0, n)); // pasos de 2,5 m reales; + tierra
  const elevation = new Uint8Array(buffer, n, n); // metros = (v / 12)²
  const swamp = new Uint8Array(buffer.slice(n * 2, n * 3));
  for (const land of map.land_extra ?? []) addLand(grid, coast, swamp, land);
  const cell = grid.cell * S;
  const x0 = (grid.x - spawn[0]) * S;
  const z0 = (grid.z - spawn[1]) * S;
  const toWorld = ([x, z]) => [(x - spawn[0]) * S, (z - spawn[1]) * S];

  const toReal = (x, z) => [x / S + spawn[0], z / S + spawn[1]]; // metros reales: x al este, z al sur

  // Distancia a la carretera, para abrir claro en la selva.
  const road = map.road.map(toWorld);
  const roadGrid = new Float32Array(n).fill(12);
  for (let i = 1; i < road.length; i++) {
    const [ax, az] = road[i - 1];
    const [bx, bz] = road[i];
    const dx = bx - ax;
    const dz = bz - az;
    const lo = (a, b, o) => Math.floor((Math.min(a, b) - 12 - o) / cell);
    const hi = (a, b, o) => Math.ceil((Math.max(a, b) + 12 - o) / cell);
    for (let j = Math.max(0, lo(az, bz, z0)); j <= Math.min(H - 1, hi(az, bz, z0)); j++) {
      for (let k = Math.max(0, lo(ax, bx, x0)); k <= Math.min(W - 1, hi(ax, bx, x0)); k++) {
        const px = x0 + k * cell - ax;
        const pz = z0 + j * cell - az;
        const t = clamp((px * dx + pz * dz) / (dx * dx + dz * dz), 0, 1);
        roadGrid[j * W + k] = Math.min(roadGrid[j * W + k], Math.hypot(px - t * dx, pz - t * dz));
      }
    }
  }

  function sample(data, x, z) {
    const u = clamp((x - x0) / cell, 0, W - 1.001);
    const v = clamp((z - z0) / cell, 0, H - 1.001);
    const i = Math.floor(u);
    const j = Math.floor(v);
    const a = u - i;
    const o = j * W + i;
    return (data[o] * (1 - a) + data[o + 1] * a) * (1 - (v - j)) + (data[o + W] * (1 - a) + data[o + W + 1] * a) * (v - j);
  }

  /** Distancia a la orilla: + tierra adentro, - mar adentro (satura a unas 14 unidades). */
  const shore = (x, z) => sample(coast, x, z) * 2.5 * S + (noise(x * 0.8, z * 0.8) - 0.5) * 0.3;
  // Manglares que faltan en los datos de OpenStreetMap: delta del río y fondo de la bahía.
  const extra = map.mangrove_extra.map(([x, z, r]) => [...toWorld([x, z]), r * S]);
  const mud = (x, z) => extra.reduce((m, [ex, ez, r]) => Math.max(m, smooth(r, r * 0.6, Math.hypot(x - ex, z - ez))), sample(swamp, x, z) / 255);
  // Cuánto cerro cae sobre la orilla: ahí hay roca y selva hasta el agua, no playa.
  const crest = new Float32Array(n);
  const around = (from, to, step, size, along) => {
    for (let i = 0; i < n; i++) {
      const at = along(i);
      let top = 0;
      for (let k = Math.max(-3, -at); k <= Math.min(3, size - 1 - at); k++) top = Math.max(top, from[i + k * step]);
      to[i] = top;
    }
  };
  const rows = new Float32Array(n);
  around(elevation, rows, 1, W, (i) => i % W);
  around(rows, crest, W, H, (i) => Math.floor(i / W));
  const beaches = (map.beaches ?? []).map(([x, z, r]) => [...toWorld([x, z]), r * S]);
  /** Islotes cubiertos por una cúpula de árboles. */
  const groves = (map.groves ?? []).map((g) => ({ ...g, center: toWorld(g.pos), clearing: toWorld(g.clearing), r: g.radius * S }));
  const groveAt = (x, z) => groves.find((g) => Math.hypot(x - g.center[0], z - g.center[1]) < g.r);
  // 0..1 en los cerros; en los islotes 1,6: el terreno del shader los pinta de copas hasta el borde.
  const bluff = (x, z) => (groveAt(x, z) ? 1.6 : slopes(x, z));
  const slopes = (x, z) => beaches.reduce((b, [bx, bz, r]) => b * smooth(r * 0.7, r, Math.hypot(x - bx, z - bz)), smooth(10, 45, (sample(crest, x, z) / 12) ** 2));
  /** Altitud real del cerro, en metros. */
  const metres = (x, z) => (sample(elevation, x, z) / 12) ** 2;
  const roadDistance = (x, z) => sample(roadGrid, x, z);

  function natural(x, z) {
    const s = shore(x, z);
    const m = mud(x, z);
    if (s <= 0) return -SEA_FLOOR * (1 - Math.exp(s / 5)) * (1 - 0.6 * m);
    const wild = smooth(2.2, 5, s) * smooth(1.8, 5, roadDistance(x, z)) * (1 - m);
    const grove = groveAt(x, z);
    if (grove) {
      const u = 1 - clamp((s - 0.55) / 1.9, 0, 1);
      const open = smooth(0.45, 1.0, Math.hypot(x - grove.clearing[0], z - grove.clearing[1]));
      return 0.2 * (1 - Math.exp(-s * 2)) + grove.rise * (1 - u * u) * open * (0.8 + 0.4 * noise(x * 0.8, z * 0.8));
    }
    // Manglar tupido: tras las primeras filas de árboles, el terreno sube hasta las copas.
    const roof = smooth(0.35, 0.7, m) * smooth(2.3, 3.7, s) * smooth(1.8, 4, roadDistance(x, z));
    return 0.36 * (1 - Math.exp(-s * 0.6)) * (1 - 0.6 * m)
      + metres(x, z) * map.height_scale * smooth(0.4, 4, s) * (1 - 0.8 * m)
      + wild * (noise(x * 0.33, z * 0.33) * 1.1 + noise(x * 0.9, z * 0.9) * 0.35)
      + roof * (0.62 + noise(x * 0.5, z * 0.5) * 0.45 + noise(x * 1.3, z * 1.3) * 0.22);
  }

  // Trazado de la carretera cada unidad, con la rasante suavizada.
  const roadLine = [];
  for (let i = 1; i < road.length; i++) {
    const [ax, az] = road[i - 1];
    const [bx, bz] = road[i];
    const long = Math.hypot(bx - ax, bz - az);
    const count = Math.max(1, Math.round(long));
    for (let k = 0; k < count; k++) {
      const x = ax + ((bx - ax) * k) / count;
      const z = az + ((bz - az) * k) / count;
      roadLine.push({ x, z, dx: (bx - ax) / long, dz: (bz - az) / long, raw: Math.max(0.36, natural(x, z)), segment: i - 1 });
    }
  }
  roadLine.forEach((q, i) => {
    const near = roadLine.slice(Math.max(0, i - 6), i + 7);
    q.y = near.reduce((sum, r) => sum + r.raw, 0) / near.length;
    const before = roadLine[Math.max(0, i - 2)];
    const after = roadLine[Math.min(roadLine.length - 1, i + 2)];
    const l = Math.hypot(after.x - before.x, after.z - before.z);
    q.dx = (after.x - before.x) / l; // las curvas, sin esquinas
    q.dz = (after.z - before.z) / l;
  });
  const roadHeight = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (roadGrid[i] > 6) continue;
    const x = x0 + (i % W) * cell;
    const z = z0 + Math.floor(i / W) * cell;
    let best = Infinity;
    for (const q of roadLine) {
      const d = (q.x - x) ** 2 + (q.z - z) ** 2;
      if (d < best) {
        best = d;
        roadHeight[i] = q.y;
      }
    }
  }

  /** Altura del suelo o del fondo, con la explanada de la carretera. El agua está en 0. */
  function ground(x, z) {
    const h = natural(x, z);
    const d = roadDistance(x, z);
    if (d > 3.6) return h;
    return h + (sample(roadHeight, x, z) - 0.05 - h) * smooth(shore(x, z) > 0.8 ? 3.6 : 2.2, 1.5, d);
  }

  return {
    roadLine, toWorld, toReal, metres, shore, mud, bluff, groves, groveAt, ground, roadDistance, road, scale: S,
    bounds: { x: x0, z: z0, width: (W - 1) * cell, depth: (H - 1) * cell }, columns: W, rows: H, cell,
  };
}
