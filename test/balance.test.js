import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR, HANDLING, RULES } from '../src/config.js';
import { createRandom, lerp } from '../src/core/math.js';
import { createEvents } from '../src/core/events.js';
import { createGame } from '../src/game/game.js';
import { coastDeceleration, engineAcceleration } from '../src/vehicle/powertrain.js';
import { applyImpact, createPlayer, placePlayer, stepPlayer } from '../src/vehicle/physics.js';
import { FINISH_LINE, LAP_LENGTH, LEGS, zoneAt } from '../src/world/route.js';
import { createTrack } from '../src/world/track.js';

const DT = 1 / 60;
const LONGEST_RUN = LAP_LENGTH / 55;
/** Metres behind the car at which the player is warned. */
const WARNING = RULES.wavePanicGap * 0.8;
const { impact: IMPACT } = HANDLING;
/** Seconds after a heavy crash in which the sliding tyres pass on no power. */
const STALL = 0.9;

/**
 * hesitation: seconds until the driver finds the throttle; pace: share of cruise speed held; boost: share of time
 * boosting; heavy, light: mean seconds between hits.
 */
const DRIVERS = {
  clean: { hesitation: 0.3, pace: 1, boost: 0, heavy: Infinity, light: Infinity },
  timid: { hesitation: 1.5, pace: 0.95, boost: 0, heavy: Infinity, light: Infinity },
  average: { hesitation: 0.7, pace: 1, boost: 0.1, heavy: 17, light: 10 },
  beginner: { hesitation: 1.5, pace: 0.95, boost: 0.03, heavy: 7.5, light: 5 },
  novice: { hesitation: 2.5, pace: 0.9, boost: 0, heavy: 5.5, light: 4 },
};

const createCar = (speed = 0) => ({
  s: 0,
  speed,
  throttle: 1,
  boosting: false,
  drifting: false,
  stall: 0,
  sim: { shiftTime: 0 },
});

const rollCar = (car) => {
  car.stall = Math.max(0, car.stall - DT);
  if (car.stall === 0) car.speed = Math.max(0, car.speed + (engineAcceleration(car) - coastDeceleration(car)) * DT);
  car.s += car.speed * DT;
};

const crashCar = (car, bite) => {
  const kept = car.speed * lerp(IMPACT.heavyKeep[0], IMPACT.heavyKeep[1], bite);
  car.speed = Math.max(kept, Math.min(car.speed, IMPACT.minSpeed));
  car.stall = STALL;
};

const simulate = (driver, { seed = 1, crashesAt = [], bite = 1 } = {}) => {
  const events = createEvents();
  const game = createGame({ events });
  const { run } = game;
  const car = createCar();
  const random = createRandom(seed);
  const pending = [...crashesAt];
  const gaps = [];
  const places = [];
  let boostLock = 0;
  let clock = 0;
  let timer = Infinity;

  const happens = (every) => car.speed > CAR.cruiseSpeed / 2 && random() < DT / every;
  const crash = (hardness) => {
    crashCar(car, hardness);
    boostLock = IMPACT.boostLock;
    events.emit('impact', { heavy: true });
  };

  game.start(car);
  while (run.phase === 'running') {
    clock += DT;
    boostLock = Math.max(0, boostLock - DT);
    if (clock >= pending[0]) {
      pending.shift();
      crash(bite);
    }
    if (happens(driver.heavy)) crash(random());
    if (happens(driver.light)) car.speed *= IMPACT.lightKeep;
    car.boosting = boostLock === 0 && clock % 10 < driver.boost * 10;
    car.throttle = Number(clock > driver.hesitation && car.speed <= CAR.cruiseSpeed * driver.pace);
    rollCar(car);
    game.update(DT, car);
    gaps.push(run.wave.gap);
    places.push(car.s);
    timer = Math.min(timer, run.timer);
  }
  return { outcome: run.outcome, time: run.time, gaps, places, timer };
};

const attempts = (driver) => Array.from({ length: 200 }, (_, i) => simulate(driver, { seed: i + 1 }));
const share = (runs, outcome) => runs.filter((r) => r.outcome === outcome).length / runs.length;
const survival = (runs, part) => runs.map((r) => r.time).sort((a, b) => a - b)[Math.floor(runs.length * part)];

test('the simplified car gains and loses ground like the real one', () => {
  const track = createTrack();
  const events = createEvents();
  const input = { steer: 0, throttle: 1, brake: 0, handbrake: false, boost: false };
  const realDistance = (speed, bite) => {
    const player = createPlayer();
    placePlayer(player, track, { s: 900, speed });
    if (bite !== undefined) applyImpact(player, { heavy: true, side: 1, bite });
    for (let time = 0; time < 12; time += DT) stepPlayer(player, input, DT, { track, events });
    return player.s - 900;
  };
  const simpleDistance = (speed, bite) => {
    const car = createCar(speed);
    if (bite !== undefined) crashCar(car, bite);
    for (let time = 0; time < 12; time += DT) rollCar(car);
    return car.s;
  };
  const near = (value, expected, tolerance) => Math.abs(value - expected) < expected * tolerance;
  assert.ok(near(simpleDistance(0), realDistance(0), 0.1), `${simpleDistance(0)} ${realDistance(0)}`);
  const cost = (distance) => distance(CAR.cruiseSpeed) - distance(CAR.cruiseSpeed, 0.5);
  assert.ok(near(cost(simpleDistance), cost(realDistance), 0.15), `${cost(simpleDistance)} ${cost(realDistance)}`);
});

