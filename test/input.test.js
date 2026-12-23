import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyDeadZone } from '../src/input/gamepad.js';
import { moveTowards } from '../src/input/input.js';
import { tiltToSteer } from '../src/input/tilt.js';

test('digital input ramps to full over about 80 ms', () => {
  let value = 0;
  for (let i = 0; i < 4; i++) value = moveTowards(value, 1, 1 / 60 / 0.08);
  assert.ok(value > 0.7 && value < 1);
  assert.equal(moveTowards(value, 1, 1 / 60 / 0.08), 1);
});

test('the stick has a dead zone and still reaches full lock', () => {
  assert.equal(applyDeadZone(0.08), 0);
  assert.equal(applyDeadZone(1), 1);
  assert.equal(applyDeadZone(-1), -1);
});

test('tilt follows the screen orientation and saturates', () => {
  assert.equal(tiltToSteer({ beta: 0, gamma: 40 }, 0), 1);
  assert.equal(tiltToSteer({ beta: -40, gamma: 0 }, 90), -1);
  assert.equal(tiltToSteer({ beta: 40, gamma: 0 }, 270), -1);
  assert.equal(tiltToSteer({ beta: 0, gamma: 1 }, 0), 0);
});
