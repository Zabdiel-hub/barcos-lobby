// Catálogo de objetos de la bahía. Cada constructor recibe su entrada de golfito_map.json y devuelve
//   { pieces: [{ x, z, build(near) }], obstacles: [...], floating }
// build(true) da la malla de cerca y build(false) la de lejos; solo se llaman al acercarse.
// Las medidas de dentro van en metros reales y se reducen con ctx.M (prop_scale del mapa).
import * as THREE from '../three.js';
import { box, createBuilder, rod, rope, surface } from '../visual/geometry.js';
import { KIND } from '../visual/solidMaterial.js';
import { hash, noise } from './noise.js';

const WALLS = [0x7f9a94, 0xb5a988, 0x9c6a52, 0x8a9b72, 0xb39a5e, 0x7d8fa0, 0xa8a69a, 0xa07a6c];
const ROOFS = [0x8c8f8e, 0x7a4a3a, 0x8c8f8e, 0x4f6a5c, 0x99948a];
const WOOD = 0x5f5040;
const CONCRETE = 0x8d8a80;

/** Piezas en metros colocadas con una matriz. */
function kit(builder, matrix) {
  return (geometry, options) => builder.add(geometry.applyMatrix4(matrix), options);
}
const place = (x, y, z, turn, s) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn),
  new THREE.Vector3(s, s, s),
);
const capsule = (ax, az, bx, bz, r) => ({ ax, az, bx, bz, r });

/** Casco abierto o cerrado. A lo largo de z, con la proa en +z. */
function hull(long, beam, deck, draft, { bow = 0.55, sheer = 0.35, transom = 0.82, near = true } = {}) {
  return surface(near ? 18 : 8, near ? 10 : 6, (u, v) => {
    const s = Math.max(0, (u - bow) / (1 - bow));
    const half = (beam / 2) * (transom + (1 - transom) * Math.min(1, u / 0.35)) * Math.max(0.015, 1 - s ** 2.1);
    const a = (v - 0.5) * Math.PI;
    const top = deck + sheer * deck * Math.max(0, u - 0.4) ** 2 * 2.6;
    const side = Math.sin(a);
    const depth = Math.cos(a) ** 0.7;
    return [side * half * (1 - 0.18 * depth), top - (top + draft) * depth, (u - 0.5) * long + s * s * 0.05 * long * (1 - depth)];
  });
}
/** Cubierta que cierra el casco. */
function decking(long, beam, y, { bow = 0.55, transom = 0.82 } = {}) {
  return surface(12, 1, (u, v) => {
    const s = Math.max(0, (u - bow) / (1 - bow));
    const half = (beam / 2) * (transom + (1 - transom) * Math.min(1, u / 0.35)) * Math.max(0.015, 1 - s ** 2.1) * 0.98;
    return [(v - 0.5) * 2 * half, y, (u - 0.5) * long];
  });
}

