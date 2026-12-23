import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR, ROAD, laneCenter } from '../src/config.js';
import { OBSTACLES, ZONE_TYPES, footprint } from '../src/hazards/catalog.js';
import { sweptHit } from '../src/hazards/collision.js';
import { FIRST_ROW, MIN_ROW_SPACING, createSpawnPlan, keepClearMask } from '../src/hazards/spawnPlan.js';
import { zoneAt } from '../src/world/route.js';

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
          assert.ok(clearance > 0, `${obstacle.type} blocks the gap at ${row.s}`);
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
