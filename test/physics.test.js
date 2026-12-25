import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR, HANDLING, HITS, laneCenter } from '../src/config.js';
import { createEvents } from '../src/core/events.js';
import { createRandom } from '../src/core/math.js';
import { applyImpact, createPlayer, launch, placePlayer, resetPlayer, stepPlayer } from '../src/vehicle/physics.js';
import { createPlayerView } from '../src/vehicle/playerView.js';
import { roadHeight } from '../src/vehicle/roadSurface.js';
import { createTrackProjection } from '../src/vehicle/trackProjection.js';
import { LAP_LENGTH } from '../src/world/route.js';
import { createTrack } from '../src/world/track.js';

const NEUTRAL = { steer: 0, throttle: 1, brake: 0, handbrake: false, boost: false };
const STEP = 1 / 60;
const track = createTrack();

function drive(player, seconds, controls = {}, { events = createEvents(), each } = {}) {
  const input = { ...NEUTRAL, ...controls };
  for (let i = 1; i <= Math.round(seconds / STEP); i++) {
    stepPlayer(player, input, STEP, { track, events });
    each?.(player, i * STEP);
  }
  return player;
}

const placed = (state) => {
  const player = createPlayer();
  placePlayer(player, track, state);
  return player;
};
const atCruise = (state) => placed({ s: 1000, speed: CAR.cruiseSpeed, ...state });
const upright = ({ orientation: { x, z } }) => 1 - 2 * (x * x + z * z);
/** Degrees the nose points up and the body leans to the left. */
const pitch = ({ orientation: { x, y, z, w } }) => Math.asin(2 * (x * w - y * z)) * (180 / Math.PI);
const lean = ({ orientation: { x, y, z, w } }) => Math.atan2(2 * (x * y + z * w), 1 - 2 * (x * x + z * z)) * (180 / Math.PI);
const publicState = (player) => structuredClone({ ...player, sim: null });

function timeUntil(player, reached, controls, limit = 10) {
  let time = Infinity;
  drive(player, limit, controls, { each: (state, t) => reached(state) && (time = Math.min(time, t)) });
  return time;
}

test('rests level on its wheels', () => {
  const player = drive(createPlayer(), 2, { throttle: 0 });
  assert.ok(player.grounded && player.speed < 0.01 && player.y === 0);
  assert.ok(Math.abs(player.position.y) < 0.01 && upright(player) > 0.9999);
});

test('reaches 100 km/h like a supercar and has to earn its top speed', () => {
  const dryRoad = 3100;
  const until = (kmh) => timeUntil(placed({ s: dryRoad }), ({ speed }) => speed > kmh / 3.6, {}, 15);
  assert.ok(until(100) > 2.5 && until(100) < 3.1, `${until(100)}`);
  assert.ok(until(200) > 5.5 && until(200) < 7, `${until(200)}`);
  assert.ok(until(240) > 8.5 && until(240) < 11, `${until(240)}`);
  assert.ok(Math.abs(drive(placed({ s: dryRoad }), 18).speed - CAR.cruiseSpeed) < 1);
});

test('the body squats under power, dives under braking and leans out of a swerve', () => {
  let squat = 0;
  drive(createPlayer(), 2, {}, { each: (player) => (squat = Math.max(squat, pitch(player))) });
  assert.ok(squat > 0.8 && squat < 3, `${squat}`);
  let dive = 0;
  drive(atCruise(), 1, { throttle: 0, brake: 1 }, { each: (player) => (dive = Math.min(dive, pitch(player))) });
  assert.ok(dive < -1.2 && dive > -4, `${dive}`);
  let left = 0;
  drive(atCruise({ x: -1.8 }), 0.4, { steer: 1 }, { each: (player) => (left = Math.max(left, lean(player))) });
  assert.ok(left > 1 && left < 4, `${left}`);
});

test('braking slows far faster than coasting and never reverses', () => {
  const coasting = drive(atCruise(), 1, { throttle: 0 });
  const braking = drive(atCruise(), 1, { throttle: 0, brake: 1 });
  assert.ok(coasting.speed < CAR.cruiseSpeed - 4);
  assert.ok(braking.speed < coasting.speed - 15);
  const { s } = drive(braking, 3, { throttle: 0, brake: 1 });
  assert.ok(braking.speed < 0.5);
  assert.ok(Math.abs(drive(braking, 2, { throttle: 0, brake: 1 }).s - s) < 0.5);
});

test('boost passes cruise speed within a second, tops out and drains in four', () => {
  const player = atCruise({ boost: 1 });
  drive(player, 1, { boost: true });
  assert.ok(player.boosting && player.speed > CAR.cruiseSpeed + 5, `${player.speed}`);
  drive(player, 2.8, { boost: true });
  assert.ok(Math.abs(player.speed - CAR.boostSpeed) < 1, `${player.speed}`);
  drive(player, 0.4, { boost: true });
  assert.equal(player.boosting, false);
});

