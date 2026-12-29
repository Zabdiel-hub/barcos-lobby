import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRelief } from '../src/world/relief.js';

// Un mar vacío de 60 x 60 celdas con un cuadrado de manglar y un islote.
const SIDE = 60;
const map = {
  grid: { x: 0, z: 0, cell: 27.5, width: SIDE, height: SIDE },
  scale: 0.045, height_scale: 0.085, spawn: [0, 0], road: [[-9000, -9000], [-8900, -9000]], mangrove_extra: [],
  land_extra: [
    { id: 'manglar', mangrove: true, points: [[300, 300], [700, 300], [700, 700], [300, 700]] },
    { id: 'islote', points: [[1100, 1100], [1250, 1100], [1250, 1250], [1100, 1250]] },
  ],
  groves: [{ id: 'islote', pos: [1175, 1175], radius: 130, rise: 3, clearing: [1175, 1260] }],
};
const build = () => {
  const buffer = new ArrayBuffer(SIDE * SIDE * 3);
  new Int8Array(buffer, 0, SIDE * SIDE).fill(-127);
  return { buffer, relief: createRelief(map, buffer) };
};

test('la tierra añadida sale del agua, con su manglar, sin tocar los datos', () => {
  const { buffer, relief } = build();
  const at = (f, x, z) => relief[f](...relief.toWorld([x, z]));
  assert.ok(at('shore', 500, 500) > 5 && at('mud', 500, 500) > 0.9);
  assert.ok(at('shore', 850, 500) < -4 && at('ground', 850, 500) < 0);
  assert.ok(Math.abs(at('shore', 300, 500)) < 0.6, 'la orilla cae en el borde del polígono');
  assert.equal(new Int8Array(buffer)[0], -127);
  assert.ok(new Int8Array(buffer, 0, SIDE * SIDE).every((v) => v === -127));
});

test('el islote es una cúpula con la repisa despejada', () => {
  const { relief } = build();
  const at = (x, z) => relief.ground(...relief.toWorld([x, z]));
  assert.ok(at(1175, 1175) > 2 && at(1175, 1245) < 0.6 && at(1175, 1330) < 0);
});