function skiff(add, color, near, seed) {
  add(hull(6.6, 1.9, 0.62, 0.3, { near, sheer: 0.6 }), { color, band: (x, y) => y - 0.42 });
  add(hull(6.4, 1.76, 0.58, 0.16, { near, sheer: 0.6 }), { color: 0x8f8a78, ao: 0.55, band: -1 });
  for (const z of [-2.2, -0.6, 1.1]) add(box(1.6, 0.07, 0.34, 0, 0.4, z), { color: WOOD, kind: KIND.wood, grain: 0 });
  add(box(1.52, 0.72, 0.09, 0, 0.3, -3.27), { color, band: (x, y) => y - 0.42 }); // espejo de popa
  // Motor fueraborda
  add(box(0.34, 0.5, 0.42, 0, 0.98, -3.42), { color: 0x2b2f33, kind: KIND.gloss });
  add(box(0.14, 1.0, 0.18, 0, 0.35, -3.44), { color: 0x33383b, kind: KIND.plastic });
  if (!near) return;
  add(rope([[0, 0.95, 3.1], [0.2, 0.5, 3.6], [0.3, -0.1, 4.4]], 0.025, 8, 5), { color: 0x7f8a55, kind: KIND.rope });
  add(box(0.55, 0.36, 0.4, 0.3, 0.52, 0.3), { color: seed % 2 ? 0x9a4a35 : 0xb0ab9a, kind: KIND.plastic });
  add(new THREE.CylinderGeometry(0.16, 0.18, 0.4, 12).translate(-0.4, 0.42, -1.4), { color: 0xa8542c, kind: KIND.plastic });
  for (const s of [-1, 1]) add(rope([[s * 0.8, 0.66, -3.2], [s * 0.95, 0.68, -0.6], [s * 0.74, 0.8, 1.7], [0.03 * s, 1.02, 3.3]], 0.045, 14, 6), { color: 0x4a5a5e, kind: KIND.wood });
}
function yacht(add, near, seed) {
  const sail = seed % 3 !== 0;
  const long = sail ? 10 : 9;
  add(hull(long, 3, 1.05, 0.5, { near, sheer: 0.25 }), { color: sail ? 0xb9b7ad : 0x3a5064, band: (x, y) => y - 0.22 });
  add(box(2.42, 1.3, 0.08, 0, 0.42, -long / 2 + 0.03), { color: sail ? 0xb9b7ad : 0x3a5064, band: (x, y) => y - 0.22 });
  add(decking(long, 3, 1.02), { color: 0xa39f92, kind: KIND.wood });
  add(box(1.7, 0.6, 3.4, 0, 1.3, sail ? 0.3 : 0.8), { color: 0xbcb9ae });
  add(box(1.74, 0.24, 2.7, 0, 1.36, sail ? 0.3 : 0.8), { color: 0x10181c, kind: KIND.window, decal: () => [0.93, 0] });
  if (sail) {
    add(rod([0, 1, 1.2], [0, 13, 1.2], 0.07, near ? 8 : 4), { color: 0xb5b7b6, kind: KIND.metal });
    add(rod([0, 2.2, 1.1], [0, 2.3, -3.6], 0.13, 6), { color: 0x35506a, kind: KIND.cloth });
    if (near) for (const [x, z] of [[0, 4.8], [0, -4.8], [1.4, 1], [-1.4, 1]]) add(rod([x, 1.05, z], [0, 12.7, 1.2], 0.012, 3), { color: 0x777a7a, kind: KIND.metal });
  } else {
    add(box(2.1, 0.09, 3.2, 0, 3.1, 0.2), { color: 0xb8b5aa });
    for (const x of [-0.9, 0.9]) for (const z of [-1.2, 1.6]) add(rod([x, 1.5, z], [x, 3.1, z], 0.035, 5), { color: 0xb5b7b6, kind: KIND.metal });
    for (const s of [-1, 1]) add(rod([s * 1.1, 1.6, 0], [s * 3.4, 6.6, -2.4], 0.03, 4), { color: 0xb5b7b6, kind: KIND.metal });
  }
}

