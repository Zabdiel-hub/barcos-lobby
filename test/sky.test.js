import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY } from '../src/visual/settings.js';
import { createSharedUniforms } from '../src/visual/shared.js';
import { createSky } from '../src/visual/sky.js';

function seeded(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function create(random) {
  const shared = createSharedUniforms(null, { shape: 'square', size: 20 });
  return { shared, sky: createSky(shared, random) };
}
const flat = (shared) => ['uSun', 'uSunColor', 'uSkyHigh', 'uSkyHaze', 'uSkyGlow', 'uAmbient', 'uWaterLight', 'uSkyTune']
  .flatMap((name) => shared[name].value.toArray());

test('el día dura cinco minutos y empieza con luz', () => {
  const { shared, sky } = create(() => 0.99);
  const start = sky.time;
  assert.equal(DAY.length, 300);
  assert.ok(shared.uSunColor.value.r > 0.5);
  for (let i = 0; i < 300 * 10; i++) sky.update(0.1);
  assert.ok(Math.abs(sky.time - start) < 0.001, `hora ${sky.time}`);
});

test('la luz cambia sin saltos y nunca se queda a oscuras del todo', () => {
  const { shared, sky } = create(() => 0); // con lluvia
  let before = flat(shared);
  for (let i = 0; i < 300 * 30; i++) {
    const { x, y, z } = shared.uSun.value;
    const lit = Math.max(...shared.uSunColor.value.toArray());
    sky.update(1 / 30);
    const now = flat(shared);
    now.slice(3).forEach((v, k) => {
      assert.ok(Number.isFinite(v) && v >= 0);
      assert.ok(Math.abs(v - before[k + 3]) < 0.02, `salto de ${Math.abs(v - before[k + 3])} (${k + 3}) en ${sky.time}`);
    });
    // El relevo de sol a luna solo puede ocurrir sin luz.
    const turn = shared.uSun.value.x * x + shared.uSun.value.y * y + shared.uSun.value.z * z;
    assert.ok(turn > 0.999 || lit < 0.05, `la luz salta en ${sky.time}`);
    assert.ok(shared.uAmbient.value.g * shared.uSkyTune.value.z > 0.07);
    before = now;
  }
});

test('llueve en la proporción de tardes prevista, y nunca fuera de la tarde', () => {
  const { shared, sky } = create(seeded(7));
  let days = 0;
  let wet = false;
  let rainy = 0;
  let last = sky.time;
  while (days < 3000) {
    sky.update(DAY.length / 100);
    if (sky.time < last) {
      days++;
      rainy += wet;
      wet = false;
    }
    last = sky.time;
    if (shared.uWeather.value.x > 0) {
      wet = true;
      assert.ok(sky.time > DAY.afternoon && sky.time < DAY.sun[1], `lluvia a las ${sky.time}`);
    }
  }
  const share = rainy / days;
  assert.ok(Math.abs(share - DAY.rainChance) < 0.03, `llovió el ${(share * 100).toFixed(1)} %`);
});
