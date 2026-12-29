import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createProfile } from '../src/profile/profile.js';
import { SPECIES } from '../src/fishing/species.js';
import { TOTAL, createRace } from '../src/party/race.js';
import { createTrack, nudge } from '../src/party/track.js';
import { loudness } from '../src/party/voice.js';

test('gana quien consigue antes todas las especies, y repetir no cuenta', () => {
  const race = createRace();
  assert.ok(!race.record('a', SPECIES[0].id, 1)); // aún no ha empezado
  race.start('todas', ['a', 'b']);
  assert.ok(race.record('b', SPECIES[0].id, 5) && !race.record('b', SPECIES[0].id, 6));
  assert.ok(!race.record('b', 'inventado', 7) && !race.record('b', SPECIES[1].id, NaN));
  SPECIES.forEach((s, i) => race.record('a', s.id, 10 + i));
  assert.equal(race.state, 'done');
  assert.deepEqual(race.ranking().map((r) => [r.id, r.count]), [['a', TOTAL], ['b', 1]]);
  assert.ok(!race.record('b', SPECIES[1].id, 99)); // ya terminó
});

test('con tiempo gana quien tenga más; en empate, quien llegó antes', () => {
  const race = createRace();
  race.start('diez', ['a', 'b', 'c']);
  race.record('a', SPECIES[0].id, 40);
  race.record('b', SPECIES[3].id, 20);
  assert.ok(!race.check(599) && race.check(600));
  assert.deepEqual(race.ranking().map((r) => r.id), ['b', 'a', 'c']);
});

test('quien entra tarde recibe el marcador; datos raros no lo rompen', () => {
  const race = createRace();
  race.start('todas', ['a']);
  race.record('a', SPECIES[2].id, 9);
  const late = createRace();
  late.start('todas', ['z']);
  late.restore(race.snapshot());
  late.restore([null, 7, ['x'], ['y', 'no'], ['w', ['falsa'], 3]].filter(Array.isArray));
  late.restore('nada');
  assert.equal(late.count('a'), 1);
  assert.equal(late.count('w'), 0);
  late.join('tarde');
  assert.ok(late.ranking().some((r) => r.id === 'tarde'));
  late.restore([['a', SPECIES.map((s) => s.id), 30]]); // ganó mientras se conectaba
  assert.equal(late.state, 'done');
});

test('en carrera pican más las especies que faltan', () => {
  const race = createRace();
  race.start('todas', ['a']);
  const list = [{ id: SPECIES[0].id, weight: 1 }, { id: SPECIES[1].id, weight: 0.05 }];
  race.record('a', SPECIES[0].id, 1);
  const [had, missing] = race.favour('a', list);
  assert.ok(missing.weight > had.weight * 2);
  assert.equal(list[1].weight, 0.05); // la zona original no cambia
});

test('el barco ajeno se mueve suave aunque la red llegue a golpes o desordenada', () => {
  const track = createTrack();
  assert.equal(track.at(0), null);
  let before = null;
  for (let f = 0; f < 240; f++) {
    const now = f / 60;
    if (f % 4 === 0) track.push([now, 3 * now, 0, 0, 0, 0, 0, 0], now + 0.05 + (f % 8 ? 0.04 : 0));
    if (f % 40 === 0) track.push([now - 0.5, 99, 99, 0, 0, 0, 0, 0], now);
    const p = track.at(now + 0.09);
    if (before !== null && f > 30) assert.ok(p.x - before > 0.02 && p.x - before < 0.09, `${f}: ${p.x - before}`);
    before = p.x;
  }
  track.push([9, NaN, 0, 0, 0, 0, 0, 0], 9);
  track.push([9, 1e9, 0, 0, 0, 0, 0, 0], 9);
  assert.ok(Math.abs(track.at(9).x) < 20);
});

test('dos cascos que se tocan se separan sin salir disparados', () => {
  const a = { x: 0, z: 0, vx: 0, vz: 0, heading: 0 };
  const b = { x: 0.3, z: 0, vx: -2, vz: 0, heading: 0 };
  for (let i = 0; i < 240; i++) {
    nudge(a, { ...b });
    nudge(b, { ...a });
    for (const o of [a, b]) { o.x += o.vx / 60; o.vx *= 0.97; }
  }
  assert.ok(b.x - a.x >= 0.74 && b.x - a.x < 1.5 && Math.abs(a.x) < 3);
});

test('la voz se oye de cerca y se apaga con la distancia', () => {
  assert.equal(loudness(0), 1);
  assert.ok(loudness(10) > loudness(25) && loudness(25) > 0);
  assert.equal(loudness(45), 0);
  assert.equal(loudness(Infinity), 0);
});

test('el personaje y la ficha se guardan; uno desconocido vuelve al de siempre', () => {
  const memory = { text: null, getItem() { return this.text; }, setItem(_, v) { this.text = v; } };
  const profile = createProfile(memory);
  profile.captain = 'emma';
  profile.win();
  profile.record({ species: SPECIES[4], weight: 3, length: 0.5 }, 1);
  const again = createProfile(memory).card();
  assert.deepEqual([again.captain, again.wins, again.species, again.best], ['emma', 1, 1, SPECIES[4].id]);
  profile.captain = 'constructor';
  assert.equal(createProfile(memory).captain, 'santiago');
});
