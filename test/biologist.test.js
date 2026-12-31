import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PAY, createTrip } from '../src/biologist/trip.js';
import { createProfile } from '../src/profile/profile.js';
import { createHabitat } from '../src/world/habitat.js';

const memory = (text = null) => ({ text, getItem() { return this.text; }, setItem(_, v) { this.text = v; } });
const tripOf = (profile) => createTrip({ state: profile.guest, save: profile.save });

test('el viaje va en orden, una sola vez, y no se puede saltar pasos', () => {
  const trip = tripOf(createProfile(memory()));
  assert.equal(trip.step, 'offer');
  assert.ok(!trip.board() && !trip.paid() && !trip.finish() && trip.step === 'offer');
  assert.ok(trip.accept() && !trip.accept() && !trip.aboard);
  assert.ok(trip.board() && trip.aboard);
  assert.ok(trip.paid() && !trip.paid() && trip.aboard); // solo se cobra una vez
  assert.ok(trip.finish() && !trip.aboard);
  assert.ok(trip.step === 'done' && !trip.accept() && !trip.goal);
});

test('un guardado que esperaba repetir el viaje lo da por hecho', () => {
  assert.equal(tripOf(createProfile(memory('{"guest":{"step":"rest","rest":90}}'))).step, 'done');
});

test('el viaje se guarda, y un guardado estropeado empieza de nuevo', () => {
  const storage = memory();
  const trip = tripOf(createProfile(storage));
  trip.accept();
  trip.board();
  assert.equal(tripOf(createProfile(storage)).step, 'ride');
  for (const bad of ['{"guest":{"step":"volando"}}', '{"guest":7}', '{}', 'x']) assert.equal(tripOf(createProfile(memory(bad))).step, 'offer');
});

test('el pago del biólogo no gasta el pago doble de los peces', () => {
  const storage = memory();
  const { wallet } = createProfile(storage);
  wallet.addBonus(2);
  wallet.tip(PAY);
  assert.ok(wallet.coins === PAY && wallet.bonus === 2);
  assert.equal(createProfile(storage).wallet.coins, PAY);
});

test('la ballena solo sale alrededor del Banco de la boca', () => {
  const habitat = createHabitat({ shore: () => -14, mud: () => 0, people: [], bank: { x: 0, z: 0 } });
  assert.ok(habitat.whale(10, 10) && !habitat.whale(40, 0));
});

test('cada destino se da solo como par ordenado', () => {
  const trip = tripOf(createProfile(memory()));
  trip.accept();
  assert.equal(trip.goal, 'Recoge al biólogo en (4.3,\u00a05.3)');
  trip.board();
  assert.equal(trip.goal, 'Lleva al biólogo a (2,\u00a05)');
  trip.paid();
  assert.equal(trip.goal, 'Deja al biólogo en (4.3,\u00a05.3)');
});
