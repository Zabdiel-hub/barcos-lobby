import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FishingSystem } from '../src/fishing/FishingSystem.js';

const DT = 1 / 120;
const TIP = { x: 0, y: 0.8, z: -1 };

function seeded(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function create(seed) {
  const events = [];
  const system = new FishingSystem({
    water: () => 0,
    inside: (x, z, margin) => Math.max(Math.abs(x), Math.abs(z)) < 10 + margin,
    emit: (name) => events.push(name),
    random: seeded(seed),
  });
  system.begin(TIP);
  return { system, events };
}

/** Lanza, espera la picada y aprieta: el pez queda enganchado y el botón, suelto. */
function hookFish(system, power = 0.8) {
  system.press();
  for (let t = 0; t < power * 1.1; t += DT) system.update(DT, TIP);
  system.release({ x: 0, z: -1 });
  for (let t = 0; t < 15 && system.phase !== 'hooked'; t += DT) {
    if (system.phase === 'bite' && !system.held) system.press();
    system.update(DT, TIP);
  }
  system.release({ x: 0, z: -1 });
}

test('más carga lanza más lejos y el señuelo cae en el agua', () => {
  const reach = [0.2, 1].map((power) => {
    const { system } = create(5);
    system.press();
    for (let t = 0; t < power * 1.1; t += DT) system.update(DT, TIP);
    system.release({ x: 0, z: -1 });
    let top = 0;
    while (system.phase !== 'wait') {
      system.update(DT, TIP);
      top = Math.max(top, system.lure.y);
      assert.ok(system.clock < 5, 'el señuelo no cae');
    }
    assert.ok(top > 1, `arco demasiado plano: ${top}`);
    return Math.hypot(system.lure.x - TIP.x, system.lure.z - TIP.z);
  });
  assert.ok(reach[1] > reach[0] + 2, reach.join());
});

test('mantener el clic siempre acaba rompiendo el sedal', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { system, events } = create(seed);
    hookFish(system);
    system.press();
    let t = 0;
    for (; t < 30 && system.phase === 'hooked'; t += DT) system.update(DT, TIP);
    assert.equal(events.includes('snap'), true, `semilla ${seed}: ${system.phase}`);
    assert.ok(t > 0.7, `se rompe sin dar tiempo a reaccionar: ${t}`);
  }
});

test('si no se aprieta tras la picada, el pez rompe la cuerda y se va', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const whys = [];
    const system = new FishingSystem({ water: () => 0, inside: () => true, emit: (name, data) => name === 'snap' && whys.push(data.why), random: seeded(seed) });
    system.begin(TIP);
    system.press();
    for (let t = 0; t < 0.9; t += DT) system.update(DT, TIP);
    system.release({ x: 0, z: -1 });
    for (let t = 0; t < 15 && system.phase !== 'bite'; t += DT) system.update(DT, TIP);
    let t = 0;
    for (; t < 3 && system.phase === 'bite'; t += DT) system.update(DT, TIP);
    assert.deepEqual(whys, ['late']);
    assert.ok(t > 0.85 && t < 1.8, `da ${t} s para reaccionar`);
  }
});

test('si se deja de recoger en plena pelea, el pez se lleva el sedal', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { system, events } = create(seed);
    hookFish(system);
    let t = 0;
    for (; t < 12 && system.phase === 'hooked'; t += DT) system.update(DT, TIP);
    assert.ok(events.includes('snap') && t > 2.4 && t < 8, `semilla ${seed}: ${t} s`);
  }
});

test('cediendo a tiempo se captura el pez', () => {
  let landed = 0;
  let longest = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const { system, events } = create(seed);
    hookFish(system);
    let t = 0;
    let late = 0; // el jugador reacciona 0,25 s tarde
    for (; t < 120 && system.phase === 'hooked'; t += DT) {
      const want = system.held ? system.tension < 0.7 : system.tension < 0.4;
      late = want === system.held ? 0 : late + DT;
      if (late > 0.25) {
        if (want) system.press();
        else system.release({ x: 0, z: -1 });
        late = 0;
      }
      system.update(DT, TIP);
    }
    if (events.includes('landed')) landed++;
    longest = Math.max(longest, t);
  }
  assert.ok(landed >= 16, `solo ${landed}/20`);
  assert.ok(longest < 90, `pelea demasiado larga: ${longest}`);
});

