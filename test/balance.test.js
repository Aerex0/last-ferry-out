import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR } from '../src/config.js';
import { createRandom } from '../src/core/math.js';
import { createEvents } from '../src/core/events.js';
import { createGame } from '../src/game/game.js';
import { LAP_LENGTH } from '../src/world/route.js';

// Matched to the car: about 79 m lost to one heavy crash at cruise.
const DT = 1 / 60;
const LONGEST_RUN = LAP_LENGTH / 55;
const ACCEL = { rate: 1, max: 13 };
const HEAVY = { keep: 0.35, boostLockout: 1.5 };
const LIGHT_KEEP = 0.88;

/** pace: share of cruise speed held; boost: share of time boosting; heavy, light: mean seconds between hits. */
const DRIVERS = {
  clean: { pace: 1, boost: 0.1, heavy: Infinity, light: Infinity },
  average: { pace: 0.98, boost: 0.12, heavy: 22, light: 9 },
  sloppy: { pace: 0.93, boost: 0.05, heavy: 9, light: 4 },
};

const simulate = (driver, { seed = 1, crashesAt = [] } = {}) => {
  const events = createEvents();
  const game = createGame({ events });
  const { run } = game;
  const player = { s: 0, speed: 0 };
  const random = createRandom(seed);
  const pending = [...crashesAt];
  const gaps = [];
  let lockout = 0;
  let clock = 0;

  const happens = (every) => random() < DT / every;
  const crash = () => {
    player.speed *= HEAVY.keep;
    lockout = HEAVY.boostLockout;
    events.emit('impact', { heavy: true });
  };

  game.start(player);
  while (run.phase === 'running') {
    clock += DT;
    lockout = Math.max(0, lockout - DT);
    if (clock >= pending[0]) {
      pending.shift();
      crash();
    }
    if (happens(driver.heavy)) crash();
    if (happens(driver.light)) player.speed *= LIGHT_KEEP;
    const boosting = lockout === 0 && clock % 10 < driver.boost * 10;
    const target = boosting ? CAR.boostSpeed : CAR.cruiseSpeed * driver.pace;
    player.speed += Math.min(ACCEL.max, (target - player.speed) * ACCEL.rate) * DT;
    player.s += player.speed * DT;
    game.update(DT, player);
    gaps.push(run.wave.gap);
  }
  return { outcome: run.outcome, time: run.time, gaps };
};

const attempts = (driver) => Array.from({ length: 200 }, (_, i) => simulate(driver, { seed: i + 1 }));
const share = (runs, outcome) => runs.filter((r) => r.outcome === outcome).length / runs.length;
const median = (runs) => runs.map((r) => r.time).sort((a, b) => a - b)[runs.length >> 1];

test('clean driving always escapes, with or without boost', () => {
  for (const boost of [0, 0.1, 0.3]) {
    const result = simulate({ ...DRIVERS.clean, boost });
    assert.equal(result.outcome, 'escaped');
    assert.ok(result.time > 60 && result.time < LONGEST_RUN, `${result.time}`);
    assert.ok(Math.min(...result.gaps) > 60);
  }
});

test('an average driver gets a 60 to 120 second run that can go either way', () => {
  const runs = attempts(DRIVERS.average);
  assert.ok(share(runs, 'escaped') > 0.25 && share(runs, 'escaped') < 0.85, `${share(runs, 'escaped')}`);
  assert.ok(median(runs) > 60 && median(runs) < LONGEST_RUN, `${median(runs)}`);
  assert.equal(share(runs, 'timeout'), 0);
});

test('a sloppy driver is caught, but not at once', () => {
  const runs = attempts(DRIVERS.sloppy);
  assert.ok(share(runs, 'caught') > 0.95, `${share(runs, 'caught')}`);
  assert.ok(median(runs) > 12, `${median(runs)}`);
});

test('one heavy crash costs a clear chunk of the gap', () => {
  const clean = simulate(DRIVERS.clean);
  const crashed = simulate(DRIVERS.clean, { crashesAt: [30] });
  const after = Math.round(34 / DT);
  assert.ok(clean.gaps[after] - crashed.gaps[after] > 40);
  assert.equal(crashed.outcome, 'escaped');
});

test('three crashes close together get you caught once the chase is under way', () => {
  for (const start of [30, 45, 60, 75]) {
    const result = simulate(DRIVERS.clean, { crashesAt: [start, start + 3, start + 6] });
    assert.equal(result.outcome, 'caught', `from ${start} s`);
  }
});
