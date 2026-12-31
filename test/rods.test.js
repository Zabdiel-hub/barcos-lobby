import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RARITY } from '../src/economy/rarity.js';
import { FishingSystem } from '../src/fishing/FishingSystem.js';
import { SPECIES } from '../src/fishing/species.js';
import { createProfile } from '../src/profile/profile.js';
import { createTrialStorage } from '../src/profile/trial.js';
import { SKIN_LIST } from '../src/skins/list.js';
import { effectsOf } from '../src/rods/effects.js';
import { ROD_LIST, rodId } from '../src/rods/list.js';
import { LOOKS } from '../src/rods/looks.js';

const memory = (text = null) => ({ text, getItem() { return this.text; }, setItem(_, v) { this.text = v; } });
const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const DT = 1 / 120;
const TIP = { x: 0, y: 0.8, z: -1 };
const species = (id) => SPECIES.find((s) => s.id === id);

/** Lanza con toda la fuerza y espera la picada. */
function bite(id, { seed = 5, fish = 'crevalle', ...more } = {}) {
  const log = [];
  const system = new FishingSystem({ water: () => 0, inside: () => true, random: seeded(seed), speciesAt: () => [species(fish)], emit: (name, data) => log.push([name, data]), ...more });
  system.rod = effectsOf(id);
  system.begin(TIP);
  system.press();
  for (let t = 0; t < 1.3; t += DT) system.update(DT, TIP);
  system.release({ x: 0, z: -1 });
  while (['swing', 'flight'].includes(system.phase)) system.update(DT, TIP);
  const far = Math.hypot(system.lure.x - TIP.x, system.lure.z - TIP.z);
  const wait = system.biteIn;
  while (system.phase === 'wait') system.update(DT, TIP);
  return { system, log, far, wait };
}
/** s que aguanta con el botón apretado todo el rato. */
function hold(id, fish) {
  const { system, log } = bite(id, { fish });
  system.press();
  let t = 0;
  for (; t < 60 && !['broken', 'landed'].includes(system.phase); t += DT) system.update(DT, TIP);
  return { t, log };
}

test('hay 10 cañas, cada una con aspecto, rareza, precio y atributos de 1 a 10', () => {
  assert.equal(new Set(ROD_LIST.map((r) => r.id)).size, 10);
  for (const r of ROD_LIST) {
    assert.ok(LOOKS[r.id] && r.price === RARITY[r.rarity].price);
    for (const v of Object.values(r.stats)) assert.ok(v >= 1 && v <= 10);
  }
});

test('una caña se paga una vez, queda guardada y solo se usa si es tuya', () => {
  const store = memory();
  const profile = createProfile(store);
  profile.rod = 'altura';
  assert.equal(profile.rod, null);
  assert.equal(profile.buyRod('altura', 600000), false);
  profile.wallet.tip(700000);
  assert.ok(profile.buyRod('altura', 600000) && !profile.buyRod('altura', 0) && !profile.buyRod('inventada', 0));
  assert.equal(profile.wallet.coins, 100000);
  profile.rod = 'altura';
  assert.ok(createProfile(store).rod === 'altura' && createProfile(store).card().rod === 'altura');
  assert.equal(createProfile(memory('{"rods":["x",3],"rod":"altura"}')).rod, null);
  assert.equal(rodId('x'), null);
});

test('la caña clásica no cambia nada', () => {
  const e = effectsOf(null);
  assert.deepEqual([e.tension({}, 1), e.cast, e.reel, e.react(true), e.tire({}), e.wait(true), e.hook, e.grace], [1, 1, 1, 1, 1, 1, 1, 0]);
});

test('el lance, la recogida y los reflejos cambian con la caña', () => {
  assert.ok(bite('rompiente').far > bite(null).far * 1.4);
  assert.ok(bite('altura').far < bite(null).far);
  assert.ok(effectsOf('carbono').reel > 1.3);
  assert.ok(bite('manglar').system.reaction > bite(null).system.reaction * 1.4);
});

test('las cañas fuertes aguantan más, y la de altura sobre todo con los gigantes', () => {
  assert.ok(hold('altura', 'blackMarlin').t > hold(null, 'blackMarlin').t);
  const e = effectsOf('altura');
  assert.ok(e.tension({ length: 2.5 }, 1) < e.tension({ length: 0.8 }, 1));
});

test('cada cualidad especial actúa cuando toca', () => {
  const jumper = { species: species('dorado'), length: 1 };
  const calm = { species: species('snapper'), length: 0.6 };
  assert.ok(effectsOf('dorado').tension(jumper, 1) < effectsOf('dorado').tension(calm, 1));
  assert.ok(effectsOf('bambu').tension(calm, 1) < effectsOf('bambu').tension(calm, 0));
  assert.ok(effectsOf('marlin').tire({ species: species('sailfish') }) > 1 && effectsOf('marlin').tire(calm) === 1);
  assert.ok(effectsOf('noche').react(true) > effectsOf('noche').react(false));
  assert.ok(bite('cocobolo', { mangrove: () => true }).wait < bite('cocobolo', { mangrove: () => false }).wait);
  assert.ok(effectsOf('manglar').hook < 1);
});

test('la de vidrio avisa antes de romperse; las demás, no', () => {
  const of = (id) => hold(id, 'yellowfin').log.map(([name]) => name);
  const glass = of('vidrio');
  assert.ok(glass.includes('limit') && glass.indexOf('limit') < glass.indexOf('snap'));
  assert.ok(!of(null).includes('limit'));
});

test('el modo de prueba trae todas las cañas y skins', () => {
  const p = createProfile(createTrialStorage());
  for (const { id } of ROD_LIST) assert.ok(p.ownsRod(id));
  for (const { id } of SKIN_LIST) assert.ok(p.owns(id));
});
