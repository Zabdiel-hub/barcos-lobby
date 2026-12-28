import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRIVE_LOOK, createLook } from '../src/look.js';
import { SPECIES } from '../src/fishing/species.js';
import { createProfile } from '../src/profile/profile.js';
import { createSchedule } from '../src/wildlife/schedule.js';

const memoryStorage = (text = null) => ({ text, getItem() { return this.text; }, setItem(_, v) { this.text = v; } });
const fish = (i, weight = 2) => ({ species: SPECIES[i], weight, length: 0.5 });

test('cada especie nueva es un logro y se conserva al volver a entrar', () => {
  const storage = memoryStorage();
  const profile = createProfile(storage);
  assert.ok(profile.record(fish(0)).first);
  const again = profile.record(fish(0, 3));
  assert.ok(!again.first && again.record);
  assert.ok(!profile.record(fish(0, 1)).record);
  assert.equal(profile.record(fish(1)).caught, 2);
  const later = createProfile(storage);
  assert.equal(later.caught, 2);
  assert.equal(later.fish, 4);
  assert.equal(later.get(SPECIES[0].id).weight, 3);
});

test('un guardado estropeado o prohibido no impide jugar', () => {
  for (const text of ['{', 'null', '[]', '{"species":{"x":1}}', `{"species":{"${SPECIES[0].id}":{"count":"a"}}}`]) assert.equal(createProfile(memoryStorage(text)).caught, 0);
  assert.equal(createProfile(null).record(fish(0)).caught, 1);
});

test('el depredador sale cada 3 a 5 noches, se turna, y la ballena casi todos los días', () => {
  const data = {};
  const next = createSchedule({ get: (k, d) => data[k] ?? d, set: (k, v) => { data[k] = v; } });
  const nights = [];
  let whales = 0;
  for (let day = 0; day < 600; day++) for (let t = 0; t < 1; t += 0.002) {
    const kind = next(t, false);
    if (kind === 'whale') {
      whales++;
      assert.ok(t > 0.1 && t < 0.5);
    } else if (kind) {
      assert.ok(t > 0.68 && t < 0.82);
      nights.push([day, kind]);
    }
  }
  assert.equal(nights[0][0], 1);
  for (let i = 1; i < nights.length; i++) {
    const gap = nights[i][0] - nights[i - 1][0];
    assert.ok(gap >= 3 && gap <= 5, `${gap} noches`);
    assert.ok(nights[i][1] !== nights[i - 1][1]);
  }
  assert.ok(whales > 600 && whales < 960, `${whales} ballenas`);
});

test('la vista se queda donde se deja con el barco parado y vuelve sola al navegar', () => {
  const look = createLook();
  const run = (seconds, speed) => { for (let i = 0; i < seconds * 60; i++) look.update(1 / 60, speed); };
  look.held = true;
  look.drag(-1.2, 5);
  run(4, 3); // sin soltar no vuelve
  assert.ok(Math.abs(look.yaw - 1.2 * DRIVE_LOOK.turn) < 0.01 && look.pitch <= DRIVE_LOOK.high);
  look.held = false;
  run(10, 0);
  assert.ok(look.yaw > 4, 'parado se queda');
  let largest = 0;
  for (let i = 0; i < 600; i++) {
    look.update(1 / 60, 3);
    if (i > 200) largest = Math.max(largest, Math.abs(look.yaw));
  }
  assert.ok(largest < Math.PI, 'vuelve por el lado corto');
  assert.ok(Math.abs(look.yaw) < 0.01 && Math.abs(look.pitch) < 0.01);
});
