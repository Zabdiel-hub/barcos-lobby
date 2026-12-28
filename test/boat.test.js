import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOAT, FIXED_DT } from '../src/config.js';
import { createBoat, forwardSpeed, stepBoat } from '../src/boat.js';
import { forEachWall } from '../src/lobby.js';

const OPEN = { shape: 'square', size: 1e6 };
const LOBBIES = [{ shape: 'square', size: 20 }, { shape: 'circle', size: 20 }];

function run(boat, input, seconds, lobby = OPEN) {
  const full = { throttle: 0, steer: 0, brake: false, ...input };
  for (let i = 0; i < Math.round(seconds / FIXED_DT); i++) stepBoat(boat, full, lobby, FIXED_DT);
  return boat;
}

function hullOverflow(b, lobby) {
  let worst = 0;
  const l = BOAT.length / 2;
  const w = BOAT.beam / 2;
  for (const [f, r] of [[l, 0], [l * 0.4, w], [l * 0.4, -w], [-l, w], [-l, -w]]) {
    const x = b.x - Math.sin(b.heading) * f + Math.cos(b.heading) * r;
    const z = b.z - Math.cos(b.heading) * f - Math.sin(b.heading) * r;
    forEachWall(lobby, x, z, (d) => { worst = Math.max(worst, -d); });
  }
  return worst;
}

test('acelera hacia proa hasta una velocidad punta estable', () => {
  const b = run(createBoat(), { throttle: 1 }, 10);
  assert.ok(b.z < 0);
  assert.ok(Math.abs(forwardSpeed(b) - 4.5) < 0.1, `${forwardSpeed(b)}`);
});

test('marcha atrás es más lenta', () => {
  const v = forwardSpeed(run(createBoat(), { throttle: -1 }, 10));
  assert.ok(v < -2 && v > -3, `${v}`);
});

test('conserva inercia al soltar y el freno detiene mucho antes', () => {
  const coast = forwardSpeed(run(run(createBoat(), { throttle: 1 }, 6), {}, 1));
  const brake = forwardSpeed(run(run(createBoat(), { throttle: 1 }, 6), { brake: true }, 1));
  assert.ok(coast > 2, `inercia ${coast}`);
  assert.ok(brake < 0.2, `freno ${brake}`);
});

test('parado no gira; en marcha A gira a babor; marcha atrás se invierte', () => {
  assert.equal(run(createBoat(), { steer: 1 }, 2).heading, 0);
  assert.ok(run(createBoat(), { throttle: 1, steer: 1 }, 2).heading > 0.5);
  assert.ok(run(createBoat(), { throttle: -1, steer: 1 }, 3).heading < -0.5);
});

test('el freno también corta el giro', () => {
  const b = run(createBoat(), { throttle: 1, steer: 1 }, 3);
  const before = b.omega;
  run(b, { brake: true, steer: 1 }, 0.5);
  assert.ok(b.omega < before * 0.3, `${before} -> ${b.omega}`);
});

for (const lobby of LOBBIES) {
  test(`${lobby.shape}: el casco nunca sale con controles aleatorios`, () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const b = createBoat();
    for (let i = 0; i < 600; i++) {
      const input = {
        throttle: rnd() < 0.75 ? 1 : -1,
        steer: Math.floor(rnd() * 3) - 1,
        brake: rnd() < 0.05,
      };
      for (let k = 0; k < 120; k++) {
        stepBoat(b, input, lobby, FIXED_DT);
        const out = hullOverflow(b, lobby);
        assert.ok(out < 0.02, `fuera ${out} m`);
        assert.ok(Math.hypot(b.vx, b.vz) < 7 && Math.abs(b.omega) < 8, 'velocidad disparada');
      }
    }
  });

  test(`${lobby.shape}: contra la pared se puede salir girando o marcha atrás`, () => {
    const stuck = run(createBoat(), { throttle: 1 }, 8, lobby);
    assert.ok(Math.abs(forwardSpeed(stuck)) < 0.2, 'debería estar apoyado y sin temblar');
    const turned = run({ ...stuck }, { throttle: 1, steer: 1 }, 4, lobby);
    assert.ok(turned.heading > 0.8, `heading ${turned.heading}`);
    const backed = run({ ...stuck }, { throttle: -1 }, 3, lobby);
    assert.ok(backed.z > stuck.z + 3);
  });
}
