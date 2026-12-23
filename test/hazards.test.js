import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CAR, HITS, ROAD, laneCenter } from '../src/config.js';
import { OBSTACLES, ZONE_TYPES, footprint } from '../src/hazards/catalog.js';
import { deflection, separation, sweptHit } from '../src/hazards/collision.js';
import { createHazards } from '../src/hazards/hazards.js';
import { FIRST_ROW, MIN_ROW_SPACING, createSpawnPlan, keepClearMask } from '../src/hazards/spawnPlan.js';
import { createEvents } from '../src/core/events.js';
import { createPlayer, launch, placePlayer, stepPlayer } from '../src/vehicle/physics.js';
import { LAP_LENGTH, zoneAt } from '../src/world/route.js';
import { createTrack } from '../src/world/track.js';

const rowsFor = (seed, difficulty, count = 300) => {
  const plan = createSpawnPlan(seed);
  return Array.from({ length: count }, () => plan.next(difficulty));
};

test('the plan is deterministic and starts clear', () => {
  assert.deepEqual(rowsFor(7, 0.4), rowsFor(7, 0.4));
  assert.notDeepEqual(rowsFor(7, 0.4), rowsFor(8, 0.4));
  assert.equal(rowsFor(7, 0.4)[0].s, FIRST_ROW);
});

test('there is always a reachable, lane-wide gap', () => {
  for (let seed = 1; seed <= 60; seed++) {
    for (const difficulty of [0, 0.5, 1]) {
      let previous = null;
      for (const row of rowsFor(seed, difficulty)) {
        const solid = row.obstacles.filter((obstacle) => obstacle.type !== 'ramp');
        for (const obstacle of solid) {
          const { halfX } = footprint(obstacle.type, obstacle.angle);
          const clearance = Math.abs(obstacle.x - laneCenter(row.gap)) - halfX - CAR.width / 2;
          assert.ok(clearance > 0.5, `${obstacle.type} blocks the gap at ${row.s}`);
        }
        if (previous) {
          assert.ok(Math.abs(row.gap - previous.gap) <= 1);
          assert.ok(row.s - previous.s >= MIN_ROW_SPACING);
        }
        previous = row;
      }
    }
  }
});

test('after a ramp the same lane stays free until the car has landed', () => {
  const rows = rowsFor(5, 1, 1000);
  const ramps = rows.flatMap((row, i) => (row.obstacles.some(({ type }) => type === 'ramp') ? [i] : []));
  assert.ok(ramps.length > 20);
  for (const i of ramps.filter((index) => index + 2 < rows.length)) {
    assert.equal(rows[i + 1].gap, rows[i].gap);
    assert.equal(rows[i + 2].gap, rows[i].gap);
  }
});

/** Drives one lap in the free lanes, turning in only `reaction` seconds after passing a row; returns what it hit. */
function followFreeLanes(seed, difficulty, { boost, reaction }) {
  const track = createTrack();
  const events = createEvents();
  const plan = createSpawnPlan(seed);
  const rows = [];
  while (plan.nextS < LAP_LENGTH) rows.push(plan.next(difficulty));
  for (const row of rows) {
    row.obstacles = row.obstacles.map((obstacle) => ({ ...OBSTACLES[obstacle.type], ...obstacle }));
    row.end = row.s + Math.max(...row.obstacles.map(({ type, angle }) => (type === 'ramp' ? 0 : footprint(type, angle).halfS)));
  }
  const player = createPlayer();
  placePlayer(player, track, { s: 60, speed: boost ? CAR.boostSpeed : CAR.cruiseSpeed });
  const hits = [];
  let next = 0;
  let wait = 0;
  while (next < rows.length - 1) {
    if (player.s > rows[next].end + CAR.length / 2) {
      next += 1;
      wait = reaction;
    }
    wait -= 1 / 60;
    const aside = laneCenter(rows[next].gap) - (player.x + player.lateralSpeed * 0.2);
    const steer = wait > 0 || Math.abs(aside) < 0.5 ? 0 : Math.sign(aside);
    if (boost) player.boost = 1;
    const { s, x, y } = player;
    stepPlayer(player, { steer, throttle: 1, brake: 0, handbrake: false, boost }, 1 / 60, { track, events });
    for (const obstacle of rows.slice(Math.max(0, next - 1), next + 2).flatMap((row) => row.obstacles)) {
      if (obstacle.hit || !sweptHit(obstacle, s, x, y, player.s, player.x, player.y)) continue;
      obstacle.hit = true;
      if (obstacle.type === 'ramp') launch(player, HITS.ramp.fastest);
      else hits.push(`${obstacle.type} at ${Math.round(obstacle.s)}`);
    }
  }
  return hits;
}

test('the free lanes can be driven at cruise and boost speed, jumps and bends included', () => {
  for (let seed = 1; seed <= 4; seed++) {
    for (const difficulty of [0, 1]) {
      assert.deepEqual(followFreeLanes(seed, difficulty, { boost: false, reaction: 0.3 }), []);
      assert.deepEqual(followFreeLanes(seed, difficulty, { boost: true, reaction: 0.1 }), []);
    }
  }
});

test('obstacles of one row never reach into the next', () => {
  for (const name of Object.keys(OBSTACLES)) {
    const { angle = 0, angleJitter } = OBSTACLES[name];
    assert.ok(footprint(name, angle + angleJitter).halfS * 2 < MIN_ROW_SPACING / 3, name);
  }
});

