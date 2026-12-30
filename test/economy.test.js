import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amounts, choices, haggle } from '../src/economy/deal.js';
import { MISSIONS, REST, createMissions } from '../src/economy/missions.js';
import { BURN, COLONES, PRICE, TANK, burned, coinsFor, typicalPrice } from '../src/economy/prices.js';
import { SPECIES } from '../src/fishing/species.js';
import { createProfile } from '../src/profile/profile.js';

const memory = (text = null) => ({ text, getItem() { return this.text; }, setItem(_, v) { this.text = v; } });
const by = (id) => SPECIES.find((s) => s.id === id);

test('los peces raros y peleones pagan más, y los grandes más que los chicos', () => {
  assert.ok(typicalPrice(by('snapper')) < typicalPrice(by('dorado')));
  assert.ok(typicalPrice(by('dorado')) < typicalPrice(by('sailfish')));
  assert.ok(typicalPrice(by('sailfish')) < typicalPrice(by('blueMarlin')));
  for (const s of SPECIES) {
    const [small, big] = s.length.map((length) => coinsFor({ species: s, length }));
    assert.ok(small >= 1 && Number.isInteger(small) && big > small, `${s.id}: ${small} ${big}`);
  }
});

test('las cuentas del regateo son enteras, justas y con una sola respuesta buena', () => {
  for (let i = 0; i < 3000; i++) {
    const n = 1 + (i % TANK);
    const { answer, full, options, text } = haggle(n);
    assert.equal(full, n * PRICE);
    assert.ok(Number.isInteger(answer) && answer > 0 && answer < full, `${text} ${answer}`);
    assert.equal(new Set(options).size, 3);
    assert.equal(options.filter((o) => o === answer).length, 1);
  }
  assert.equal(choices(1, [1, 0, -3]).length, 3);
});

test('solo se ofrece gasolina que cabe y se puede pagar', () => {
  assert.equal(amounts(20, 0).length, 0);
  assert.equal(amounts(20, 3150).join(), '4');
  assert.equal(amounts(20, 50000).join(), '5,10,20');
  assert.equal(amounts(3.7, 50000).join(), '3');
});

test('las partidas en monedas pasan a colones una sola vez', () => {
  const storage = memory('{"wallet":{"coins":60,"earned":100,"fuel":7,"bonus":2}}');
  const { wallet, save } = createProfile(storage);
  assert.ok(wallet.coins === 60 * COLONES && wallet.fuel === 7 && wallet.bonus === 2);
  save();
  assert.equal(createProfile(storage).wallet.coins, 21000);
});

test('monedas y gasolina se guardan, y nunca quedan en negativo', () => {
  const storage = memory();
  const { wallet } = createProfile(storage);
  assert.equal(wallet.fuel, TANK);
  wallet.addBonus(1);
  assert.equal(wallet.earn(10), 20);
  assert.equal(wallet.earn(10), 10);
  wallet.burn(burned(3));
  assert.ok(Math.abs(wallet.fuel - (TANK - 3 * BURN)) < 1e-9);
  assert.ok(!wallet.buyFuel(5, 31) && wallet.buyFuel(5, 10));
  const later = createProfile(storage).wallet;
  assert.equal(later.coins, 20);
  assert.equal(later.fuel, TANK);
  later.burn(999);
  assert.equal(later.fuel, 0);
  for (const bad of ['{"wallet":{"coins":-5,"fuel":"x"}}', '{"wallet":3,"mission":7}']) {
    const { wallet: w } = createProfile(memory(bad));
    assert.ok(w.coins === 0 && w.fuel === TANK);
  }
});

test('se pueden cumplir todos los retos y el progreso se conserva', () => {
  const places = {};
  for (const m of MISSIONS) for (const id of [m.place, m.from, m.to]) if (id) places[id] ??= { name: id, pos: [Object.keys(places).length * 1370, 0] };
  const storage = memory();
  let profile = createProfile(storage);
  const start = () => createMissions({ state: profile.mission, save: profile.save, places });
  let missions = start();
  for (const m of MISSIONS) {
    assert.ok(missions.calling && missions.step === 'offer' && missions.text);
    missions.accept();
    assert.ok(!missions.calling && missions.goal);
    profile = createProfile(storage); // cerrar y volver a entrar
    missions = start();
    assert.equal(missions.step, 'active');
    const q = missions.question();
    if (q) {
      assert.ok(q.options.includes(q.answer) && new Set(q.options).size === 3);
      missions.solved();
    }
    if (m.place) missions.reached(m.place);
    for (let i = 0; i < 20 && missions.step === 'active'; i++) missions.caught({ species: { id: m.species ?? 'crevalle' }, weight: 16 });
    assert.equal(missions.step, 'done');
    assert.ok(missions.calling);
    assert.equal(missions.collect(), m.prize);
    assert.equal(missions.collect(), 0);
    assert.ok(!missions.update(REST - 1) && missions.update(2));
  }
});
