import test from 'node:test';
import assert from 'node:assert/strict';
import { MIN_SCALE, createScaler } from '../src/visual/scaler.js';

/** Equipo cuyo fotograma cuesta base + area * escala², con la pantalla a 60 Hz. */
function play(scaler, seconds, base, area) {
  for (let t = 0; t < seconds;) {
    const dt = Math.max(1 / 60, base + area * scaler.scale ** 2);
    scaler.sample(dt);
    t += dt;
  }
}

test('baja la resolución si no llega a 60 FPS y no pasa del mínimo', () => {
  const s = createScaler(() => {});
  s.reset(1);
  play(s, 20, 0.004, 0.02);
  assert.ok(s.scale < 0.9 && s.scale >= MIN_SCALE);
  s.reset(1);
  play(s, 20, 0.02, 0.03);
  assert.equal(s.scale, MIN_SCALE);
});

test('recupera toda la resolución cuando el equipo vuelve a ir sobrado', () => {
  const s = createScaler(() => {});
  s.reset(MIN_SCALE);
  play(s, 90, 0.002, 0.01);
  assert.equal(s.scale, 1);
});

test('si no puede subir, no insiste cada poco', () => {
  let changes = 0;
  const s = createScaler(() => { changes++; });
  s.reset(0.8);
  play(s, 300, 0.004, 0.0195);
  assert.ok(changes <= 12, `${changes} cambios`);
  assert.ok(s.scale > 0.7 && s.scale < 0.9);
});

test('si bajar no da fluidez, conserva la nitidez', () => {
  let changes = 0;
  const s = createScaler(() => { changes++; });
  s.reset(1);
  play(s, 300, 0.03, 0.001);
  assert.equal(s.scale, 1);
  assert.ok(changes <= 6, `${changes} cambios`);
});