/** Muelle siguiendo un trazado real. style: madera o 'concrete'. berths: pantalanes con barcos amarrados. */
function pier(p, { toWorld, M }) {
  const path = p.path.map(toWorld);
  const concrete = p.style === 'concrete';
  const wide = p.width * M;
  const y = (concrete ? 1.9 : 1.35) * M;
  const obstacles = [];
  const fingers = [];
  const boats = [];
  for (let i = 1; i < path.length; i++) obstacles.push(capsule(...path[i - 1], ...path[i], wide / 2));
  if (p.berths) {
    const [a, b] = path;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const first = long * 0.4;
    for (let i = 0; i < p.berths; i++) for (const side of [-1, 1]) {
      const along = first + ((long - first - 0.3) * (i + 0.5)) / p.berths;
      const n = [-t[1] * side, t[0] * side];
      const from = [a[0] + t[0] * along, a[1] + t[1] * along];
      const reach = wide / 2 + 2.5;
      fingers.push([from, [from[0] + n[0] * reach, from[1] + n[1] * reach]]);
      obstacles.push(capsule(...from, from[0] + n[0] * reach, from[1] + n[1] * reach, 0.16));
      const seed = i * 2 + (side > 0 ? 1 : 0) + Math.floor(a[0] * 3);
      if (hash(seed) > 0.72) continue;
      const c = [from[0] + n[0] * (wide / 2 + 1.75) + t[0] * 0.68, from[1] + n[1] * (wide / 2 + 1.75) + t[1] * 0.68];
      boats.push({ c, turn: Math.atan2(n[0], n[1]), seed: Math.abs(seed) });
      obstacles.push(capsule(c[0] - n[0] * 1.1, c[1] - n[1] * 1.1, c[0] + n[0] * 1.1, c[1] + n[1] * 1.1, 0.45));
    }
  }

  function deck(add, from, to, width, near, index) {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]) / M;
    const w = width / M;
    const m = place(from[0], 0, from[1], Math.atan2(to[0] - from[0], to[1] - from[1]), M);
    const put = kit(add, m);
    const top = y / M;
    if (concrete) {
      put(box(w, 0.55, long + 0.6, 0, top - 0.28, long / 2), { color: CONCRETE, kind: KIND.concrete });
      put(box(w * 0.98, 0.12, long + 0.5, 0, top + 0.04, long / 2), { color: 0x7d7a72, kind: KIND.concrete });
    } else if (near) {
      const step = 0.32;
      for (let i = 0; i * step < long; i++) {
        put(box(w * (0.98 + 0.05 * hash(i + index)), 0.07, step * 0.9, (hash(i * 3 + index) - 0.5) * 0.06, top + (hash(i * 7) - 0.5) * 0.02, (i + 0.5) * step), { color: WOOD, kind: KIND.wood, grain: 0, ao: 0.92 });
      }
    } else put(box(w, 0.09, long, 0, top, long / 2), { color: WOOD, kind: KIND.wood, grain: 0 });
    for (const x of [-w * 0.36, w * 0.36]) put(box(0.18, 0.26, long, x, top - (concrete ? 0.6 : 0.17), long / 2), { color: concrete ? 0x6f6c65 : 0x4b3f33, kind: concrete ? KIND.concrete : KIND.wood, ao: 0.6 });
    const gap = concrete ? 5 : 3;
    const count = Math.max(1, Math.round(long / gap));
    for (let i = 0; i <= count; i++) for (const s of [-1, 1]) {
      const z = (long * i) / count;
      const r = concrete ? 0.32 : 0.13;
      const up = concrete ? top - 0.4 : top + 0.35 + 0.35 * hash(i * 5 + s + index);
      put(new THREE.CylinderGeometry(r, r * 1.08, up + 3.4, near ? 9 : 5).translate(s * w * (concrete ? 0.4 : 0.47), (up - 3.4) / 2, z), {
        color: concrete ? 0x7b786e : 0x54483a, kind: concrete ? KIND.concrete : KIND.wood, grain: 1, ao: (px, py) => (py > y ? 1 : 0.6),
      });
      if (!near) continue;
      if (concrete && i < count) { // defensas de neumático y norays
        put(new THREE.TorusGeometry(0.42, 0.16, 7, 14).rotateY(Math.PI / 2).translate(s * (w / 2 + 0.15), top - 0.45, z + gap / 2), { color: 0x1c1d1e, kind: KIND.plastic });
        put(new THREE.CylinderGeometry(0.2, 0.15, 0.45, 9).translate(s * (w / 2 - 0.4), top + 0.32, z + gap / 2), { color: 0x4d4a3a, kind: KIND.metal });
      } else if (!concrete && i % 3 === 1) put(rope([[s * w * 0.47, top + 0.2, z], [s * w * 0.56, top - 0.5, z + 0.5], [s * w * 0.47, top + 0.15, z + 3]], 0.03, 8, 5), { color: 0x8f7c58, kind: KIND.rope });
    }
    // Farolas
    const lamps = Math.floor(long / 16);
    for (let i = 0; i < lamps; i++) {
      const z = ((i + 0.6) * long) / lamps;
      put(rod([w * 0.42, top, z], [w * 0.42, top + 4, z], 0.06, 6), { color: 0x5c6163, kind: KIND.metal });
      put(rod([w * 0.42, top + 4, z], [w * 0.1, top + 4.2, z], 0.045, 5), { color: 0x5c6163, kind: KIND.metal });
      put(box(0.5, 0.1, 0.25, w * 0.08, top + 4.15, z), { color: 0xd8c9a0, kind: KIND.lamp, decal: () => [1, 0] });
    }
  }
  const mid = path[Math.floor(path.length / 2)];
  return {
    obstacles,
    pieces: [{
      x: (path[0][0] + mid[0]) / 2, z: (path[0][1] + mid[1]) / 2,
      build(near) {
        const b = createBuilder();
        for (let i = 1; i < path.length; i++) deck(b, path[i - 1], path[i], wide, near, i * 40);
        fingers.forEach(([from, to], i) => deck(b, from, to, 1 * M, near, i * 17));
        for (const { c, turn, seed } of boats) {
          const put = kit(b, place(c[0], 0, c[1], turn, M * 0.72));
          if (seed % 4 === 3) skiff(put, [0x2f5272, 0x8a4a34, 0x46614c][seed % 3], near, seed);
          else yacht(put, near, seed);
        }
        return b.build();
      },
    }],
  };
}

