import test from 'node:test';
import assert from 'node:assert/strict';
import { RELEASE, SHOW, holdFor, holdState, takeTime } from '../src/together/carry.js';
import { WALK, walkHalf } from '../src/together/deck.js';
import { createHelm } from '../src/together/helm.js';
import { createSelf } from '../src/together/self.js';
import { ROLE, SIZE, STAGE, createHull, createStream, pack, valid } from '../src/together/wire.js';

const run = (me, seconds, want = { x: 0, z: 0 }, others = []) => { for (let t = 0; t < seconds; t += 1 / 60) me.update(1 / 60, want, others, null); };

test('timón: solo lo lleva el primero que lo pide', () => {
  const helm = createHelm();
  assert.ok(helm.ask('a', true));
  helm.ask('b', true);
  assert.equal(helm.driver, 'a');
  helm.ask('b', false); // quien no lo lleva no puede soltarlo
  assert.equal(helm.driver, 'a');
  helm.left('a');
  assert.equal(helm.driver, null);
  helm.ask('b', true);
  assert.equal(helm.driver, 'b');
});

test('nadie se sale de la cubierta ande hacia donde ande', () => {
  for (let i = 0; i < 16; i++) {
    const me = createSelf();
    me.place(i % 4);
    run(me, 4, { x: Math.cos(i * 0.4), z: Math.sin(i * 0.4) });
    assert.ok(Math.abs(me.x) <= walkHalf(me.z) + 1e-6, `x ${me.x}`);
    assert.ok(me.z >= WALK.front - 1e-6 && me.z <= WALK.back + 1e-6, `z ${me.z}`);
  }
});

test('los cuatro empiezan separados', () => {
  const all = [0, 1, 2, 3].map((i) => { const me = createSelf(); me.place(i); return me; });
  for (const a of all) for (const b of all) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.1);
});

test('agarrar, mostrar, llevar y soltar', () => {
  const me = createSelf();
  me.place(0);
  const fish = { species: 1, length: 0.7, serial: 1 };
  assert.ok(!me.grab(fish)); // sin caña no hay pez
  me.fishing(1);
  run(me, 2);
  assert.ok(me.grab(fish));
  assert.ok(!me.grab(fish)); // no se duplica
  run(me, takeTime(0.7) + 0.1);
  assert.equal(me.stage, STAGE.show);
  assert.ok(!me.drive() && !me.fishing()); // con el pez ni maneja ni pesca
  run(me, SHOW + 0.1);
  assert.equal(me.stage, STAGE.carry);
  assert.equal(me.dropSide, 1);
  run(me, 1, { x: -0.5, z: 0 });
  me.x = 0;
  assert.equal(me.dropSide, 0); // lejos de la orilla no se puede
  assert.ok(!me.drop());
  run(me, 2, { x: 1, z: 0 });
  assert.ok(me.drop());
  assert.ok(!me.drop());
  run(me, RELEASE.end + 0.1);
  assert.equal(me.role, ROLE.walk);
  assert.equal(me.fish, null);
});

test('las manos se separan más en un pez más grande, y acaban de pie', () => {
  const gap = (id, l) => { const [a, b] = holdFor(id, l).hands; return a.x - b.x; };
  assert.ok(gap('snapper', 0.4) < gap('snapper', 0.8));
  assert.ok(gap('blueMarlin', 3.3) < 0.95);
  const end = holdState(STAGE.release, RELEASE.end, 1);
  assert.ok(end.done && end.low < 0.01 && end.kneel < 0.01);
});

test('el estado viaja entero y lo inválido se rechaza', () => {
  const values = pack({ t: 1, x: 0.1, z: 0.2, yaw: 1, role: ROLE.fish, species: 3, length: 1.2, serial: 4, phase: 2 }, new Float32Array(SIZE));
  assert.ok(valid(values));
  values[1] = NaN;
  assert.ok(!valid(values));
  assert.ok(!valid(new Float32Array(3)));
});

test('quien no maneja sigue al bote sin saltos', () => {
  const stream = createStream();
  const hull = createHull();
  const boat = { x: 0, z: 0, heading: 0, vx: 0, vz: 0, omega: 0, rudder: 0 };
  let last = 0;
  let jump = 0;
  for (let i = 0; i < 240; i++) {
    const t = i / 60;
    if (i % 4 === 0) stream.push(pack({ t, species: -1, bz: -3 * t, speed: 3 }, new Float32Array(SIZE)), t + 0.03);
    const s = stream.at(t + 0.03);
    if (!s) continue;
    hull.follow('a', s, boat, 1 / 60);
    if (i > 60) jump = Math.max(jump, Math.abs(boat.z - last));
    last = boat.z;
  }
  assert.ok(jump < 0.12, `salto ${jump}`);
  assert.ok(Math.abs(boat.z + 12) < 1.2, `z ${boat.z}`);
});
