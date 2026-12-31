import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reorder } from '../src/visual/reorder.js';

/** Cuadrícula de n × n celdas, por filas. */
function grid(n) {
  const index = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = y * (n + 1) + x;
    index.push(a, a + n + 1, a + 1, a + n + 1, a + n + 2, a + 1);
  }
  return Uint32Array.from(index);
}
/** Vértices que la gráfica tiene que calcular por triángulo, con memoria para 20. */
function cost(index) {
  const memory = [];
  let misses = 0;
  for (const v of index) if (!memory.includes(v)) {
    misses++;
    memory.push(v);
    if (memory.length > 20) memory.shift();
  }
  return misses / (index.length / 3);
}
const faces = (index) => Array.from({ length: index.length / 3 }, (_, i) => index.slice(i * 3, i * 3 + 3).join()).sort();

test('ordenar los triángulos no quita, repite ni gira ninguno', () => {
  const before = grid(30);
  assert.deepEqual(faces(reorder(before, 31 * 31)), faces(before));
});

test('ordenados, la gráfica calcula bastantes menos vértices', () => {
  const before = grid(60);
  assert.ok(cost(reorder(before, 61 * 61)) < cost(before) * 0.8);
});