/** Ferri a Puerto Jiménez: casco bajo, cubierta de coches, rampa y puente. */
function cargo_ferry(p, { toWorld, M }) {
  const [x, z] = toWorld(p.pos);
  const turn = p.rot_y ?? 0;
  const long = 25;
  const beam = 7.4;
  const dx = Math.sin(turn) * long * 0.4 * M;
  const dz = Math.cos(turn) * long * 0.4 * M;
  return {
    obstacles: [{ ...capsule(x - dx, z - dz, x + dx, z + dz, (beam / 2) * M), tall: 9 * M }], // tall: tapa la cámara
    pieces: [{
      x, z,
      build(near) {
        const b = createBuilder();
        const add = kit(b, place(x, 0, z, turn, M));
        const paint = 0x2f4d63;
        add(hull(long, beam, 1.7, 0.9, { near, bow: 0.82, sheer: 0.1, transom: 0.96 }), { color: paint, band: (px, py) => 0.04 * M - Math.abs(py - 1.35 * M) });
        add(box(7.05, 2.3, 0.12, 0, 0.55, -long / 2 + 0.05), { color: paint });
        add(decking(long, beam, 1.35, { bow: 0.82, transom: 0.96 }), { color: 0x59625f, kind: KIND.concrete, ao: 0.8 });
        for (const s of [-1, 1]) add(box(0.16, 0.95, long * 0.76, s * (beam / 2 - 0.12), 1.85, -1.6), { color: 0xb3ae9d });
        // Rampa de proa con sus cadenas
        add(box(4.6, 0.14, 3.4, 0, 0, 0).rotateX(-0.75).translate(0, 2.5, long / 2 + 0.2), { color: 0x6a6f6c, kind: KIND.concrete });
        for (const s of [-1, 1]) add(rod([s * 2.2, 3.6, long / 2 + 1.2], [s * 2.6, 5, long / 2 - 4], 0.05, 4), { color: 0x3a3d3e, kind: KIND.metal });
        for (const s of [-1, 1]) add(box(0.4, 3.8, 0.4, s * 2.9, 3.3, long / 2 - 4), { color: 0xb3ae9d });
        // Salón y puente a popa
        add(box(6.6, 2.5, 7.4, 0, 2.6, -7.6), { color: 0xb9b5a6 });
        add(box(7.1, 0.14, 8.4, 0, 3.92, -7.5), { color: 0x8a8d88, kind: KIND.concrete });
        add(box(4.2, 2.1, 3.4, 0, 5, -5.6), { color: 0xb9b5a6 });
        add(box(4.8, 0.14, 4.1, 0, 6.1, -5.5), { color: 0x2f4d63 });
        add(box(4.26, 0.8, 3.46, 0, 5.35, -5.6), { color: 0x10181c, kind: KIND.window, decal: () => [0.2, 0] });
        for (let i = 0; i < 5; i++) add(box(6.66, 0.75, 0.9, 0, 2.9, -10.4 + i * 1.4), { color: 0x10181c, kind: KIND.window, decal: () => [hash(i) * 0.6, 0] });
        add(new THREE.CylinderGeometry(0.45, 0.5, 2.6, 12).translate(1.8, 5.2, -9.6), { color: 0x9a4a30, band: (px, py) => 0.09 * M - Math.abs(py - 6 * M) });
        add(rod([0, 6.1, -6], [0, 9.6, -6], 0.06, 5), { color: 0xb5b7b6, kind: KIND.metal });
        add(box(1.4, 0.12, 0.2, 0, 8, -6), { color: 0xb5b7b6, kind: KIND.metal });
        if (!near) return b.build();
        // Barandas, aros salvavidas, defensas y dos coches
        for (const s of [-1, 1]) for (const h of [4.45, 4.95]) add(rod([s * 3.45, h, -11.6], [s * 3.45, h, -3.6], 0.03, 4), { color: 0xaaa899, kind: KIND.metal });
        for (const s of [-1, 1]) for (let i = 0; i < 8; i++) add(rod([s * 3.45, 3.95, -11.6 + i * 1.14], [s * 3.45, 4.95, -11.6 + i * 1.14], 0.03, 4), { color: 0xaaa899, kind: KIND.metal });
        for (const s of [-1, 1]) for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.4, 0.15, 7, 14).rotateY(Math.PI / 2).translate(s * (beam / 2 + 0.05), 0.95, -9 + i * 4), { color: 0x1c1d1e, kind: KIND.plastic });
        for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.34, 0.09, 8, 18).rotateY(Math.PI / 2).translate(s * 3.36, 2.6, -4.6), { color: 0xa8482a, kind: KIND.plastic });
        [[-1.5, 3, 0x8a3b32], [1.4, 1.2, 0x9b9f9f]].forEach(([cx, cz, c]) => car(add, cx, 1.35, cz, 0, c));
        return b.build();
      },
    }],
  };
}
function car(add, x, y, z, turn, color) {
  const m = new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z);
  const put = (g, o) => add(g.applyMatrix4(m), o);
  put(box(1.7, 0.62, 4.1, 0, 0.62, 0), { color, kind: KIND.gloss });
  put(new THREE.CylinderGeometry(0.98, 1.2, 0.62, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 1.35).translate(0, 1.22, -0.2), { color: 0x10181c, kind: KIND.window, decal: () => [0.95, 0] });
  put(box(1.35, 0.06, 1.75, 0, 1.55, -0.2), { color, kind: KIND.gloss });
  for (const s of [-1, 1]) for (const w of [-1.3, 1.3]) put(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 12).rotateZ(Math.PI / 2).translate(s * 0.8, 0.32, w), { color: 0x191a1b, kind: KIND.plastic });
}