test('the boost meter fills from fast driving and faster from sliding', () => {
  const fast = drive(atCruise({ boost: 0 }), 1).boost;
  const slow = drive(placed({ s: 1000, speed: 5, boost: 0 }), 0.5).boost;
  const sliding = drive(atCruise({ boost: 0, x: -5 }), 1, { steer: 1, handbrake: true }).boost;
  assert.ok(fast > 0.05 && slow === 0 && sliding > fast * 2);
});

test('a swerve builds up, crosses a lane in about 0.6 s and settles on the lane centre', () => {
  for (const speed of [CAR.cruiseSpeed, CAR.boostSpeed]) {
    for (const side of [-1, 1]) {
      const start = -1.8 * side;
      const player = drive(atCruise({ x: start, speed }), 0.2);
      const moved = ({ x }) => (x - start) * side;
      const reaction = timeUntil(drive(atCruise({ x: start, speed }), 0.2), (car) => Math.abs(lean(car)) > 0.3, { steer: side }, 0.2);
      assert.ok(reaction <= 0.061, `${reaction}`);
      drive(player, 0.1, { steer: side });
      assert.ok(moved(player) < 0.25, `${moved(player)}`);
      const time = 0.1 + timeUntil(player, (car) => moved(car) > 3.5, { steer: side }, 0.8);
      assert.ok(time > 0.5 && time < 0.65, `${time}`);
      drive(player, 2.5);
      const nearest = Math.min(...[0, 1, 2, 3].map((lane) => Math.abs(player.x - laneCenter(lane))));
      assert.ok(nearest < 0.15, `${player.x}`);
    }
  }
});

test('a bend does not make dodging any slower', () => {
  const dodge = (s, side) => {
    const start = -1.8 * side;
    const player = drive(atCruise({ s, x: start, speed: CAR.boostSpeed, boost: 1 }), 0.2, { boost: true });
    return timeUntil(player, ({ x }) => (x - start) * side > 3.1, { steer: side, boost: true }, 1.5);
  };
  const tightest = 5290;
  assert.ok(Math.abs(track.yaw(tightest + 5) - track.yaw(tightest - 5)) / 10 > 1 / 300);
  for (const side of [-1, 1]) assert.ok(Math.abs(dodge(tightest, side) - dodge(1000, side)) < 0.1);
});

test('a hard swerve breaks traction for a moment', () => {
  const player = drive(atCruise({ x: -1.8 }), 0.3);
  let slip = 0;
  drive(player, 0.3, { steer: 1 }, { each: (car) => (slip = Math.max(slip, car.slip)) });
  assert.ok(slip > 0.15, `${slip}`);
  assert.ok(drive(player, 1).slip < 0.05, `${player.slip}`);
});

test('the road moves the wheels at speed without shaking the car off its line', () => {
  assert.equal(roadHeight(500, 1, 0), 0);
  const heights = [];
  drive(atCruise({ s: 400 }), 6, {}, {
    each: (player) => {
      heights.push(player.position.y);
      assert.ok(player.grounded);
    },
  });
  const span = Math.max(...heights) - Math.min(...heights);
  assert.ok(span > 0.015 && span < 0.1, `${span}`);
});

test('follows the road through a whole lap without steering', () => {
  const player = createPlayer();
  let error = 0;
  while (player.s < LAP_LENGTH) {
    drive(player, STEP);
    error = Math.max(error, Math.abs(player.x - laneCenter(1)));
  }
  assert.ok(error < 0.3, `${error}`);
});

test('ramming the edge scrubs speed but neither stops nor flips the car', () => {
  const player = atCruise();
  drive(player, 4, { steer: 1 }, { each: ({ x }) => assert.ok(x <= HANDLING.edge + 1e-6) });
  assert.ok(player.x > HANDLING.edge - 0.1);
  assert.ok(player.speed < CAR.cruiseSpeed - 4 && player.speed > CAR.cruiseSpeed * 0.7, `${player.speed}`);
});

test('survives wild driving: on the road, upright and pointing forwards', () => {
  const random = createRandom(5);
  const player = createPlayer();
  const events = createEvents();
  const check = (state) => {
    assert.ok(Math.abs(state.x) <= HANDLING.edge + 1e-6);
    assert.ok(upright(state) > 0.9 && Math.abs(state.yaw) < 1.2, `${upright(state)} ${state.yaw}`);
  };
  for (let i = 0; i < 400; i++) {
    if (i % 7 === 3) applyImpact(player, { heavy: random() < 0.5, side: random() < 0.5 ? -1 : 1, bite: random() });
    if (i % 9 === 4) launch(player, 7.5);
    const controls = {
      steer: Math.floor(random() * 3) - 1,
      throttle: Number(random() < 0.9),
      brake: Number(random() < 0.1),
      handbrake: random() < 0.3,
      boost: random() < 0.4,
    };
    drive(player, 0.25, controls, { events, each: check });
  }
});

test('rights itself from its roof and side', () => {
  for (const roll of [Math.PI, Math.PI / 2, 2.4]) {
    const player = drive(createPlayer(), 0.5, { throttle: 0 });
    const { body } = player.sim;
    body.position.y = 1.2;
    body.quaternion.setFromEuler(0, 0, roll);
    drive(player, 3, { throttle: 0 });
    assert.ok(upright(player) > 0.99 && player.grounded, `${roll}: ${upright(player)}`);
  }
});

