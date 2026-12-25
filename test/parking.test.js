import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR, laneCenter } from '../src/config.js';
import { createEvents } from '../src/core/events.js';
import { createParking } from '../src/vehicle/parking.js';
import { applyImpact, createPlayer, placePlayer, stepPlayer } from '../src/vehicle/physics.js';
import { BERTH, FINISH_LINE } from '../src/world/route.js';
import { createTrack } from '../src/world/track.js';

const DT = 1 / 60;
const track = createTrack();
const FREE = { steer: 0, throttle: 1, brake: 0, handbrake: false, boost: false };

/** Drives over the finish line with the given state and lets the parking take over; returns where and when the car stands. */
const arrive = ({ speed, lane = 1, before = () => {} }) => {
  const player = createPlayer();
  const env = { track, events: createEvents() };
  placePlayer(player, track, { s: FINISH_LINE - 20, x: laneCenter(lane), speed });
  before(player, env);
  while (player.s < FINISH_LINE) stepPlayer(player, FREE, DT, env);
  const park = createParking(BERTH);
  let seconds = 0;
  for (; player.speed > 0.3 && seconds < 20; seconds += DT) stepPlayer(player, park(player, laneCenter(1)), DT, env);
  return { player, seconds };
};

const assertParked = ({ player, seconds }, what) => {
  assert.ok(Math.abs(player.s - BERTH) < 1.5, `${what}: stands at ${player.s}`);
  assert.ok(Math.abs(player.x - laneCenter(1)) < 2, `${what}: ${player.x} m from the middle`);
  assert.ok(Math.abs(player.yaw) < 0.1, `${what}: turned by ${player.yaw}`);
  assert.ok(seconds < 9, `${what}: ${seconds} s`);
};

test('the car stops at the berth from any speed and any lane', () => {
  for (const speed of [15, 40, CAR.cruiseSpeed, CAR.boostSpeed]) {
    for (const lane of [0, 1, 2, 3]) assertParked(arrive({ speed, lane }), `${speed} m/s in lane ${lane}`);
  }
});

test('it also stops there out of a slide and after a crash', () => {
  const slide = (player, env) => {
    const controls = { ...FREE, steer: 1, handbrake: true };
    for (let i = 0; i < 15; i++) stepPlayer(player, controls, DT, env);
  };
  const crash = (side) => (player) => applyImpact(player, { heavy: true, side, bite: 1 });
  assertParked(arrive({ speed: CAR.cruiseSpeed, before: slide }), 'slide');
  assertParked(arrive({ speed: CAR.cruiseSpeed, before: crash(1) }), 'crash on the right');
  assertParked(arrive({ speed: CAR.boostSpeed, lane: 3, before: crash(-1) }), 'crash on the left');
});
