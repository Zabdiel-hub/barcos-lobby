// Forma de la bahía: costa y altura reales de Golfito (golfito.bin) en las unidades del juego.
// Sin render: la usan el dibujo, las colisiones, la pesca y los tests.
import { clamp, noise, smooth } from './noise.js';

export const SEA_FLOOR = 2.4; // profundidad máxima, en unidades del juego

export function createRelief(map, buffer) {
  const { grid, scale: S, spawn } = map;
  const { width: W, height: H } = grid;
  const n = W * H;
  if (buffer.byteLength !== n * 3) throw new Error('golfito.bin no encaja con golfito_map.json');
  const coast = new Int8Array(buffer, 0, n);     // pasos de 2,5 m reales; + tierra
  const elevation = new Uint8Array(buffer, n, n); // metros = (v / 12)²
  const swamp = new Uint8Array(buffer, n * 2, n);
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
  /** Altitud real del cerro, en metros. */
  const metres = (x, z) => (sample(elevation, x, z) / 12) ** 2;
  const roadDistance = (x, z) => sample(roadGrid, x, z);

  function natural(x, z) {
    const s = shore(x, z);
    const m = mud(x, z);
    if (s <= 0) return -SEA_FLOOR * (1 - Math.exp(s / 5)) * (1 - 0.6 * m);
    const wild = smooth(2.2, 5, s) * smooth(1.8, 5, roadDistance(x, z)) * (1 - m);
    return 0.36 * (1 - Math.exp(-s * 0.6)) * (1 - 0.6 * m)
      + metres(x, z) * map.height_scale * smooth(0.4, 4, s) * (1 - 0.8 * m)
      + wild * (noise(x * 0.33, z * 0.33) * 1.1 + noise(x * 0.9, z * 0.9) * 0.35);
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
    roadLine, toWorld, toReal, metres, shore, mud, ground, roadDistance, road, scale: S,
    bounds: { x: x0, z: z0, width: (W - 1) * cell, depth: (H - 1) * cell }, columns: W, rows: H, cell,
  };
}
