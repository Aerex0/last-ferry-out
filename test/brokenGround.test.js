import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CHASE_CAMERA } from '../src/config.js';
import { createEvents } from '../src/core/events.js';
import { createRandom } from '../src/core/math.js';
import { createCrackJolts } from '../src/hazards/crackJolts.js';
import { createGroundBreaks } from '../src/hazards/groundBreaks.js';
import { createFront, createGroundClocks, stretchAt } from '../src/hazards/groundClocks.js';
import { drawPlates, PICTURE } from '../src/hazards/groundPicture.js';
import { createPlates, INNER_EDGE, PATTERN, STRIPS } from '../src/hazards/groundPlates.js';
import { STRETCHES } from '../src/hazards/groundShader.js';
import { createSinkingProps } from '../src/hazards/sinkingProps.js';
import { createStreetBreak } from '../src/hazards/streetBreak.js';
import { burstBetween } from '../src/world/buildings/burstPlan.js';
import { FINISH_LINE, LAP_LENGTH } from '../src/world/route.js';
import { SLOT_COUNT } from '../src/world/streaming.js';
import { createTrack } from '../src/world/track.js';

const { length } = PATTERN;
const PLATES = createPlates();
const STEP = 1 / 60;

const areaOf = (outline) => Math.abs(outline.reduce((sum, a, i) => {
  const b = outline[(i + 1) % outline.length];
  return sum + (a.x * b.s - b.x * a.s) / 2;
}, 0));

test('the plates cover the ground without gaps', () => {
  for (const [name, { from, to }] of Object.entries(STRIPS)) {
    const covered = PLATES[name].reduce((sum, { outline }) => sum + areaOf(outline), 0);
    assert.ok(Math.abs(covered / ((to - from) * length) - 1) < 0.01, `${name}: ${covered}`);
  }
});

test('nothing beside the road comes loose where the car can be', () => {
  for (const { outline } of [...PLATES.left, ...PLATES.right]) for (const { x } of outline) assert.ok(Math.abs(x) >= INNER_EDGE - 1e-9);
});

test('the picture shows every plate at its middle', () => {
  const pixels = drawPlates(PLATES);
  for (const { number, x, s, isLoose } of Object.values(PLATES).flat()) {
    if (Math.abs(x) > PATTERN.half - 0.2) continue;
    const row = Math.floor((s / length) * PICTURE.along);
    const column = Math.floor((x / (2 * PATTERN.half) + 0.5) * PICTURE.across);
    const at = (row * PICTURE.across + column) * 4;
    const [shown, middle, , looseness] = pixels.subarray(at, at + 4);
    assert.deepEqual([shown, middle, looseness > 252], [number, Math.floor((s / length) * 255), isLoose]);
  }
});

test('a break runs through a stretch and leaves the next one whole', () => {
  const clocks = createGroundClocks();
  const front = createFront(clocks, 'left');
  front.start(3 * length, 40, 1);
  clocks.advance(0.25);
  assert.ok(clocks.ageOf(3, 'left', { s: 5, number: 0 }) > 0);
  assert.ok(clocks.ageOf(3, 'left', { s: 15, number: 0 }) < 0);
  assert.ok(!clocks.isBreaking(4, 'left') && !clocks.isBreaking(3, 'right'));
  assert.ok(!clocks.isBreaking(3 + STRETCHES, 'left'));
});

test('a break that comes towards the car reaches the far end of a stretch first', () => {
  const clocks = createGroundClocks();
  createFront(clocks, 'left').start(4 * length - 0.01, -40, 1);
  clocks.advance(0.25);
  assert.ok(clocks.ageOf(3, 'left', { s: 15, number: 0 }) > 0);
  assert.ok(clocks.ageOf(3, 'left', { s: 5, number: 0 }) < 0);
});

