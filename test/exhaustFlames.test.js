import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createExhaustFlames } from '../src/vehicle/exhaustFlames.js';

const STEP = 1 / 60;

/** The brightest moment in the first instant of driving in this gear. */
function flash(flames, gear) {
  let brightest = 0;
  for (let i = 0; i < 10; i++) {
    flames.update(STEP, { boosting: false, speed: 40, gear });
    brightest = Math.max(brightest, flames.object.material.uniforms.strength.value);
  }
  return brightest;
}

test('upshifts pop a flame, also the first one after a restart', () => {
  const flames = createExhaustFlames();
  assert.ok(flash(flames, 5) > 0.5);
  assert.ok(flash(flames, 1) < 0.5);
  assert.ok(flash(flames, 2) > 0.5);
});
