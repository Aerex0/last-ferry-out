import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEvents } from '../src/core/events.js';
import { createBodyBounce } from '../src/vehicle/bodyBounce.js';

function rideOverCracks(framesPerSecond) {
  const events = createEvents();
  const bounce = createBodyBounce(events);
  let highest = 0;
  for (let frame = 0; frame < framesPerSecond * 10; frame++) {
    if (frame % Math.ceil(framesPerSecond / 3) === 0) events.emit('jolt', { strength: 1, side: 1 });
    bounce.update(1 / framesPerSecond);
    highest = Math.max(highest, Math.abs(bounce.height));
  }
  for (let frame = 0; frame < framesPerSecond * 3; frame++) bounce.update(1 / framesPerSecond);
  return { highest, atRest: Math.abs(bounce.height) };
}

test('the body bounces by a few centimetres at any frame rate and comes to rest', () => {
  for (const framesPerSecond of [3, 6, 13, 30, 60, 144]) {
    const { highest, atRest } = rideOverCracks(framesPerSecond);
    assert.ok(highest > 0.001 && highest < 0.04, `${highest} m at ${framesPerSecond} fps`);
    assert.ok(atRest < 0.001, `${atRest} m left at ${framesPerSecond} fps`);
  }
});