test('the handbrake slides the car and releasing it recovers', () => {
  const player = drive(atCruise({ x: -5 }), 0.7, { steer: 1, handbrake: true });
  const travel = -Math.atan2(player.lateralSpeed, player.speed);
  assert.ok(player.drifting && player.slip > 0.5);
  assert.ok(player.yaw < -0.35 && Math.abs(player.yaw - travel) > 0.15);
  assert.ok(player.speed > CAR.cruiseSpeed * 0.8);
  drive(player, 1.5);
  assert.ok(!player.drifting && player.slip < 0.1 && Math.abs(player.yaw) < 0.1);
});

test('heavy hits cost far more than light ones, lock the boost and are soon recovered from', () => {
  const light = atCruise();
  const glancing = atCruise();
  const heavy = atCruise({ boosting: true });
  applyImpact(light, { heavy: false, side: 1 });
  applyImpact(glancing, { heavy: true, side: 1, bite: 0.1 });
  applyImpact(heavy, { heavy: true, side: -1 });
  assert.ok(light.speed > CAR.cruiseSpeed * 0.85);
  assert.ok(glancing.speed < light.speed && glancing.speed > heavy.speed * 1.4);
  assert.ok(heavy.speed < CAR.cruiseSpeed * 0.5 && heavy.lateralSpeed > 0);
  drive(heavy, 1, { boost: true });
  assert.equal(heavy.boosting, false);
  assert.ok(heavy.stun === 0);
  drive(heavy, 1, { boost: true });
  assert.ok(heavy.boosting);
  drive(heavy, 6);
  assert.ok(heavy.speed > CAR.cruiseSpeed - 4, `${heavy.speed}`);
});

test('a ramp jump lands once, hard on the suspension, without bouncing', () => {
  const events = createEvents();
  const landings = [];
  events.on('land', ({ force }) => landings.push(force));
  const player = atCruise();
  launch(player, HITS.ramp.fastest);
  let height = 0;
  let squash = 0;
  const each = ({ y, compression }) => {
    height = Math.max(height, y);
    squash = Math.max(squash, compression);
  };
  drive(player, 2.5, {}, { events, each });
  assert.equal(landings.length, 1);
  assert.ok(landings[0] > 4 && landings[0] < 7, `${landings[0]}`);
  assert.ok(height > 1 && height < 1.8 && squash > 0.5 && player.grounded && player.y === 0, `${height} ${squash}`);
});

test('gears rise with speed and rpm drops on upshifts', () => {
  const events = createEvents();
  const gears = [];
  const player = createPlayer();
  let rpmBefore = 0;
  let dropped = false;
  events.on('gear', ({ gear }) => {
    gears.push(gear);
    if (gear === 4) rpmBefore = player.rpm;
  });
  drive(player, 14, {}, { events, each: ({ rpm }) => (dropped ||= rpm < rpmBefore - 0.15) });
  assert.deepEqual(gears, [2, 3, 4, 5, 6]);
  drive(player, 2, { boost: true }, { events });
  assert.equal(player.gear, 7);
  assert.ok(dropped);
});

test('splashes once when entering a flood', () => {
  const events = createEvents();
  let splashes = 0;
  events.on('splash', () => splashes++);
  drive(placed({ s: 250, speed: 60 }), 2, {}, { events });
  assert.equal(splashes, 1);
});

test('the same input always gives the same drive', () => {
  const run = () => {
    const player = createPlayer();
    drive(player, 4);
    drive(player, 1, { steer: -1, boost: true });
    drive(player, 1, { steer: 1, handbrake: true });
    return publicState(player);
  };
  assert.deepEqual(run(), run());
});

test('a zero step changes nothing and reset restores the start state', () => {
  const player = atCruise();
  const before = publicState(player);
  stepPlayer(player, NEUTRAL, 0, { track, events: createEvents() });
  assert.deepEqual(publicState(player), before);
  drive(player, 1, { steer: 1 });
  resetPlayer(player, track);
  const fresh = createPlayer();
  resetPlayer(fresh, track);
  assert.deepEqual(publicState(player), publicState(fresh));
});

test('projection inverts the track mapping', () => {
  const road = createTrackProjection();
  const point = {};
  for (const [s, x] of [[10, 3], [2345, -6], [8000, 6.6]]) {
    track.toWorld(s, x, 0, point);
    road.project(track, point.x, point.z, s - 2);
    assert.ok(Math.abs(road.s - s) < 0.01 && Math.abs(road.x - x) < 0.01, `${road.s} ${road.x}`);
  }
});

test('the view blends between the last two steps', () => {
  const player = atCruise();
  const { view, remember, update } = createPlayerView(player);
  remember();
  const from = player.s;
  drive(player, STEP);
  update(0.5);
  assert.ok(Math.abs(view.s - (from + player.s) / 2) < 1e-9);
  assert.equal(view.gear, player.gear);
  update(1);
  assert.deepEqual(view.position, player.position);
});
