import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEvents } from '../src/core/events.js';
import { createArrivals } from '../src/world/photos/arrivals.js';

test('photos of the first zone are used at once, later ones when they have come, one each frame', () => {
  const events = createEvents();
  const arrivals = createArrivals(events);
  const done = [];
  arrivals.when('downtown', () => done.push('street'));
  arrivals.when('harbor', () => done.push('sea'));
  arrivals.when('harbor', () => done.push('crane'));
  arrivals.runNext();
  assert.deepEqual(done, ['street']);

  events.emit('zoneAssets', { zone: 'harbor' });
  assert.deepEqual(done, ['street']);
  arrivals.runNext();
  assert.deepEqual(done, ['street', 'sea']);
  arrivals.runNext();
  arrivals.runNext();
  assert.deepEqual(done, ['street', 'sea', 'crane']);
});
