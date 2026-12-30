import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBoat, stepBoat } from '../src/boat.js';
import { createPlane, division, kilometres } from '../src/chart/plane.js';
import { FIXED_DT } from '../src/config.js';
import { BURN, burned } from '../src/economy/prices.js';
import { OPEN_WATER } from '../src/world/area.js';

const scale = 0.045;
const plane = createPlane({ scale, bounds: { x: -153, z: -110.25, width: 394.7625, depth: 382.3875 } });
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

/** Navega con el acelerador dado hasta recorrer `km`. Devuelve trayectoria, barco y segundos. */
function sail(km, throttle, steer = 0) {
  const boat = createBoat();
  let units = 0;
  let time = 0;
  while (kilometres(units, scale) < km && time < 4000) {
    const { x, z } = boat;
    stepBoat(boat, { throttle, steer, brake: false }, OPEN_WATER, FIXED_DT);
    units += Math.hypot(boat.x - x, boat.z - z);
    time += FIXED_DT;
  }
  return { km: kilometres(units, scale), boat, time };
}

test('el origen está al suroeste, X va al este e Y al norte, con la misma escala', () => {
  assert.deepEqual(plane.fromWorld(-153, -110.25 + 382.3875), [0, 0]);
  const [x, y] = plane.fromWorld(0, 0);
  near(plane.fromWorld(45, 0)[0] - x, 1);
  near(plane.fromWorld(0, -45)[1] - y, 1);
  const [wx, wz] = plane.toWorld(plane.fromWorld(12.34, -56.78));
  near(wx, 12.34);
  near(wz, -56.78);
  near(plane.distance([1, 1], [4, 5]), 5);
});

test('las divisiones son redondas, no se enciman y se afinan al acercar', () => {
  let last = Infinity;
  for (let perKm = 5; perKm < 7000; perKm *= 1.07) {
    const { step, decimals, minor } = division(perKm, 58);
    assert.ok(step * perKm >= 57.9 && step * perKm < 150, `${perKm}: ${step}`);
    assert.ok([1, 2, 5].includes(Number(step.toExponential()[0])) && step <= last);
    assert.equal(Number(step.toFixed(decimals)), step);
    assert.ok([4, 5].includes(minor));
    last = step;
  }
  assert.equal(last, 0.01);
});

test('un recorrido recto mide lo mismo que la distancia entre sus coordenadas', () => {
  const { km, boat } = sail(3, 1);
  near(km, plane.distance(plane.fromWorld(0, 0), plane.fromWorld(boat.x, boat.z)), 1e-9);
});

test('la misma distancia gasta lo mismo despacio, deprisa o dando curvas; parado no gasta', () => {
  const [fast, slow, back, curve] = [sail(3, 1), sail(3, 0.2), sail(3, -1), sail(3, 1, 0.4)];
  assert.ok(slow.time > fast.time * 2);
  const step = kilometres(5 * FIXED_DT, scale); // lo que se pasa del final en un paso
  for (const s of [fast, slow, back, curve]) near(burned(s.km), 3 * BURN, step * BURN);
  assert.ok(plane.distance(plane.fromWorld(0, 0), plane.fromWorld(curve.boat.x, curve.boat.z)) < 1);
  assert.equal(burned(0), 0);
});
