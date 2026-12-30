import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GOALS, createSteps, pickGoal } from '../src/tutorial/steps.js';

const calm = { at: [10, 10], sailed: 0, stopped: true, mapOpen: false, marks: [], firstPerson: false, phase: 'off', caught: false };

test('el tutorial se completa en orden, con un punto mal marcado y un sedal roto', () => {
  const steps = createSteps();
  const go = (change, expected) => {
    steps.update({ ...calm, ...change });
    assert.equal(steps.step, expected);
  };
  go({ sailed: 2 }, 'sail');
  go({ sailed: 5 }, 'map');
  go({ mapOpen: true }, 'mark');
  go({ mapOpen: true, marks: [[2, 2]] }, 'mark'); // un punto que no es el barco
  const a = [10, 10];
  go({ mapOpen: true, marks: [a] }, 'point');
  const [x, y] = steps.goal;
  go({ mapOpen: true, marks: [a, [y, x + 3]] }, 'mark');
  assert.match(steps.text(false, { mapOpen: true }), /^Ese no era/);
  go({ mapOpen: true, marks: [a] }, 'point');
  go({ mapOpen: true, marks: [a, [x + 0.4, y - 0.4]] }, 'follow');
  go({ at: [x, y], stopped: false }, 'follow');
  go({ at: [x, y] }, 'rod');
  go({ firstPerson: true, phase: 'ready' }, 'cast');
  go({ firstPerson: true, phase: 'wait' }, 'catch');
  go({ firstPerson: true, phase: 'ready' }, 'cast');
  go({ firstPerson: true, phase: 'wait' }, 'catch');
  go({ firstPerson: true, phase: 'landed', caught: true }, 'done');
});

test('si se cierra el mapa a medias, vuelve a pedirlo', () => {
  const steps = createSteps();
  steps.update({ ...calm, sailed: 9 });
  steps.update({ ...calm, mapOpen: true });
  steps.update(calm);
  assert.equal(steps.step, 'map');
  assert.match(steps.text(false, { firstPerson: true }), /volver al timón/); // sin soltar la caña no hay mapa
});

test('el punto de práctica queda siempre lejos del barco', () => {
  for (let x = 0.5; x < 20; x += 1.5) for (let y = 0.5; y < 20; y += 1.5) {
    const [gx, gy] = pickGoal([x, y]);
    assert.ok(GOALS.some((g) => g[0] === gx && g[1] === gy));
    assert.ok(Math.hypot(gx - x, gy - y) > 6);
  }
});
