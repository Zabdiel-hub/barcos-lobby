import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RARITY } from '../src/economy/rarity.js';
import { createProfile } from '../src/profile/profile.js';
import { SKIN_LIST, skinId } from '../src/skins/list.js';
import { createCoat } from '../src/together/coat.js';

const memory = (text = null) => ({ text, getItem() { return this.text; }, setItem(_, v) { this.text = v; } });

test('cada skin cuesta según su rareza, se paga una vez y queda guardada', () => {
  for (const s of SKIN_LIST) assert.equal(s.price, RARITY[s.rarity].price);
  const { price } = SKIN_LIST.find((s) => s.id === 'ballenas');
  const store = memory();
  const profile = createProfile(store);
  assert.equal(profile.buySkin('ballenas', price), false); // sin dinero
  profile.wallet.tip(price + 50000);
  assert.equal(profile.buySkin('ballenas', price), true);
  assert.equal(profile.buySkin('ballenas', price), false); // ya es suya
  assert.equal(profile.wallet.coins, 50000);
  profile.skin = 'ballenas';
  const again = createProfile(store);
  assert.equal(again.skin, 'ballenas');
  assert.equal(again.owns('ballenas'), true);
  assert.equal(again.card().skin, 'ballenas');
});

test('solo se puede usar una skin comprada, y siempre la clásica', () => {
  const profile = createProfile(memory());
  profile.skin = 'fuego';
  assert.equal(profile.skin, null);
  assert.equal(profile.owns(null), true);
  assert.equal(profile.buySkin('inventada', 0), false);
});

test('un guardado estropeado no regala skins ni impide jugar', () => {
  const profile = createProfile(memory(JSON.stringify({ skins: ['fuego', 'jaguar', 7, 'fuego'], skin: 'medusas' })));
  assert.equal(profile.owns('fuego'), true);
  assert.equal(profile.owns('jaguar'), false);
  assert.equal(profile.skin, null);
  assert.equal(skinId('jaguar'), null);
  assert.equal(new Set(SKIN_LIST.map((s) => s.id)).size, 4);
});

test('el bote compartido lleva la skin de quien conduce y la conserva al soltar el timón', () => {
  const coat = createCoat();
  coat.begin('ballenas');
  coat.take('fuego');
  assert.equal(coat.skin, 'fuego');
  coat.take(null); // conduce alguien sin skin
  assert.equal(coat.skin, 'fuego');
  assert.equal(coat.change('medusas'), true); // y se pone una en el inventario
  assert.equal(coat.skin, 'medusas');
  assert.equal(coat.change('medusas'), false);
});