test('clean driving always escapes, with or without boost, even after a slow start', () => {
  for (const driver of [DRIVERS.clean, { ...DRIVERS.clean, boost: 0.2 }, DRIVERS.timid]) {
    const result = simulate(driver);
    assert.equal(result.outcome, 'escaped');
    assert.ok(result.time > 60 && result.time < LONGEST_RUN, `${result.time}`);
    assert.ok(Math.min(...result.gaps) > 50, `${Math.min(...result.gaps)}`);
  }
  assert.ok(RULES.waveSpeed[1] < CAR.cruiseSpeed);
});

/** Stretches with the warning on after the start, as { from, to, zone, closest } with from and to in seconds. */
const warnings = ({ gaps, places }) => {
  const found = [];
  let current = null;
  gaps.forEach((gap, step) => {
    const time = step * DT;
    if (time < 12 || gap > WARNING) current = null;
    else if (current) Object.assign(current, { to: time, closest: Math.min(current.closest, gap) });
    else found.push((current = { from: time, to: time, zone: zoneAt(places[step]), closest: gap }));
  });
  return found;
};

test('the collapse comes close once in every zone, closer each time, with calm in between', () => {
  for (const boost of [0, 0.2]) {
    const close = warnings(simulate({ ...DRIVERS.clean, boost }));
    assert.deepEqual(close.map(({ zone }) => zone), LEGS.map(({ zone }) => zone));
    for (let i = 1; i < close.length; i++) {
      assert.ok(close[i].closest < close[i - 1].closest, `${close[i].zone} ${close[i].closest}`);
      assert.ok(close[i].from - close[i - 1].to > 8, `${close[i].zone} ${close[i].from - close[i - 1].to}`);
    }
  }
});

test('a driver who starts late feels the collapse at once, but has time to find the throttle', () => {
  const { gaps } = simulate({ ...DRIVERS.novice, heavy: Infinity, light: Infinity });
  const closest = Math.min(...gaps.slice(0, Math.round(12 / DT)));
  assert.ok(closest < WARNING && closest > 30, `${closest}`);
});

test('surges lie on the route in order, before the finish line', () => {
  RULES.surges.forEach(({ from, to, gap }, i) => {
    assert.ok(from < to && to <= FINISH_LINE && from > (RULES.surges[i - 1]?.to ?? 0));
    assert.ok(gap < RULES.calmGap);
  });
});

test('a single crash never gets a good driver caught, whenever it happens', () => {
  for (let at = 4; at < 92; at++) {
    const { outcome, gaps } = simulate(DRIVERS.clean, { crashesAt: [at] });
    assert.equal(outcome, 'escaped', `crash at ${at} s`);
    assert.ok(Math.min(...gaps) > 15, `${Math.min(...gaps)} m after a crash at ${at} s`);
  }
});

test('an average driver mostly makes it, but not always', () => {
  const runs = attempts(DRIVERS.average);
  assert.ok(share(runs, 'escaped') > 0.8 && share(runs, 'escaped') < 0.97, `${share(runs, 'escaped')}`);
  assert.equal(share(runs, 'timeout'), 0);
  const seen = runs.map((run) => warnings(run).length).sort((a, b) => a - b)[runs.length / 2];
  assert.ok(seen >= 3 && seen <= 5, `${seen} warnings`);
});

test('a beginner who keeps crashing gets a real run and escapes now and then', () => {
  const runs = attempts(DRIVERS.beginner);
  assert.ok(survival(runs, 0.5) > 80, `${survival(runs, 0.5)}`);
  assert.ok(survival(runs, 0.1) > 40, `${survival(runs, 0.1)}`);
  assert.ok(share(runs, 'escaped') > 0.3 && share(runs, 'escaped') < 0.6, `${share(runs, 'escaped')}`);
});

test('even a first attempt with a crash every five or six seconds lasts a minute or more', () => {
  const runs = attempts(DRIVERS.novice);
  assert.ok(survival(runs, 0.5) > 60, `${survival(runs, 0.5)}`);
  assert.ok(share(runs, 'escaped') < 0.3, `${share(runs, 'escaped')}`);
});

test('the time runs short only for slow drivers', () => {
  assert.ok(simulate(DRIVERS.clean).timer > 14);
  const slowest = Math.min(...attempts(DRIVERS.beginner).filter(({ outcome }) => outcome === 'escaped').map(({ timer }) => timer));
  assert.ok(slowest < 10, `${slowest}`);
});

test('one heavy crash costs a clear chunk of the gap', () => {
  const clean = simulate(DRIVERS.clean);
  const crashed = simulate(DRIVERS.clean, { crashesAt: [30] });
  const after = Math.round(34 / DT);
  assert.ok(clean.gaps[after] - crashed.gaps[after] > 40);
  assert.equal(crashed.outcome, 'escaped');
});

test('three crashes close together get you caught once the chase is under way', () => {
  for (const start of [45, 60, 75]) {
    const result = simulate(DRIVERS.clean, { crashesAt: [start, start + 3, start + 6] });
    assert.equal(result.outcome, 'caught', `from ${start} s`);
  }
});