/** Lancha de pesca fondeada. */
function fishing_skiff(p, { toWorld, M }) {
  const [x, z] = toWorld(p.pos);
  const turn = p.rot_y ?? 0;
  const dx = Math.sin(turn) * 2.4 * M;
  const dz = Math.cos(turn) * 2.4 * M;
  const seed = Math.floor(Math.abs(x * 7 + z));
  return {
    floating: { x, z, turn },
    obstacles: [capsule(x - dx, z - dz, x + dx, z + dz, 0.95 * M)],
    pieces: [{
      x, z,
      build(near) {
        const b = createBuilder();
        skiff(kit(b, place(0, 0, 0, 0, M)), [0x2f5d7c, 0x8a4a34, 0x3f6a55][seed % 3], near, seed);
        return b.build();
      },
    }],
  };
}

/** Boya de canal: flotador, castillete, placa y luz intermitente. */
function nav_buoy(p, { toWorld, M }) {
  const [x, z] = toWorld(p.pos);
  const color = p.color === 'green' ? 0x3c6b4a : 0x99382a;
  return {
    floating: { x, z, turn: hash(x) * 6 },
    obstacles: [capsule(x, z, x, z, 1.2 * M)],
    pieces: [{
      x, z,
      build(near) {
        const b = createBuilder();
        const add = kit(b, place(0, 0, 0, 0, M));
        const sides = near ? 20 : 8;
        add(new THREE.CylinderGeometry(1.15, 1.2, 0.7, sides).translate(0, 0.25, 0), { color, kind: KIND.concrete });
        add(new THREE.CylinderGeometry(0.75, 1.15, 0.22, sides).translate(0, 0.7, 0), { color, kind: KIND.concrete });
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          add(rod([Math.cos(a) * 0.7, 0.7, Math.sin(a) * 0.7], [Math.cos(a) * 0.26, 3.2, Math.sin(a) * 0.26], 0.055, 5), { color, kind: KIND.concrete });
          const c = a + Math.PI / 2;
          for (const [h, r] of [[1.5, 0.56], [2.4, 0.4]]) add(rod([Math.cos(a) * r, h, Math.sin(a) * r], [Math.cos(c) * r, h, Math.sin(c) * r], 0.035, 4), { color, kind: KIND.concrete });
        }
        add(p.color === 'green' ? box(0.85, 0.85, 0.06, 0, 2.6, 0) : new THREE.CylinderGeometry(0.06, 0.62, 1, 3).scale(1, 1, 0.12).translate(0, 2.6, 0), { color, kind: KIND.concrete });
        add(new THREE.CylinderGeometry(0.15, 0.18, 0.35, 10).translate(0, 3.4, 0), { color: p.color === 'green' ? 0x55d98a : 0xff5a40, kind: KIND.lamp, decal: () => [1, 1 + hash(x)] });
        return b.build();
      },
    }],
  };
}

