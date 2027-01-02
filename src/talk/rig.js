// Esqueleto de los personajes que hablan: huesos con nombre, también en la cara, y piezas que siguen hasta a cuatro.
import * as THREE from '../three.js';
import { bakeOcclusion } from '../visual/bake.js';
import { createBuilder } from '../visual/geometry.js';
import { reorder } from '../visual/reorder.js';
import { KIND } from '../visual/solidMaterial.js';

/** Quita la espalda de la ropa: a estos personajes siempre se les ve de frente. `turns`: huesos que giran y se dejan enteros. */
function dropBack(geometry, turns) {
  const n = geometry.attributes.normal.array;
  const { skinIndex, skinWeight } = geometry.attributes;
  const kind = geometry.attributes.aKind;
  const hidden = (i) => {
    if (n[i * 3 + 2] > -0.45 || kind.getX(i) !== KIND.shirt) return false; // solo la ropa: en la piel se vería el corte al mover el brazo
    for (let k = 0; k < 4; k++) if (skinWeight.array[i * 4 + k] > 0.02 && turns.has(skinIndex.array[i * 4 + k])) return false;
    return true;
  };
  const from = geometry.index.array;
  const index = [];
  for (let i = 0; i < from.length; i += 3) if (!(hidden(from[i]) && hidden(from[i + 1]) && hidden(from[i + 2]))) index.push(from[i], from[i + 1], from[i + 2]);
  geometry.setIndex(new THREE.BufferAttribute(reorder(new Uint32Array(index), geometry.attributes.position.count), 1));
  return geometry;
}

/** bones: [[nombre, padre, posición en la malla], ...]. Las piezas siguen a un nombre, a [a, b, cuánto de b] o a [[nombre, peso], ...]. */
export function createSculptor(bones) {
  const id = Object.fromEntries(bones.map(([name], i) => [name, i]));
  const { add, build } = createBuilder();
  const index = [];
  const weight = [];
  return {
    put(geometry, options, follow) {
      const p = geometry.attributes.position.array;
      for (let i = 0; i < p.length; i += 3) {
        let list = typeof follow === 'string' ? [[follow, 1]] : follow(p[i], p[i + 1], p[i + 2]);
        if (typeof list[0] === 'string') list = [[list[0], 1 - list[2]], [list[1], list[2]]];
        const sum = list.reduce((s, [, w]) => s + w, 0) || 1;
        for (let k = 0; k < 4; k++) {
          const [name, w] = list[k] ?? [list[0][0], 0];
          if (!(name in id)) throw new Error(`Hueso desconocido: ${name}`);
          index.push(id[name]);
          weight.push(w / sum);
        }
      }
      add(geometry, options);
    },
    build() {
      const geometry = build();
      const n = geometry.attributes.normal.array; // en las puntas la normal sale nula, y el contorno se iría al infinito
      for (let i = 0; i < n.length; i += 3) if (Math.abs(n[i]) + Math.abs(n[i + 1]) + Math.abs(n[i + 2]) < 1e-5) n[i + 1] = 1;
      geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
      geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
      const turns = new Set(bones.map(([name], i) => (/^(chest|spine|hips|arm)/.test(name) ? -1 : i)));
      return dropBack(bakeOcclusion(geometry, { strength: 0.8, views: 48, grid: 170 }), turns);
    },
  };
}

export function createBones(list) {
  const at = Object.fromEntries(list.map(([name, , p]) => [name, p]));
  const bones = {};
  for (const [name, parent, p] of list) {
    const from = parent ? at[parent] : [0, 0, 0];
    const bone = new THREE.Bone();
    bone.position.set(p[0] - from[0], p[1] - from[1], p[2] - from[2]);
    bone.userData.rest = bone.position.clone();
    bones[name] = bone;
    if (parent) bones[parent].add(bone);
  }
  bones[list[0][0]].updateMatrixWorld(true);
  return { bones, skeleton: new THREE.Skeleton(Object.values(bones)) };
}

