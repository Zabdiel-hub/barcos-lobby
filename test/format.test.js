import assert from 'node:assert/strict';
import { test } from 'node:test';
import { division } from '../src/chart/plane.js';
import { colones, kilos, number, pair } from '../src/format.js';

test('punto decimal siempre, sin miles ni ceros sobrantes', () => {
  assert.equal(number(6.5), '6.5');
  assert.equal(number(7, 1, 1), '7.0');
  assert.equal(number(1234567.25, 2), '1234567.25');
  assert.equal(number(100), '100');
  assert.equal(number(0.1 + 0.2), '0.3');
  assert.equal(number(-0.01, 1, 1), '0.0');
  assert.equal(number(-2.4, 1, 1), '-2.4');
  assert.equal(kilos(4.26), '4.3');
  assert.equal(kilos(120.4), '120');
  assert.equal(pair([3, 6.5]), '(3,\u00a06.5)');
});

test('los colones van sin punto ni coma, con espacio desde cinco cifras', () => {
  assert.equal(colones(0), '₡0');
  assert.equal(colones(700), '₡700');
  assert.equal(colones(3850), '₡3850');
  assert.equal(colones(15000).replace(/\s/g, ' '), '₡15 000');
  assert.equal(colones(1234567).replace(/\s/g, ' '), '₡1 234 567');
});

test('ningún eje lleva coma, a ningún zoom', () => {
  for (let perKm = 5; perKm < 7000; perKm *= 1.3) {
    const { step, decimals } = division(perKm, 58);
    for (let i = 0; i < 40; i++) {
      const text = number(i * step, decimals, decimals);
      assert.ok(!text.includes(',') && Math.abs(Number(text) - i * step) < 1e-9, text);
    }
  }
});
