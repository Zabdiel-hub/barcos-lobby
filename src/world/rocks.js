// Las rocas de la isla Pelícano: bloques con capas y grietas, llanos por arriba para que se posen los pelícanos.
// El grano, el musgo, el guano y los percebes los pinta KIND.rock (src/visual/solidMaterial.js).
import * as THREE from '../three.js';
import { createBuilder } from '../visual/geometry.js';
import { KIND } from '../visual/solidMaterial.js';
import { clamp, hash, noise, smooth } from './noise.js';

/** Altura de la parte llana. */
export const topOf = (rock) => 0.03 + rock.r * 0.42;
const noise3 = (x, y, z) => (noise(x + y * 0.7, z - y * 1.3) + noise(y * 1.1 + 31.7, x - z * 0.9 + 12.3)) / 2;
const ridge = (v) => 1 - Math.abs(v * 2 - 1);

/** Punto de la roca en la dirección (x, y, z), de largo 1. */
function carve(rock, x, y, z) {
  const q = rock.seed * 9.3;
  const top = topOf(rock);
  // Bloque facetado: unos cuantos planos al azar le cortan los costados.
  let r = 1.05;
  for (let i = 0; i < 9; i++) {
    const a = hash(q + i) * 6.283;
    const up = (hash(q + i + 40) - 0.35) * 0.7;
    const c = Math.sqrt(1 - up * up);
    const facing = x * Math.cos(a) * c + y * up + z * Math.sin(a) * c;
    if (facing > 0.05) r = Math.min(r, (0.72 + 0.26 * hash(q + i + 80)) / facing);
  }
  const fine = 0.5 * noise3(x * 5 + q, y * 5, z * 5) + 0.3 * ridge(noise3(x * 9 + q, y * 11, z * 9)) + 0.2 * noise3(x * 19, y * 23 + q, z * 19);
  const layer = (y * 6 + 0.9 * noise(x * 2 + q, z * 2)) % 1;
  r *= 0.86 + 0.22 * fine - 0.05 * smooth(0.75, 1, Math.abs(layer));
  const px = rock.x + x * r * rock.r * 1.18;
  const pz = rock.z + z * r * rock.r * 1.18;
  let py = y * r * rock.r * 0.95;
  // Arriba, llana con suaves hoyos.
  const roof = top - 0.012 * rock.r * 3 * (noise(px * 9, pz * 9) - 0.5) - 0.02 * smooth(0.5, 1.05, Math.hypot(x, z) * r);
  const k = 0.03;
  const h = clamp(0.5 + (0.5 * (roof - py)) / k, 0, 1);
  py = roof + (py - roof) * h - k * h * (1 - h);
  return [px, py - 0.01, pz];
}

/** Altura de la roca en un punto de su parte llana. */
export function standOn(rock, dx = 0, dz = 0) {
  const top = topOf(rock);
  const px = rock.x + dx;
  const pz = rock.z + dz;
  return top - 0.012 * rock.r * 3 * (noise(px * 9, pz * 9) - 0.5) - 0.012;
}

/** rocks: [{ x, z, r, seed }] · near: con todo el detalle. */
export function buildRocks(rocks, near) {
  const b = createBuilder();
  const add = (rock, wide) => {
    const g = new THREE.SphereGeometry(1, wide, Math.round(wide * 0.62));
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, ...carve(rock, p.getX(i), p.getY(i), p.getZ(i)));
    g.computeVertexNormals();
    // La costura de la esfera comparte normal.
    const n = g.attributes.normal;
    for (let j = 0; j <= Math.round(wide * 0.62); j++) {
      const [c, d] = [j * (wide + 1), j * (wide + 1) + wide];
      const m = [n.getX(c) + n.getX(d), n.getY(c) + n.getY(d), n.getZ(c) + n.getZ(d)];
      const l = Math.hypot(...m) || 1;
      for (const e of [c, d]) n.setXYZ(e, m[0] / l, m[1] / l, m[2] / l);
    }
    const top = topOf(rock);
    const tones = [[0.115, 0.1, 0.08], [0.095, 0.088, 0.075], [0.13, 0.108, 0.082]][rock.seed % 3];
    b.add(g, {
      kind: KIND.rock, tint: () => tones,
      // Guano donde se posan; musgo del lado de la selva.
      decal: (u, v, x, y, z) => [
        rock.seed < 4 ? smooth(0.25, 1, y / top) * (0.75 + 0.25 * smooth(1, 0.3, Math.hypot(x - rock.x, z - rock.z) / rock.r)) : 0.15 * smooth(0.6, 1, y / top),
        smooth(0.35, 1, y / top) * smooth(0.25, -0.9, (z - rock.z) / rock.r) * (rock.seed < 4 ? 0.75 : 1) + 0.25 * smooth(0.2, 0.8, y / top),
      ],
      ao: (x, y) => 0.42 + 0.58 * smooth(-0.03, top * 0.75, y),
    });
  };
  for (const rock of rocks) add(rock, near ? (rock.r > 0.3 ? 110 : 72) : 16);
  if (near) for (let i = 0; i < 26; i++) { // piedras sueltas entre los bloques
    const host = rocks[i % rocks.length];
    const a = hash(i + 300) * 6.283;
    const out = host.r * (0.85 + 0.35 * hash(i + 330));
    add({ x: host.x + Math.cos(a) * out, z: host.z + Math.sin(a) * out, r: 0.03 + 0.05 * hash(i + 360), seed: 7 + i }, 20);
  }
  return b.build();
}
