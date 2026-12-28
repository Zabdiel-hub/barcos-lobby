import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contours, simplify } from '../src/chart/contours.js';
import { SIGHT, createDiscovery } from '../src/chart/discovery.js';
import { createHabitat } from '../src/world/habitat.js';

const area = (loop) => {
  let sum = 0;
  for (let k = 0; k < loop.length; k += 2) {
    const n = (k + 2) % loop.length;
    sum += loop[k] * loop[n + 1] - loop[n] * loop[k + 1];
  }
  return Math.abs(sum / 2);
};

test('el contorno de un círculo mide lo que debe', () => {
  const N = 101;
  const data = Float32Array.from({ length: N * N }, (_, i) => 30 - Math.hypot((i % N) - 50, Math.floor(i / N) - 50));
  const loops = contours(data, N, N, 0);
  assert.equal(loops.length, 1);
  assert.ok(Math.abs(area(loops[0]) / (Math.PI * 900) - 1) < 0.002, `${area(loops[0])}`);
  const light = simplify(loops[0], 0.1);
  assert.ok(light.length < loops[0].length / 3 && Math.abs(area(light) / (Math.PI * 900) - 1) < 0.005);
});

test('una isla con laguna da dos lazos, y la tierra del borde se cierra', () => {
  const N = 60;
  const ring = Float32Array.from({ length: N * N }, (_, i) => 6 - Math.abs(Math.hypot((i % N) - 30, Math.floor(i / N) - 30) - 15));
  assert.equal(contours(ring, N, N, 0).length, 2);
  const half = Float32Array.from({ length: N * N }, (_, i) => (i % N) - 30);
  const [loop, ...rest] = contours(half, N, N, 0);
  assert.equal(rest.length, 0);
  assert.ok(area(loop) > 25 * 55);
});

test('la neblina se abre alrededor del barco, se guarda y no cuenta lo inalcanzable', () => {
  const relief = { bounds: { x: -100, z: -100, width: 200, depth: 200 }, shore: () => -10 };
  const storage = { text: null, getItem() { return this.text; }, setItem(_, v) { this.text = v; } };
  const wall = [[[-100, 30], [100, 30]]];
  const first = createDiscovery(relief, wall, storage);
  assert.equal(first.share, 0);
  first.look(0, 0);
  assert.ok(first.isSeen(0, 0) && first.isSeen(SIGHT - 4, 0) && !first.isSeen(SIGHT + 4, 0));
  first.save();
  const again = createDiscovery(relief, wall, storage);
  assert.equal(again.share, first.share);
  for (let x = -100; x <= 100; x += 10) for (let z = -100; z <= 20; z += 10) again.look(x, z);
  assert.ok(again.share > 0.995, `${again.share}`);
  for (const text of ['x', '80x80:%%%', '1x1:AA==', null]) {
    assert.equal(createDiscovery(relief, wall, { getItem: () => text }).share, 0);
  }
});

test('cada animal en su sitio', () => {
  // Orilla con manglar en x < 0 y una casa en (40, 0).
  const habitat = createHabitat({ shore: (x) => -x, mud: (x) => (x < 0 ? 1 : 0), people: [[40, 0]] });
  assert.equal(habitat.hunterAt(4, 0), 'crocodile');
  assert.equal(habitat.hunterAt(9, 0), null);
  assert.equal(habitat.hunterAt(20, 0), 'shark');
  assert.ok(!habitat.suits('crocodile', 20, 0) && !habitat.suits('shark', 4, 0));
  assert.ok(!habitat.whale(8, 200) && !habitat.whale(30, 0) && habitat.whale(40, 60));
});