const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (a) => {
  const m = Math.hypot(...a) || 1;
  return a.map((v) => v / m);
};
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Tubo liso por unos puntos [x, y, z, radio]: sin los anillos que dejan las cápsulas sueltas. Devuelve su distancia. */
export function smoothTube(points, steps = 14) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
  const last = points.length - 1;
  const line = Array.from({ length: steps + 1 }, (_, i) => {
    const q = (i / steps) * last;
    const k = Math.min(last - 1, Math.floor(q));
    const t = q - k;
    const [a, b, c, d] = [-1, 0, 1, 2].map((o) => points[Math.min(last, Math.max(0, k + o))][3]);
    const r = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    return [...curve.getPoint(i / steps).toArray(), r];
  });
  const at = (k) => line[Math.min(steps, Math.max(0, k))];
  const [spot, pull, turn] = [[0, 0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const place = (s) => {
    const k = Math.min(steps - 1, Math.max(0, Math.floor(s)));
    const t = s - k;
    const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    for (let i = 0; i < 4; i++) {
      const [m, n, o] = [c[i] - a[i], 2 * a[i] - 5 * b[i] + 4 * c[i] - d[i], 3 * (b[i] - c[i]) + d[i] - a[i]];
      spot[i] = b[i] + 0.5 * t * (m + t * (n + t * o));
      if (i < 3) pull[i] = 0.5 * (m + t * (2 * n + 3 * t * o));
      if (i < 3) turn[i] = n + 3 * t * o;
    }
  };
  return (x, y, z) => {
    let best = 1e9;
    let s = 0;
    for (let i = 0; i < steps; i++) {
      const [a, b] = [line[i], line[i + 1]];
      const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const t = Math.min(1, Math.max(0, ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz)));
      const d = Math.hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t);
      if (d < best) [best, s] = [d, i + t];
    }
    // Se afina sobre la curva: entre tramos rectos quedarían anillos en la piel.
    for (let i = 0; i < 4; i++) {
      place(s);
      const along = (x - spot[0]) * pull[0] + (y - spot[1]) * pull[1] + (z - spot[2]) * pull[2];
      // Con la curvatura: por fuera de un codo muy doblado, sin ella el paso se pasa de largo y la piel sale rota.
      const bend = (x - spot[0]) * turn[0] + (y - spot[1]) * turn[1] + (z - spot[2]) * turn[2];
      s = Math.min(steps, Math.max(0, s + along / (pull[0] ** 2 + pull[1] ** 2 + pull[2] ** 2 + Math.max(0, -bend))));
    }
    place(s);
    return Math.hypot(x - spot[0], y - spot[1], z - spot[2]) - spot[3];
  };
}


/** Brazo ya colocado: hombro, codo, muñeca, hacia dónde van los dedos y hacia dónde mira la palma. k: 'L' o 'R'. */
export function createArm(k, { shoulder, elbow, wrist, fingers, palm }) {
  const V = unit(fingers);
  const W = unit(sub(palm, V.map((v) => v * dot(palm, V))));
  const U = k === 'L' ? cross(W, V) : cross(V, W); // hacia el pulgar
  const up = unit(sub(elbow, shoulder));
  const down = unit(sub(wrist, elbow));
  const fold = unit([up[0] + down[0], up[1] + down[1], up[2] + down[2]]);
  const along = (x, y, z) => dot([x - shoulder[0], y - shoulder[1], z - shoulder[2]], up);
  const toHand = (x, y, z) => {
    const p = [x - wrist[0], y - wrist[1], z - wrist[2]];
    return [dot(p, U), dot(p, V), dot(p, W)];
  };
  return {
    shoulder, elbow, wrist, U, V, W, along, toHand,
    /** De las medidas de la mano a las del cuerpo. */
    place: (u, v, w) => wrist.map((c, i) => c + U[i] * u + V[i] * v + W[i] * w),
    follow(x, y, z) {
      const [, v] = toHand(x, y, z);
      const fore = smooth(-0.045, 0.045, dot([x - elbow[0], y - elbow[1], z - elbow[2]], fold));
      const hand = smooth(-0.03, 0.022, v) * fore;
      const fan = smooth(0.078, 0.1, v) * hand;
      const arm = smooth(-0.05, 0.07, along(x, y, z));
      return [['chest', (1 - arm) * (1 - fore)], [`arm${k}`, arm * (1 - fore)], [`fore${k}`, fore - hand], [`hand${k}`, hand - fan], [`fan${k}`, fan]].filter(([, w]) => w > 1e-4).slice(0, 4);
    },
    /** Cuánto sigue al brazo, y no al pecho, un punto de la ropa. */
    share: (x, y, z) => smooth(-0.045, 0.085, along(x, y, z)),
    bones: [[`arm${k}`, 'chest', shoulder], [`fore${k}`, `arm${k}`, elbow], [`hand${k}`, `fore${k}`, wrist], [`fan${k}`, `hand${k}`, wrist.map((c, i) => c + V[i] * 0.088)]],
  };
}
