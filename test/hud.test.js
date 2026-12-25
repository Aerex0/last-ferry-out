import assert from 'node:assert/strict';
import test from 'node:test';
import { formatClock, formatCountdown, formatDistance, litTicks, toKmh, waypointStops } from '../src/ui/format.js';
import { FINISH_LINE, LEGS } from '../src/world/route.js';

test('speed converts to whole km/h and never goes negative', () => {
  assert.equal(toKmh(72), 259);
  assert.equal(toKmh(-3), 0);
});

test('distance is rounded and grouped', () => {
  assert.equal(formatDistance(12345.6), '12,346');
  assert.equal(formatDistance(-4), '0');
});

test('clock shows minutes and tenths, or dashes without a time', () => {
  assert.equal(formatClock(83.25), '1:23.3');
  assert.equal(formatClock(59.99), '1:00.0');
  assert.equal(formatClock(null), '--:--.-');
});

test('countdown gains tenths below ten seconds', () => {
  assert.equal(formatCountdown(75), '1:15');
  assert.equal(formatCountdown(9.44), '9.5');
  assert.equal(formatCountdown(-1), '0.0');
});

test('waypoints sit on the route bar by distance, the last one at its end', () => {
  assert.equal(waypointStops().length, LEGS.length);
  assert.equal(waypointStops()[0], LEGS[0].length / FINISH_LINE);
  assert.equal(waypointStops().at(-1), 1);
});

test('rpm lights a clamped number of ticks', () => {
  assert.equal(litTicks(0.5, 22), 11);
  assert.equal(litTicks(1.4, 22), 22);
});