/** Drives at a steady speed and returns every stretch that broke, with where the car was. */
function driveAlong(from, to, seed, speed = 66) {
  const clocks = createGroundClocks();
  const breaks = createGroundBreaks(clocks, createRandom(seed));
  const player = { s: from, speed };
  const broken = new Map();
  let calm = 0;
  let longestCalm = 0;
  while (player.s < to) {
    player.s += speed * STEP;
    clocks.advance(STEP);
    breaks.update(STEP, player, 0);
    calm = breaks.tears.some(({ fronts }) => fronts.some((front) => front.isRunning)) ? 0 : calm + STEP;
    longestCalm = Math.max(longestCalm, calm);
    for (const lane of ['left', 'right', 'cracks']) {
      for (let stretch = stretchAt(player.s) - 4; stretch < stretchAt(player.s) + 11; stretch++) {
        const key = `${lane} ${stretch}`;
        if (!broken.has(key) && clocks.isBreaking(stretch, lane)) broken.set(key, { lane, stretch, s: stretch * length, ahead: stretch * length - player.s });
      }
    }
  }
  return { broken: [...broken.values()], longestCalm };
}

test('breaks come in events all along the route, but not at the start and not at the ferry', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const { broken, longestCalm } = driveAlong(0, LAP_LENGTH + 400, seed);
    assert.ok(broken.length > 120, `${broken.length} stretches`);
    assert.ok(longestCalm > 2, `${longestCalm} s of calm`);
    assert.ok(broken.every(({ s }) => s > 130));
    assert.ok(!broken.some(({ s }) => s + length > FINISH_LINE && s < LAP_LENGTH - length), 'broken ground where the car arrives');
  }
});

test('the whole street gives way in front of the collapse, but never under the camera', () => {
  for (const speed of [0, 20, 80]) {
    const clocks = createGroundClocks();
    const street = createStreetBreak(clocks);
    const player = { s: 1000, speed };
    for (let gap = 60; gap > 1; gap -= 0.2) {
      player.s += speed * STEP;
      clocks.advance(STEP);
      street.update(player, player.s - gap);
      for (const lane of ['left', 'road', 'right']) {
        const loose = Array.from({ length: 12 }, (_, i) => stretchAt(player.s) - 7 + i).filter((stretch) => clocks.isBreaking(stretch, lane));
        const last = (Math.max(...loose) + 1) * length;
        assert.ok(loose.length && last < player.s - CHASE_CAMERA.distance[1] - 2, `${lane} breaks up to ${last} with the car at ${player.s}`);
        if (gap < 24) assert.ok(last > player.s - 34, `${lane} still whole at ${last} with the car at ${player.s}`);
      }
    }
  }
});

test('the car is shaken where the lanes have cracked, and only there', () => {
  const clocks = createGroundClocks();
  const events = createEvents();
  const jolts = [];
  events.on('jolt', ({ strength, side }) => jolts.push({ s: player.s, strength, side }));
  const jolt = createCrackJolts(events, { clocks, plates: PLATES });
  const player = { s: 100, x: 1.8, speed: 66, grounded: true };
  for (let stretch = 10; stretch < 15; stretch++) clocks.enter('cracks', stretch * length, stretch, 66, 1);
  clocks.advance(5);
  for (; player.s < 400; player.s += player.speed * STEP) jolt(player);
  assert.ok(jolts.length >= 5 && jolts.length < 60, `${jolts.length} jolts`);
  assert.ok(jolts.every(({ s, strength, side }) => s > 199 && s < 301 && strength > 0 && strength <= 1 && Math.abs(side) === 1));
  jolts.length = 0;
  for (Object.assign(player, { s: 200, grounded: false }); player.s < 300; player.s += player.speed * STEP) jolt(player);
  assert.equal(jolts.length, 0);
});

test('cracks go along with every break beside the road', () => {
  const { broken } = driveAlong(0, 3000, 3);
  const cracked = new Set(broken.filter(({ lane }) => lane === 'cracks').map(({ stretch }) => stretch));
  for (const { lane, stretch } of broken) if (lane !== 'cracks') assert.ok(cracked.has(stretch));
});

