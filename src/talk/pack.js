// Malla de un personaje en datos compactos: para pasarla del hilo de fondo al juego y para que la gráfica lea menos por vértice.
import * as THREE from '../three.js';
import { giveLean, thin } from '../visual/lean.js';

export const SHADE_CELL = 0.011; // m entre vértices de la malla que da sombra
export const LINE_CELL = 0.007;  // y de la del contorno
/** Entre -1 y 1 caben en 16 bits; si algo se sale, se queda como estaba. */
function short(attribute, signed) {
  const { array, itemSize, count } = attribute;
  const low = signed ? -1 : 0;
  if (array.some((v) => v > 1.0001 || v < low - 1e-4)) return [array, itemSize, false];
  const top = signed ? 32767 : 65535;
  const out = new (signed ? Int16Array : Uint16Array)(count * 4); // de cuatro en cuatro: alineado
  for (let i = 0; i < count; i++) for (let k = 0; k < itemSize; k++) out[i * 4 + k] = Math.round(Math.min(1, Math.max(low, array[i * itemSize + k])) * top);
  return [out, 4, true];
}

/** cells: versiones ligeras que se dejan hechas. */
export function pack(geometry, cells = [SHADE_CELL, LINE_CELL]) {
  const g = geometry.attributes;
  const n = g.position.count;
  const kind = new Int8Array(n * 4);
  const weight = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    kind[i * 4] = g.aKind.getX(i);
    kind[i * 4 + 1] = g.aKind.getY(i);
    let left = 255; // que sumen 255 justos: si no, la malla se encoge
    for (let k = 3; k > 0; k--) left -= weight[i * 4 + k] = Math.round(g.skinWeight.getComponent(i, k) * 255);
    for (let k = 1; left < 0; k = (k % 3) + 1) if (weight[i * 4 + k]) { weight[i * 4 + k]--; left++; }
    weight[i * 4] = left;
  }
  return {
    attributes: {
      position: [g.position.array, 3, false],
      normal: short(g.normal, true),
      color: short(g.color, false),
      aSurface: short(g.aSurface, true),
      aKind: [kind, 4, false],
      aDecal: [g.aDecal.array, 2, false],
      skinIndex: [Uint8Array.from(g.skinIndex.array), 4, false],
      skinWeight: [weight, 4, true],
    },
    index: geometry.index.array,
    lean: cells.map((cell) => [cell, thin(geometry, cell).index.array]),
  };
}

export const buffersOf = ({ attributes, index, lean }) => [...new Set([...Object.values(attributes).map(([a]) => a.buffer), index.buffer, ...lean.map(([, a]) => a.buffer)])];

export function unpack({ attributes, index, lean }) {
  const geometry = new THREE.BufferGeometry();
  for (const [name, [array, size, scaled]] of Object.entries(attributes)) geometry.setAttribute(name, new THREE.BufferAttribute(array, size, scaled));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  for (const [cell, list] of lean) giveLean(geometry, cell, list);
  return geometry;
}