test('el pez esprinta rápido, cambia de rumbo, hace pausas y no se sale', () => {
  const { system } = create(3);
  hookFish(system);
  const modes = new Set();
  let top = 0;
  let turns = 0;
  let side = system.fish.side;
  for (let t = 0; t < 40; t += DT) {
    system.idle = 0; // aquí solo se mira cómo nada
    system.update(DT, TIP);
    if (system.phase !== 'hooked') break;
    const { fish } = system;
    modes.add(fish.mode);
    top = Math.max(top, Math.hypot(fish.vx, fish.vz));
    if (fish.side !== side) turns++;
    side = fish.side;
    assert.ok(Math.max(Math.abs(fish.x), Math.abs(fish.z)) < 15.5, 'fuera del agua');
  }
  assert.ok(modes.has('sprint') && modes.has('pause'));
  assert.ok(top > 2.5, `velocidad ${top}`);
  assert.ok(turns >= 4, `quiebros ${turns}`);
});

test('el sedal queda recto con tensión y con comba cuando cede', () => {
  const sag = (slack, taut) => {
    const { system } = create(1);
    const end = { x: 0, y: 0, z: -7 };
    for (let i = 0; i < 360; i++) system.line.step(DT, TIP, end, { slack, taut });
    const p = system.line.positions;
    const m = 15 * 3;
    const t = 15 / 29;
    return Math.abs(p[m + 1] - (TIP.y + (end.y - TIP.y) * t));
  };
  assert.ok(sag(0, 1) < 0.02, `tenso: ${sag(0, 1)}`);
  assert.ok(sag(0.05, 0) > 0.15, `flojo: ${sag(0.05, 0)}`);
});

test('el pez sale del agua sin saltos, lo suelta y vuelve a dejar lanzar', () => {
  for (const [name, length] of [['pequeño', 0.35], ['mediano', 0.9], ['enorme', 3]]) {
    const { system } = create(7);
    hookFish(system);
    system.catch = { ...system.catch, length };
    system.fish.x = TIP.x;
    system.fish.z = TIP.z - 1.1; // ya junto al barco
    system.update(DT, TIP);
    assert.equal(system.phase, 'landed', name);
    let last = { ...system.lure };
    let top = 0;
    let t = 0;
    for (; t < 20 && system.phase === 'landed'; t += DT) {
      system.update(DT, TIP);
      const { landing } = system;
      const p = landing.hooked ? system.lure : landing.mouth;
      const speed = Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) / DT;
      assert.ok(speed < 4, `${name}: ${landing.stage} a ${speed} m/s`);
      top = Math.max(top, p.y);
      last = { ...p };
    }
    assert.equal(system.phase, 'ready', name);
    assert.ok(t > 6, `demasiado rápido: ${t}`);
    assert.ok(length > 1.3 ? top < 0.2 : top > 0.6, `${name} sube hasta ${top}`);
  }
});

test('un clic mientras se enseña el pez lo devuelve antes al mar', () => {
  const { system } = create(7);
  hookFish(system);
  system.fish.x = TIP.x;
  system.fish.z = TIP.z - 1.1;
  let t = 0;
  for (; t < 20 && system.phase !== 'ready'; t += DT) {
    system.update(DT, TIP);
    if (system.landing.stage === 'hold' && system.landing.clock > 1 && !system.held) system.press();
    const { x, y, z } = system.lure;
    assert.ok(Number.isFinite(x + y + z + system.fish.heading), `valor imposible en ${system.landing.stage}`);
  }
  assert.ok(t < 8, `tarda ${t} s`);
});

test('con un depredador cerca no pica nada, se comen la carnada y se pierde el pez', () => {
  for (let seed = 1; seed <= 12; seed++) {
    let predator = 'shark';
    const events = [];
    const system = new FishingSystem({ water: () => 0, inside: () => true, emit: (name) => events.push(name), random: seeded(seed), predator: () => predator });
    const cast = () => {
      system.press();
      for (let t = 0; t < 0.9; t += DT) system.update(DT, TIP);
      system.release({ x: 0, z: -1 });
    };
    system.begin(TIP);
    cast();
    for (let t = 0; t < 14; t += DT) system.update(DT, TIP);
    assert.ok(events.includes('stolen') && !events.includes('bite'), events.join());
    assert.equal(system.phase, 'ready');

    predator = null; // se fue: vuelve a picar
    hookFish(system);
    assert.equal(system.phase, 'hooked');
    events.length = 0;
    predator = 'crocodile';
    for (let t = 0; t < 6; t += DT) {
      system.idle = 0;
      system.update(DT, TIP);
    }
    assert.ok(events.includes('stolen') && !events.includes('landed'), events.join());
  }
});