test('the ground in front of a bursting building stays whole, but for the great moments', () => {
  let shared = 0;
  for (let seed = 1; seed <= 6; seed++) {
    for (const { lane, s } of driveAlong(0, 6000, seed).broken) {
      const burst = lane !== 'cracks' && burstBetween(s, s + length, { left: -1, right: 1 }[lane]);
      if (!burst) continue;
      assert.ok([1171, 4591].some((at) => Math.abs(burst.s - at) < 1), `a break at the burst at ${burst.s}`);
      shared += 1;
    }
  }
  assert.ok(shared > 0);
});

/** Things beside a street whose left side breaks at s = 100, with a pool that only remembers where they are. */
function standBeside(things) {
  const track = createTrack();
  const clocks = createGroundClocks();
  const standing = Array.from({ length: SLOT_COUNT }, () => []);
  const matrices = things.map(({ s, x, y = 0 }) => new THREE.Matrix4().setPosition(track.toWorld(s, x, y, new THREE.Vector3())));
  standing[1] = things.map(({ y = 0, ...thing }, index) => ({ y, ...thing, index }));
  const pool = {
    read: (_kind, _slot, index, target) => target.copy(matrices[index]),
    move: (_kind, _slot, index, matrix) => matrices[index].copy(matrix),
  };
  const props = createSinkingProps(track, { clocks, plates: PLATES }, pool, standing);
  const before = matrices.map((matrix) => matrix.clone());
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += STEP) {
      clocks.advance(STEP);
      props.update(100);
    }
  };
  return {
    clocks, standing, props, run, matrices,
    breakLeft: () => createFront(clocks, 'left').start(100, 60, 1),
    putBack: () => matrices.forEach((matrix, i) => matrix.copy(before[i])),
    hasMoved: (index) => !matrices[index].equals(before[index]),
    sunkBy: (index) => before[index].elements[13] - matrices[index].elements[13],
  };
}

const LAMP = { kind: 'lamp', s: 108, x: -10.4 };

test('what stands beside the road sinks with the ground under it', () => {
  const street = standBeside([LAMP, { ...LAMP, x: 10.4 }, { ...LAMP, s: 130 }]);
  street.breakLeft();
  street.run(3);
  assert.ok(street.sunkBy(0) > 0.2);
  assert.ok(!street.hasMoved(1) && !street.hasMoved(2));
});

test('nothing over or on the lanes moves when a side breaks', () => {
  const street = standBeside([{ kind: 'tramWires', s: 108, x: 0, y: 0 }, { kind: 'gantry', s: 108, x: 0, y: 0 }, { kind: 'cone', s: 108, x: -7.5 }]);
  street.breakLeft();
  street.run(3);
  assert.deepEqual([0, 1, 2].filter(street.hasMoved), []);
});

test('what hangs on a lamp goes with it, and leaves on the ground are gone', () => {
  const street = standBeside([LAMP, { kind: 'glow', s: 108, x: -9.1, y: 7.2 }, { kind: 'leafLitter', s: 108, x: -12.4 }]);
  street.breakLeft();
  street.run(3);
  assert.ok(street.hasMoved(1));
  assert.equal(street.matrices[2].determinant(), 0);
});

test('a chunk that has been built anew keeps its things where they stand', () => {
  const street = standBeside([LAMP]);
  street.breakLeft();
  street.run(0.5);
  street.standing[1] = [{ ...LAMP, y: 0, index: 0 }];
  street.matrices[0].identity();
  street.run(2);
  assert.ok(street.matrices[0].equals(new THREE.Matrix4()));
});

test('after a reset everything can sink again', () => {
  const street = standBeside([LAMP]);
  for (let run = 0; run < 2; run++) {
    street.putBack();
    street.breakLeft();
    street.run(3);
    assert.ok(street.sunkBy(0) > 0.2, `run ${run + 1}`);
    street.clocks.clear();
    street.props.reset();
  }
});
