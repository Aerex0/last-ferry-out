import assert from 'node:assert/strict';
import test from 'node:test';
import { createRunView } from '../src/core/runView.js';

test('the wave moves evenly between two fixed steps while everything else is live', () => {
  const run = { phase: 'title', wave: { s: 10, gap: 90 } };
  const { view, remember, update } = createRunView(run);
  run.phase = 'running';
  remember();
  Object.assign(run.wave, { s: 11, gap: 89 });
  update(0.25);
  assert.deepEqual(view.wave, { s: 10.25, gap: 89.75 });
  assert.equal(view.phase, 'running');
  update(1);
  assert.deepEqual(view.wave, run.wave);
});

test('after a jump nothing is blended', () => {
  const run = { wave: { s: 500 } };
  const { view, remember, update } = createRunView(run);
  run.wave.s = -120;
  remember();
  update(0.5);
  assert.equal(view.wave.s, -120);
});
