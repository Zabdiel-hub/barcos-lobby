import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUOY, MEETING, createJob, quote, readAmount } from '../src/buoys/job.js';

test('el total de la misión sale de las coordenadas exactas', () => {
  assert.equal(quote(), 22800);
  assert.deepEqual([MEETING, BUOY], [[3, 6.5], [1.5, 4.5]]);
});

test('la respuesta vale con o sin ₡ y con o sin espacios', () => {
  for (const text of ['22800', '22 800', '₡22800', '₡ 22 800', '₡22\u00a0800 ']) assert.equal(readAmount(text), 22800, text);
  for (const text of ['', '₡', '22.800', '22,800', 'mucho', '-5']) assert.equal(readAmount(text), null, text);
});

test('los pasos van en orden, y un total incorrecto no entrega la batería', () => {
  const state = {};
  let saved = 0;
  const job = createJob({ state, save: () => saved++ });
  assert.equal(job.step, 'offer');
  assert.equal(job.active, false);
  assert.equal(job.finish(), false);
  job.accept();
  assert.equal(job.answer(22800), false); // aún no le han explicado nada
  job.explained();
  assert.equal(job.answer(22801), false);
  assert.equal(job.step, 'quote');
  assert.equal(job.answer(22800), true);
  assert.equal(job.active, true);
  job.swapped();
  job.finish();
  assert.equal(state.step, 'done');
  assert.equal(job.active, false);
  assert.equal(saved, 5);
});
