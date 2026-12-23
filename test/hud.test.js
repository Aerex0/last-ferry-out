import assert from 'node:assert/strict';
import test from 'node:test';
import { formatClock, formatCountdown, formatDistance, litTicks, routeProgress, toKmh, waypointStops } from '../src/ui/format.js';
import { LAP_LENGTH, LEGS } from '../src/world/route.js';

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

test('route progress and waypoints are placed by distance and wrap per lap', () => {
  assert.equal(routeProgress(0), 0);
  assert.equal(routeProgress(LAP_LENGTH / 2), 0.5);
  assert.equal(routeProgress(LAP_LENGTH), 0);
  assert.equal(waypointStops()[0], LEGS[0].length / LAP_LENGTH);
  assert.equal(waypointStops().at(-1), 1);
});

test('rpm lights a clamped number of ticks', () => {
  assert.equal(litTicks(0.5, 22), 11);
  assert.equal(litTicks(1.4, 22), 22);
});
