import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ISLAND, PICKUP, createTrip, fare, isFare, oneWay } from '../src/film/trip.js';

test('el precio sale de las coordenadas, la gasolina y el traslado', () => {
  assert.deepEqual([PICKUP, ISLAND], [[2.68, 6.42], [5.6, 2.35]]);
  assert.equal(oneWay(), 5);
  assert.equal(fare(), 15600); // 10 km · 0.8 l · ₡700 + 10 km · ₡1000
});

test('sin redondear la distancia también se acierta; con un error de cuenta, no', () => {
  for (const ok of [15600, 15628, 15631]) assert.equal(isFare(ok), true, String(ok));
  for (const bad of [7800, 10000, 5600, 15500, 15700, 31200]) assert.equal(isFare(bad), false, String(bad));
});

test('los pasos van en orden', () => {
  const state = {};
  const trip = createTrip({ state, save() {} });
  assert.equal(trip.step, 'offer');
  assert.equal(trip.shot(), false);
  trip.accept();
  assert.equal(trip.answer(15600), false);
  trip.explained();
  assert.equal(trip.answer(100), false);
  assert.equal(trip.answer(15600), true);
  assert.equal(trip.aboard, true);
  trip.shot();
  assert.equal(trip.step, 'home');
  trip.finish();
  assert.equal(state.step, 'done');
  assert.equal(trip.active, false);
});
