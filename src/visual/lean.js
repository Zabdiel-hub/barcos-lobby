// Mallas ligeras que comparten los vértices de la original: solo cambia cuáles se unen. Para lo que no se ve de
// cerca: la sombra y el reflejo, que van a baja resolución, y el contorno, que es la silueta.
import * as THREE from '../three.js';
import { reorder } from './reorder.js';

/** m entre vértices en cada nivel de detalle de los seres vivos (detail.js). */
export const LEVELS = [0.006, 0.012, 0.024, 0.048];

/** Une los vértices de cada celda que miran al mismo lado y mueve el mismo hueso. Comparte los datos de la original. */
export function thin(geometry, cell) {
  const { position, normal, aKind, skinIndex, skinWeight } = geometry.attributes;
  const p = position.array;
  const same = new Uint32Array(position.count);
  const first = new Map();
  for (let i = 0; i < position.count; i++) {
    const o = i * 3;
    const [x, y, z] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
    const axis = x > y && x > z ? 0 : y > z ? 1 : 2;
    const side = axis * 2 + (normal.getComponent(i, axis) < 0 ? 1 : 0);
    const bone = skinIndex ? skinIndex.getComponent(i, skinWeight.getComponent(i, 1) > 0.5 ? 1 : 0) : 0;
    const kind = aKind ? aKind.getX(i) : 0;
    let key = Math.floor(p[o] / cell) + 2048;
    key = key * 4096 + Math.floor(p[o + 1] / cell) + 2048;
    key = key * 4096 + Math.floor(p[o + 2] / cell) + 2048;
    key = ((key * 6 + side) * 32 + bone) * 32 + kind;
    const found = first.get(key);
    if (found === undefined) first.set(key, i);
    same[i] = found ?? i;
  }
  const from = geometry.index.array;
  const index = [];
  for (let i = 0; i < from.length; i += 3) {
    const [a, b, c] = [same[from[i]], same[from[i + 1]], same[from[i + 2]]];
    if (a !== b && b !== c && a !== c) index.push(a, b, c);
  }
  return share(geometry, reorder(new (position.count > 65535 ? Uint32Array : Uint16Array)(index), position.count));
}

const made = new WeakMap(); // geometría -> { celda: ligera }
const share = (geometry, index) => {
  const lean = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) lean.setAttribute(name, attribute);
  return lean.setIndex(new THREE.BufferAttribute(index, 1));
};
function listOf(geometry) {
  let list = made.get(geometry);
  if (!list) {
    made.set(geometry, (list = {}));
    geometry.addEventListener('dispose', () => {
      made.delete(geometry);
      for (const one of Object.values(list)) one.dispose();
    });
  }
  return list;
}
/** La ligera de una geometría, hecha una sola vez. */
export function leanOf(geometry, cell) {
  if (!geometry.index || !geometry.attributes.normal) return geometry;
  const list = listOf(geometry);
  return (list[cell] ??= thin(geometry, cell));
}
/** Ya calculada en otro sitio: solo sus triángulos. */
export function giveLean(geometry, cell, index) { listOf(geometry)[cell] = share(geometry, index); }

/** Hace que `copy` dibuje siempre la versión ligera de lo que lleve `mesh`, aunque cambie. */
export function follow(copy, mesh, cell) {
  Object.defineProperty(copy, 'geometry', { get: () => leanOf(mesh.geometry, cell), set() {} });
}