test('obstacles stay on the road and fit their zone', () => {
  for (const row of rowsFor(3, 1, 500)) {
    const types = ZONE_TYPES[zoneAt(row.s)];
    for (const { type, x } of row.obstacles) {
      assert.ok(Math.abs(x) < ROAD.halfWidth);
      assert.ok(type === 'ramp' || types.light.includes(type) || types.heavy.includes(type), type);
    }
  }
});

test('the lanes on both sides of a transition are kept clear', () => {
  const rows = [
    { s: 100, gap: 1 },
    { s: 160, gap: 2 },
  ];
  assert.equal(keepClearMask(rows, 130), 0b110);
  assert.equal(keepClearMask(rows, 50), 0b10);
  assert.equal(keepClearMask(rows, 200), 0b100);
});

const wall = { s: 100, x: 0, angle: 0, halfWidth: 1.5, halfLength: 0.4, height: 1 };

test('a fast car cannot tunnel through a thin obstacle', () => {
  assert.ok(sweptHit(wall, 96, 0, 0, 104.9, 0, 0));
  assert.ok(!sweptHit(wall, 90, 0, 0, 94.9, 0, 0));
  assert.ok(!sweptHit(wall, 96, 3.6, 0, 104.9, 3.6, 0));
});

test('a jumping car clears low obstacles', () => {
  assert.ok(!sweptHit(wall, 96, 0, 1.2, 104, 0, 1.4));
  assert.ok(sweptHit(wall, 96, 0, 0.5, 104, 0, 0.5));
});

test('a turned obstacle is tested in its own frame', () => {
  const bus = { s: 100, x: 0, angle: 0.5, halfWidth: 1.45, halfLength: 4.75, height: 2.6 };
  assert.ok(sweptHit(bus, 103, -1.6, 0, 103.1, -1.6, 0));
  assert.ok(!sweptHit(bus, 104, 4, 0, 104.1, 4, 0));
});

test('a car in the next lane never touches an obstacle, however it is turned', () => {
  for (const [type, shape] of Object.entries(OBSTACLES)) {
    const { angle = 0, angleJitter, lanes } = shape;
    const beside = ((lanes + 1) * ROAD.laneWidth) / 2;
    for (const turn of [angle + angleJitter, -angle - angleJitter]) {
      const obstacle = { ...shape, s: 100, x: 0, angle: turn };
      assert.ok(!sweptHit(obstacle, 80, beside, 0, 120, beside, 0), type);
      assert.ok(sweptHit(obstacle, 80, 0, 0, 120, 0, 0), type);
    }
  }
});

test('a car is deflected to the nearer side, but never off the road', () => {
  const jersey = { type: 'jersey', s: 100, x: 1.8, angle: 0 };
  assert.equal(deflection(jersey, 2.5, {}).away, 1);
  assert.equal(deflection(jersey, 1.2, {}).away, -1);
  assert.equal(deflection({ ...jersey, x: 5.4 }, 5.8, {}).away, -1);
  assert.ok(deflection(jersey, 4.1, {}).bite < 0.2);
  assert.equal(deflection(jersey, 1.8, {}).bite, 1);
});

function driveThroughTraffic(seconds, boost) {
  const events = createEvents();
  const track = createTrack();
  const hits = [];
  events.on('impact', (hit) => hits.push(hit));
  const ctx = { scene: new THREE.Scene(), track, events, particles: { emit() {} } };
  const hazards = createHazards(ctx);
  const player = createPlayer();
  placePlayer(player, track, { s: 150, speed: CAR.cruiseSpeed });
  const run = { phase: 'running', difficulty: 1 };
  const controls = { steer: 0, throttle: 1, brake: 0, handbrake: false, boost };
  let slowest = Infinity;
  for (let i = 0; i < seconds * 60; i++) {
    stepPlayer(player, controls, 1 / 60, ctx);
    hazards.update(1 / 60, player, run);
    hazards.draw(1 / 60, player, run);
    slowest = Math.min(slowest, player.speed);
  }
  return { hits, player, slowest };
}

test('driving blindly hits both kinds of obstacle and never gets stuck', () => {
  const { hits, player, slowest } = driveThroughTraffic(60, true);
  assert.ok(hits.some(({ heavy }) => heavy) && hits.some(({ heavy }) => !heavy));
  assert.ok(hits.every(({ strength }) => strength > 0 && strength <= 1));
  assert.ok(slowest > 8, `${slowest}`);
  assert.ok(player.s > 150 + 60 * 25, `${player.s}`);
});

test('an obstacle that was hit is moved out of the car, never off the road', () => {
  const push = { s: 0, x: 0 };
  for (const type of ['rock', 'slab', 'jersey', 'bus']) {
    for (const angle of [0, 0.3, 1.2]) {
      for (const x of [-7, 0, 7]) {
        const obstacle = { ...OBSTACLES[type], s: 103, x, angle };
        for (let i = 0; i < 4 && separation(obstacle, 100, x * 0.9, 0, push); i++) {
          obstacle.s += push.s;
          obstacle.x += push.x;
        }
        const label = `${type} at ${x}, angle ${angle}`;
        assert.ok(!separation(obstacle, 100, x * 0.9, 0, push) || Math.hypot(push.s, push.x) < 1e-6, label);
        assert.ok(Math.abs(obstacle.x) <= ROAD.halfWidth + 1e-9, label);
      }
    }
  }
  assert.ok(!separation({ ...OBSTACLES.rock, s: 100, x: 0, angle: 0 }, 100, 0, 3, push));
});
