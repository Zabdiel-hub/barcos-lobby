import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBoat, stepBoat } from '../src/boat.js';
import { FIXED_DT } from '../src/config.js';
import { OPEN_WATER, createArea } from '../src/world/area.js';
import { parseContainer } from '../src/world/models.js';

// Una orilla recta en z = -10: tierra al norte.
const beach = () => createArea((x, z) => -10 - z);
const drive = (area, boat, input, seconds) => {
  for (let t = 0; t < seconds; t += FIXED_DT) {
    stepBoat(boat, input, OPEN_WATER, FIXED_DT);
    area.collide(boat, FIXED_DT);
  }
};
const FULL = { throttle: 1, steer: 0, brake: false };

test('el barco no sube a la orilla aunque acelere a fondo', () => {
  const area = beach();
  const boat = createBoat();
  drive(area, boat, FULL, 12);
  assert.ok(boat.z > -9.6 && boat.z < -7, `z = ${boat.z}`);
  assert.ok(Math.abs(boat.vz) < 0.4 && Number.isFinite(boat.heading));
});

test('choca con un muelle y con una caja, y puede salir', () => {
  const area = createArea(() => -50);
  area.addObstacle({ ax: -5, az: -6, bx: 5, bz: -6, r: 0.4 });
  area.addObstacle({ x: 0, z: 8, hw: 2, hd: 1, turn: 0.3 });
  const boat = createBoat();
  drive(area, boat, FULL, 8);
  assert.ok(boat.z > -5.1, `atraviesa el muelle: ${boat.z}`);
  drive(area, boat, { throttle: -1, steer: 0, brake: false }, 1.5);
  assert.ok(boat.z > -4, 'no se despega del muelle');
  drive(area, boat, { throttle: -1, steer: 0, brake: false }, 15);
  assert.ok(boat.z < 6.6, `atraviesa la caja: ${boat.z}`);
});

test('la barrera cierra el paso hasta que se abre', () => {
  const area = createArea(() => -50);
  area.addLine({ id: 'zona', from: [-20, -5], to: [20, -5], inside: [0, 0], text: 'cerrado' });
  const boat = createBoat();
  drive(area, boat, FULL, 8);
  assert.ok(boat.z > -4.3, `cruza la barrera: ${boat.z}`);
  assert.equal(area.lineNear(boat.x, boat.z, 2.2).text, 'cerrado');
  area.setLine('zona', false);
  drive(area, boat, FULL, 5);
  assert.ok(boat.z < -10, 'la barrera abierta no deja pasar');
});

test('en agua libre no cambia nada de la física', () => {
  const area = createArea(() => -50);
  const a = createBoat();
  const b = createBoat();
  const input = { throttle: 1, steer: 0.6, brake: false };
  for (let i = 0; i < 1200; i++) {
    stepBoat(a, input, OPEN_WATER, FIXED_DT);
    area.collide(a, FIXED_DT);
    stepBoat(b, input, OPEN_WATER, FIXED_DT);
  }
  assert.equal(a.x, b.x);
  assert.equal(a.heading, b.heading);
});

test('lee un .glb', () => {
  const text = new TextEncoder().encode('{"asset":{"version":"2.0"}}  ');
  const json = text.slice(0, text.length - (text.length % 4));
  const buffer = new ArrayBuffer(20 + json.length);
  const view = new DataView(buffer);
  [0x46546c67, 2, buffer.byteLength, json.length, 0x4e4f534a].forEach((v, i) => view.setUint32(i * 4, v, true));
  new Uint8Array(buffer, 20).set(json);
  assert.equal(parseContainer(buffer).json.asset.version, '2.0');
});
