import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR } from '../src/config.js';
import { createEvents } from '../src/core/events.js';
import { applyImpact, createPlayer, launch, resetPlayer, stepPlayer } from '../src/vehicle/physics.js';

const NEUTRAL = { steer: 0, throttle: 1, brake: 0, drift: false, boost: false };

function drive(player, seconds, controls = {}, { dt = 1 / 60, events = createEvents() } = {}) {
  const input = { ...NEUTRAL, ...controls };
  for (let i = 0; i < Math.round(seconds / dt); i++) stepPlayer(player, input, dt, { events });
  return player;
}

const atCruise = () => drive(createPlayer(), 8);

test('accelerates to cruise speed and coasts when released', () => {
  const player = atCruise();
  assert.ok(Math.abs(player.speed - CAR.cruiseSpeed) < 1, `${player.speed}`);
  drive(player, 2, { throttle: 0 });
  assert.ok(player.speed < CAR.cruiseSpeed - 10);
});

test('braking slows faster than coasting', () => {
  const coasting = drive(atCruise(), 1, { throttle: 0 });
  const braking = drive(atCruise(), 1, { throttle: 0, brake: 1 });
  assert.ok(braking.speed < coasting.speed - 15);
});

test('boost is faster than cruise and drains in about three seconds', () => {
  const player = atCruise();
  player.boost = 1;
  drive(player, 2, { boost: true });
  assert.ok(player.boosting);
  assert.ok(player.speed > CAR.cruiseSpeed + 12 && player.speed <= CAR.boostSpeed);
  drive(player, 1.2, { boost: true });
  assert.ok(player.boost < 0.03);
  assert.equal(player.boosting, false);
});

test('drifting refills boost and loosens the car', () => {
  const player = atCruise();
  player.boost = 0;
  player.x = -5;
  drive(player, 0.6, { steer: 1, drift: true });
  assert.ok(player.drifting && player.slip > 0.8);
  assert.ok(player.boost > 0.1);
  assert.ok(player.yaw < -0.25);
});

test('gears rise with speed, rpm drops on upshift and events fire', () => {
  const events = createEvents();
  const gears = [];
  const player = createPlayer();
  let rpmBefore = 0;
  let dropped = false;
  events.on('gear', ({ gear }) => gears.push(gear));
  for (let i = 0; i < 480; i++) {
    const gear = player.gear;
    drive(player, 1 / 60, {}, { events });
    if (gear === 3 && player.gear === 4) rpmBefore = player.rpm;
    if (rpmBefore && player.rpm < rpmBefore - 0.15) dropped = true;
  }
  assert.deepEqual(gears, [2, 3, 4, 5, 6, 7]);
  assert.ok(dropped);
});

test('crosses one lane in about 0.35 s and settles on a lane centre', () => {
  const player = atCruise();
  player.x = -1.8;
  let time = 0;
  while (player.x < 1.8 && time < 2) {
    drive(player, 1 / 120, { steer: 1 }, { dt: 1 / 120 });
    time += 1 / 120;
  }
  assert.ok(time > 0.28 && time < 0.45, `${time}`);
  drive(player, 1.5);
  assert.ok(Math.abs(Math.abs(player.x % 3.6) - 1.8) < 0.1, `${player.x}`);
});

test('stays on the road and scrubs speed at the edge', () => {
  const player = drive(atCruise(), 3, { steer: 1 });
  assert.equal(player.x, 6.6);
  assert.ok(player.speed < CAR.cruiseSpeed);
});

test('heavy impacts hurt far more than light ones and recovery is quick', () => {
  const light = atCruise();
  const heavy = atCruise();
  applyImpact(light, { heavy: false, side: 1 });
  applyImpact(heavy, { heavy: true, side: -1 });
  assert.ok(light.speed > CAR.cruiseSpeed * 0.85);
  assert.ok(heavy.speed < CAR.cruiseSpeed * 0.3);
  assert.ok(heavy.stun > 0.8 && heavy.lateralSpeed > 0);
  drive(heavy, 4.2);
  assert.ok(heavy.speed > CAR.cruiseSpeed - 3, `${heavy.speed}`);
});

test('launching leads to a landing that compresses the suspension', () => {
  const events = createEvents();
  const landings = [];
  events.on('land', ({ force }) => landings.push(force));
  const player = atCruise();
  launch(player, 6);
  let peak = 0;
  for (let i = 0; i < 90; i++) {
    drive(player, 1 / 60, {}, { events });
    peak = Math.max(peak, player.compression);
  }
  assert.equal(landings.length, 1);
  assert.ok(landings[0] > 5);
  assert.ok(peak > 0.2 && player.grounded && player.y === 0);
});

test('splashes once when entering a flood', () => {
  const events = createEvents();
  let splashes = 0;
  events.on('splash', () => splashes++);
  const player = atCruise();
  player.s = 250;
  drive(player, 2, {}, { events });
  assert.equal(splashes, 1);
});

test('behaves the same at 30 and 120 Hz', () => {
  const run = (dt) => {
    const player = createPlayer();
    drive(player, 4, {}, { dt });
    drive(player, 1, { steer: -1, boost: true }, { dt });
    return player;
  };
  const slow = run(1 / 30);
  const fast = run(1 / 120);
  for (const key of ['s', 'x', 'speed', 'boost']) {
    assert.ok(Math.abs(slow[key] - fast[key]) < 0.05, `${key} ${slow[key]} ${fast[key]}`);
  }
});

test('a zero step changes nothing and reset restores the start state', () => {
  const player = atCruise();
  const snapshot = { ...player };
  drive(player, 1, {}, { dt: 1 });
  const moved = { ...player };
  stepPlayer(player, NEUTRAL, 0, { events: createEvents() });
  assert.deepEqual(player, moved);
  assert.notDeepEqual(moved, snapshot);
  resetPlayer(player);
  assert.deepEqual(player, createPlayer());
});
