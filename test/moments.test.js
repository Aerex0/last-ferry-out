import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMomentClock } from '../src/world/moments/momentClock.js';
import { MOMENTS } from '../src/world/moments/momentPlan.js';
import { LAP_LENGTH } from '../src/world/route.js';

const MOMENT = { name: 'fall', at: 1000, cues: [{ time: 0.5 }, { time: 1 }] };

/** Drives from one position to another at 60 m/s and returns the lap position of every cue. */
const drive = (clock, from, to) => {
  const cues = [];
  for (let s = from; s < to; s += 1) clock.advance(1 / 60, s, (_moment, state) => cues.push(state.base));
  return cues;
};

test('a moment plays its cues once per lap', () => {
  const clock = createMomentClock([MOMENT]);
  assert.deepEqual(drive(clock, 0, 2 * LAP_LENGTH), [1000, 1000, LAP_LENGTH + 1000, LAP_LENGTH + 1000]);
});

test('a moment waits for its trigger and replays after a restart', () => {
  const clock = createMomentClock([MOMENT]);
  assert.deepEqual(drive(clock, 0, 1000), []);
  assert.equal(drive(clock, 1000, 1200).length, 2);
  assert.equal(drive(clock, 0, 1200).length, 2);
});

test('starting beyond a trigger does not play the missed moment', () => {
  assert.deepEqual(drive(createMomentClock([MOMENT]), 1200, 2000), []);
});

test('planned cues are in order and on the lap', () => {
  for (const { at, cues } of MOMENTS) {
    assert.ok(at > 0 && at < LAP_LENGTH);
    cues.forEach((cue, i) => assert.ok(i === 0 || cue.time >= cues[i - 1].time));
  }
});