/** Peñascos con guano, tronco seco y pelícanos posados. */
function bird_island_cluster(p, { toWorld, M, relief }) {
  const [x, z] = toWorld(p.pos);
  const size = (p.scale ?? 1) * 3.4;
  const rocks = Array.from({ length: 7 }, (_, i) => {
    const a = i * 2.4 + (p.rot_y ?? 0);
    const out = i === 0 ? 0 : (0.45 + 0.5 * hash(i + x)) * size;
    return { x: x + Math.cos(a) * out, z: z + Math.sin(a) * out, r: size * (i === 0 ? 0.42 : 0.14 + 0.2 * hash(i * 3 + z)), seed: i };
  });
  return {
    obstacles: rocks.map((r) => capsule(r.x, r.z, r.x, r.z, r.r * 1.05)),
    pieces: [{
      x, z,
      build(near) {
        const b = createBuilder();
        for (const rock of rocks) {
          const g = new THREE.SphereGeometry(1, near ? 36 : 14, near ? 24 : 9);
          const v = g.attributes.position;
          for (let i = 0; i < v.count; i++) {
            const [px, py, pz] = [v.getX(i), v.getY(i), v.getZ(i)];
            const q = rock.seed * 9;
            // Estratos y grietas: el radio cambia a escalones.
            const layer = Math.round((py + 0.25 * noise(px * 2 + q, pz * 2)) * 5) / 5;
            const k = 0.72 + 0.34 * noise(px * 1.7 + q + 9, pz * 1.7 + layer * 2.1 + 9) + 0.14 * noise(px * 6 + q, pz * 6 + py * 5) - 0.1 * Math.abs(py - layer) * 5;
            v.setXYZ(i, rock.x + px * k * rock.r * 1.15, py * k * rock.r * 0.95 - 0.1 * rock.r, rock.z + pz * k * rock.r * 1.15);
          }
          g.computeVertexNormals();
          const base = new THREE.Color(0x4b463d);
          const guano = new THREE.Color(0xa9a596);
          b.add(g, {
            tint(px, py, pz) {
              const c = base.clone().lerp(guano, Math.max(0, Math.min(1, (py / rock.r - 0.35) * 2.2 + noise(px * 5, pz * 5) - 0.6)));
              return [c.r, c.g, c.b];
            },
            kind: KIND.concrete, ao: (px, py) => 0.55 + 0.45 * Math.min(1, Math.max(0, py / (rock.r * 0.5))),
          });
          if (near && rock.seed < 5) pelican(kit(b, place(rock.x, rock.r * 0.62, rock.z, rock.seed * 2.1, M)));
        }
        const add = kit(b, place(x, rocks[0].r * 0.5, z, 0, M));
        add(rod([0, 0, 0.4], [0.7, 3.6, 0], 0.11, 6), { color: 0x7d7566, kind: KIND.wood, grain: 1 });
        add(rod([0.45, 2.2, 0.15], [1.7, 3.9, 0.9], 0.06, 5), { color: 0x7d7566, kind: KIND.wood, grain: 1 });
        add(rod([0.3, 1.6, 0.2], [-0.9, 3.1, -0.5], 0.06, 5), { color: 0x7d7566, kind: KIND.wood, grain: 1 });
        return b.build();
      },
    }],
  };
}
function pelican(add) {
  add(new THREE.SphereGeometry(0.3, 12, 9).scale(0.8, 0.85, 1.5).rotateX(-0.45).translate(0, 0.55, 0), { color: 0x5a5148, kind: KIND.cloth });
  add(rope([[0, 0.7, 0.32], [0, 1.0, 0.5], [0, 1.25, 0.36], [0, 1.36, 0.46]], 0.07, 8, 7), { color: 0x9c9484, kind: KIND.cloth });
  add(new THREE.SphereGeometry(0.1, 9, 7).scale(1, 1, 1.3).translate(0, 1.38, 0.52), { color: 0xa9a08a, kind: KIND.cloth });
  add(new THREE.ConeGeometry(0.06, 0.5, 6).rotateX(Math.PI * 0.68).translate(0, 1.2, 0.76), { color: 0x9a7f4e, kind: KIND.plastic });
}

/** Casa de madera con techo de zinc. */
function house(add, near, seed, { stilts, floor }) {
  const w = 5.4 + 2.2 * hash(seed);
  const d = 5 + 1.4 * hash(seed + 1);
  const tall = 2.6;
  const two = hash(seed + 2) > 0.72;
  const h = two ? tall * 2 : tall;
  const wall = WALLS[Math.floor(hash(seed + 3) * WALLS.length)];
  const roof = ROOFS[Math.floor(hash(seed + 4) * ROOFS.length)];
  const y = floor;
  if (stilts) {
    for (const x of [-w / 2 + 0.3, 0, w / 2 - 0.3]) for (const z of [-d / 2 + 0.3, d / 2 - 0.3, d / 2 + 1.5]) add(rod([x, -3.2, z], [x, y, z], 0.13, near ? 7 : 4), { color: 0x54483a, kind: KIND.wood, grain: 1, ao: 0.7 });
    add(box(w + 0.2, 0.2, d + 1.9, 0, y - 0.05, 0.85), { color: WOOD, kind: KIND.wood, grain: 0, ao: 0.7 });
  } else add(box(w + 0.3, 3.4, d + 1.9, 0, y - 1.65, 0.85), { color: 0x7d796f, kind: KIND.concrete, ao: 0.85 });
  add(box(w, h, d, 0, y + h / 2, 0), { color: wall, kind: KIND.board, ao: (px, py, pz, u, v) => 0.75 + 0.25 * Math.min(1, v * 2) });
  // Techo a dos aguas, con la cumbrera a lo ancho y vuelo sobre el corredor.
  const rise = 1.25;
  const ridge = y + h + rise;
  const slope = (z1, y1) => surface(1, 1, (u, v) => [(u - 0.5) * (w + 0.9), ridge + (y1 - ridge) * v, z1 * v]);
  add(slope(-d / 2 - 0.5, y + h - 0.12), { color: roof, kind: KIND.zinc, decal: (u) => [u * (w + 0.9), seed % 7] });
  add(slope(d / 2 + 1.9, y + h - 0.35), { color: roof, kind: KIND.zinc, decal: (u) => [u * (w + 0.9), seed % 7 + 2] });
  for (const s of [-1, 1]) add(surface(2, 1, (u, v) => {
    const z = (u - 0.5) * d;
    return [s * w / 2, y + h + v * rise * (1 - Math.abs(u - 0.5) * 2), z];
  }), { color: wall, kind: KIND.board });
  // Puerta, ventanas y corredor
  const front = d / 2 + 0.03;
  const levels = two ? [0, 1] : [0];
  if (near) add(box(0.95, 2, 0.06, -w * 0.12, y + 1.02, front), { color: 0x57412f, kind: KIND.board });
  for (const l of levels) for (const x of [-w * 0.34, w * 0.14, w * 0.35]) {
    const id = hash(seed * 7 + l * 3 + x);
    if (near) add(box(1.02, 1.12, 0.05, x, y + 1.5 + l * tall, front - 0.005), { color: 0xaaa38f });
    add(box(0.84, 0.94, 0.05, x, y + 1.5 + l * tall, front + 0.02), { color: 0x131a1d, kind: KIND.window, decal: () => [id, 0] });
    if (near) add(box(0.05, 0.94, 0.04, x, y + 1.5 + l * tall, front + 0.05), { color: 0xaaa38f });
  }
  // Por detrás, que es lo que se ve desde el agua: ventanas, puerta y barandal.
  for (const l of levels) for (const x of [-w * 0.33, 0, w * 0.33]) {
    const door = l === 0 && x === 0;
    const high = door ? 1.95 : 0.94;
    const up = y + (door ? 0.98 : 1.5) + l * tall;
    if (near) add(box((door ? 1.1 : 1.02), high + 0.16, 0.05, x, up, -front + 0.005), { color: 0xaaa38f });
    add(box(0.84, high, 0.05, x, up, -front - 0.02), door ? { color: 0x57412f, kind: KIND.board } : { color: 0x131a1d, kind: KIND.window, decal: () => [hash(seed * 5 + l * 3 + x * 2), 0] });
  }
  if (stilts) {
    add(box(w * 0.9, 0.14, 1.5, 0, y - 0.05, -d / 2 - 0.75), { color: WOOD, kind: KIND.wood, grain: 0 });
    for (const x of [-w * 0.42, 0, w * 0.42]) add(rod([x, -3.2, -d / 2 - 1.35], [x, y + 0.9, -d / 2 - 1.35], 0.09, near ? 6 : 4), { color: 0x54483a, kind: KIND.wood, grain: 1 });
    if (near) for (const r of [0.45, 0.85]) add(box(w * 0.86, 0.07, 0.06, 0, y + r, -d / 2 - 1.35), { color: 0x7a7060, kind: KIND.wood, grain: 0 });
  }
  for (const s of [-1, 1]) add(box(0.05, 0.9, 0.9, s * (w / 2 + 0.02), y + 1.5, 0), { color: 0x131a1d, kind: KIND.window, decal: () => [hash(seed + s * 5), 0] });
  for (const x of [-w / 2 + 0.1, -w * 0.16, w * 0.18, w / 2 - 0.1]) add(rod([x, y, d / 2 + 1.65], [x, y + h - 0.3, d / 2 + 1.65], 0.06, near ? 6 : 4), { color: 0x8a8370, grain: 1 });
  if (near) {
    for (const r of [0.45, 0.85]) add(box(w - 0.2, 0.06, 0.05, 0, y + r, d / 2 + 1.65), { color: 0x8a8370, grain: 0 });
    if (hash(seed + 8) > 0.5) for (let i = 0; i < 4; i++) add(box(0.42, 0.6, 0.02, -w * 0.3 + i * 0.6, y + 1.75, d / 2 + 1.7), { color: [0x7d8fa0, 0x9c5a4a, 0xa8a48f, 0x5e7a5a][i], kind: KIND.cloth }); // ropa tendida
  }
}

/** Puntos repartidos cada `step` por una línea quebrada: [x, z, dx, dz]. */
export function along(path, step) {
  const out = [];
  let left = step / 2;
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1];
    const [bx, bz] = path[i];
    const l = Math.hypot(bx - ax, bz - az);
    for (; left <= l; left += step) out.push([ax + ((bx - ax) * left) / l, az + ((bz - az) * left) / l, (bx - ax) / l, (bz - az) / l]);
    left -= l;
  }
  return out;
}

/** Casas siguiendo la carretera (from/to: tramos de "road") o un trazado propio (path). */
function coastal_buildings_row(p, { toWorld, M, relief }) {
  const line = p.path ? p.path.map(toWorld) : relief.road.slice(p.from, p.to + 1);
  const spots = [];
  along(line, 8.6 * M).forEach(([x, z, dx, dz], i) => {
    for (let row = 0; row < (p.rows ?? 1); row++) for (const side of p.path ? [1] : [-1, 1]) {
      const seed = Math.floor(Math.abs(x * 13 + z * 7)) + row * 31 + side * 5;
      if (hash(seed + 0.3) < 0.2 + 0.12 * row) continue;
      const off = p.path ? 0 : side * (2.35 + row * 2.6);
      const px = x - dz * off + (hash(seed) - 0.5) * 0.4;
      const pz = z + dx * off + (hash(seed + 2) - 0.5) * 0.4;
      const shore = relief.shore(px, pz);
      if (shore < (p.stilts ? -0.9 : 1.1) || relief.roadDistance(px, pz) < (p.path ? 0 : 1.9)) continue;
      const g = relief.ground(px, pz);
      // La fachada mira a la carretera; en las casas sueltas, al agua.
      let face = Math.atan2(dz * off, -dx * off);
      if (p.path) face = Math.atan2(relief.shore(px - 1, pz) - relief.shore(px + 1, pz), relief.shore(px, pz - 1) - relief.shore(px, pz + 1));
      spots.push({ i, x: px, z: pz, y: Math.max(g, 0.1), face, seed, stilts: p.stilts && shore < 1.3 });
    }
  });
  const pieces = [];
  for (let i = 0; i < spots.length; i += 3) {
    const group = spots.slice(i, i + 3);
    pieces.push({
      x: group.reduce((s, h) => s + h.x, 0) / group.length,
      z: group.reduce((s, h) => s + h.z, 0) / group.length,
      build(near) {
        const b = createBuilder();
        for (const h of group) house(kit(b, place(h.x, h.stilts ? 0 : h.y, h.z, h.face, M)), near, h.seed, { stilts: h.stilts, floor: h.stilts ? 1.9 : 0.35 });
        return b.build();
      },
    });
  }
  return {
    pieces, spots,
    obstacles: spots.filter((h) => h.stilts).map((h) => ({ x: h.x, z: h.z, hw: 3.5 * M, hd: 4 * M, turn: h.face, tall: 7 * M })),
  };
}

/** Tramo de la Ruta 14 con cuneta, postes de luz y cables. */
function coastal_road_segment(p, { M, relief }) {
  const points = relief.roadLine.filter((r) => r.segment >= p.from && r.segment < p.to);
  const pieces = [];
  const half = 3.1 * M;
  for (let i = 0; i < points.length - 1; i += 10) {
    const part = points.slice(i, i + 11);
    if (part.length < 2) break;
    const mid = part[part.length >> 1];
    pieces.push({
      x: mid.x, z: mid.z,
      build(near) {
        const b = createBuilder();
        b.add(surface(part.length - 1, 4, (u, v) => {
          const q = part[Math.min(part.length - 1, Math.round(u * (part.length - 1)))];
          const s = (v - 0.5) * 2;
          return [q.x - q.dz * s * half, q.y + 0.03 - 0.02 * s * s, q.z + q.dx * s * half];
        }), { color: 0x3b3d3d, kind: KIND.asphalt, decal: (u, v) => [(v - 0.5) * 2, i + u * (part.length - 1)] });
        for (let k = 0; k < part.length - 1; k += 5) {
          const q = part[k];
          const next = part[Math.min(part.length - 1, k + 5)];
          const at = (r) => [r.x + r.dz * (half + 0.2), r.y, r.z - r.dx * (half + 0.2)];
          const [ax, ay, az] = at(q);
          const [bx, by, bz] = at(next);
          const top = 8 * M;
          b.add(rod([ax, ay - 0.1, az], [ax, ay + top, az], 0.13 * M, near ? 7 : 4), { color: 0x7d7566, kind: KIND.wood, grain: 1 });
          if (k % 2 === 0) {
            b.add(rod([ax, ay + top * 0.86, az], [ax - q.dz * 0.45, ay + top * 0.93, az + q.dx * 0.45], 0.012, 4), { color: 0x5c6163, kind: KIND.metal });
            b.add(box(0.12, 0.035, 0.12, ax - q.dz * 0.47, ay + top * 0.93, az + q.dx * 0.47), { color: 0xffd9a0, kind: KIND.lamp, decal: () => [1, 0] });
          }
          if (near) for (const h of [0.97, 0.9]) b.add(rope([[ax, ay + top * h, az], [(ax + bx) / 2, (ay + by) / 2 + top * h - 0.14, (az + bz) / 2], [bx, by + top * h, bz]], 0.006, 8, 3), { color: 0x1a1b1b, kind: KIND.plastic });
        }
        if (near && hash(i) > 0.4) {
          const q = part[Math.floor(part.length * 0.6)];
          car(kit(b, place(q.x - q.dz * half * 0.5, q.y + 0.02, q.z + q.dx * half * 0.5, Math.atan2(q.dx, q.dz), M)), 0, 0, 0, 0, [0x8a3b32, 0xa9aaa6, 0x2f4d63][i % 3]);
        }
        return b.build();
      },
    });
  }
  return { pieces, obstacles: points.slice(1).map((q, i) => capsule(points[i].x, points[i].z, q.x, q.z, half + 0.25)) };
}

export const propRegistry = {
  pier, pier_jetty: pier, cargo_ferry, fishing_skiff, nav_buoy, bird_island_cluster, coastal_buildings_row, coastal_road_segment,
};
