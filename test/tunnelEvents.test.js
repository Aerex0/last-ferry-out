import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { HANDLING, ROAD } from '../src/config.js';
import { createEvents } from '../src/core/events.js';
import { INNER_EDGE } from '../src/hazards/groundPlates.js';
import { COURSE, GREAT, STRAY, createTunnelEvents } from '../src/hazards/tunnelEvents.js';
import { hasVault, metresInside } from '../src/hazards/tunnelRoof.js';
import { LAP_LENGTH } from '../src/world/route.js';
import { createTrack } from '../src/world/track.js';
import { CUT, TUNNEL, bayAt } from '../src/world/tunnel/course.js';
import { vaultAt } from '../src/world/tunnelSection.js';

const DT = 1 / 60;
const EDGE = (ROAD.laneCount * ROAD.laneWidth) / 2;
/** The angle of a slab that hangs straight down. */
const DOWN = Math.PI * 1.5;
const track = createTrack();

/** Chance at its lowest, in the middle and at its highest. */
const CHANCES = [0, 0.5, 1 - Number.EPSILON];

function withChance(chance, action) {
  const { random } = Math;
  Math.random = () => chance;
  try {
    return action();
  } finally {
    Math.random = random;
  }
}

/** Drives through the whole tunnel and notes what happens on the way. */
function driveThrough({ speed = 68, phase = 'running', lap = 0 } = {}) {
  const pieces = [];
  const seen = { falls: new Set(), bursts: new Set(), arches: [], most: 0 };
  const fragments = {
    spawn() {
      pieces.push({ position: new THREE.Vector3(), velocity: new THREE.Vector3() });
      return pieces.at(-1);
    },
  };
  const parts = { bounds: () => new THREE.Box3(new THREE.Vector3(-1, -0.1, -1), new THREE.Vector3(1, 0.1, 1)), add() {} };
  const ctx = { scene: new THREE.Scene(), track, events: createEvents(), particles: { emit() {} } };
  const tunnel = createTunnelEvents(ctx, { parts, fragments });
  const start = lap * LAP_LENGTH + TUNNEL.start - 200;
  for (let s = start; s < start + TUNNEL.length + 400; s += speed * DT) {
    tunnel.update(DT, { s, x: 0, speed }, { phase });
    for (const { s: at, side } of tunnel.falls) seen.falls.add(`${side} ${at}`);
    for (const { s: at, jet } of tunnel.bursts) {
      if (seen.bursts.has(at)) continue;
      seen.bursts.add(at);
      seen.arches.push({ s: at, from: jet.from.clone(), along: jet.along.clone() });
    }
    seen.most = Math.max(seen.most, tunnel.falls.length + tunnel.bursts.length);
  }
  const falls = [...seen.falls].map((key) => key.split(' ').map(Number)).map(([side, s]) => ({ side, s }));
  return { tunnel, pieces, falls, bursts: [...seen.bursts], arches: seen.arches, most: seen.most };
}

/** How far from the middle of the road a piece comes down. */
function landsAt({ position, velocity }) {
  const seconds = Math.sqrt((2 * position.y) / HANDLING.gravity);
  const ground = position.clone().addScaledVector(velocity, seconds).setY(0);
  const middle = new THREE.Vector3();
  let nearest = Infinity;
  for (let s = TUNNEL.start - 20; s < TUNNEL.start + TUNNEL.length + 20; s += 0.25) nearest = Math.min(nearest, track.toWorld(s, 0, 0, middle).distanceTo(ground));
  return nearest;
}

test('there is a vault in the tunnel except where the roof is open', () => {
  assert.ok(!hasVault(TUNNEL.start - 1) && !hasVault(TUNNEL.start + TUNNEL.length + 1));
  assert.ok(hasVault(TUNNEL.start + 300) && hasVault(TUNNEL.start + 300 + LAP_LENGTH));
  assert.ok(!hasVault(TUNNEL.start + (CUT.from + CUT.to) / 2));
  assert.ok(hasVault(TUNNEL.start + CUT.from - 5) && !hasVault(TUNNEL.start + CUT.from - 5, 10));
});

test('the same events happen on every drive, whatever the speed and the lap', () => {
  for (const chance of CHANCES) {
    for (const speed of [20, 68, 85]) {
      for (const lap of [0, 1]) {
        const { falls, bursts, most } = withChance(chance, () => driveThrough({ speed, lap }));
        const label = `at ${speed} m/s on lap ${lap} with chance ${chance}`;
        assert.equal(falls.length, COURSE.fall.length + 2, `${falls.length} falls ${label}`);
        assert.equal(bursts.length, COURSE.burst.length, `${bursts.length} bursts ${label}`);
        assert.ok(most <= 4, `${most} at once ${label}`);
      }
    }
  }
});

test('the vault comes down on both sides right before the open roof', () => {
  for (const chance of CHANCES) {
    const great = withChance(chance, () => driveThrough()).falls.filter(({ s }) => Math.abs(metresInside(s) - GREAT) < 1);
    assert.deepEqual(great.map(({ side }) => side).sort(), [-1, 1]);
  }
});

test('events keep clear of the portals, the open roof and the lay-bys', () => {
  for (const [kind, places] of Object.entries(COURSE)) {
    for (const at of places) {
      for (const metres of [at - STRAY, at + STRAY]) {
        const s = TUNNEL.start + metres;
        assert.ok(hasVault(s, 9), `${kind} at ${metres}`);
        if (kind === 'burst') assert.ok(!bayAt(s, -1, 9) && !bayAt(s, 1, 9), `a pipe at ${metres}`);
      }
    }
  }
});

test('pieces of the vault come down beside the lanes', () => {
  const { pieces } = driveThrough();
  assert.ok(pieces.length > 60);
  for (const piece of pieces.slice(0, 80)) {
    const x = landsAt(piece);
    assert.ok(x > INNER_EDGE + 0.3 && x < 9.2, `${x}`);
  }
});

test('the water of a burst pipe passes high over all lanes, from wall to wall', () => {
  const middle = new THREE.Vector3();
  for (const { s, from, along } of CHANCES.flatMap((chance) => withChance(chance, () => driveThrough()).arches)) {
    track.toWorld(s, 0, 0, middle);
    for (let seconds = 0; seconds < along.w; seconds += 0.02) {
      const [x, z] = [from.x + along.x * seconds, from.z + along.z * seconds];
      const y = from.y + along.y * seconds - (HANDLING.gravity / 2) * seconds ** 2;
      const across = Math.hypot(x - middle.x, z - middle.z);
      assert.ok(y < vaultAt(Math.min(across, 8.9)).y, `${y} m high at ${across}`);
      if (across < EDGE) assert.ok(y > 3.2, `${y} m high at ${across}`);
    }
  }
});

test('a loose slab comes to hang down at any number of pictures a second', () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 10]) {
    const { tunnel } = driveThrough();
    const hanging = { angle: Math.PI + 0.2, speed: 0 };
    tunnel.falls.push({ s: 0, side: 1, age: 0, pieces: [], hanging, owed: 0, sparked: 9, thudded: 9 });
    let furthest = 0;
    for (let seconds = 0; seconds < 6; seconds += dt) {
      tunnel.update(dt, { s: 0, x: 0, speed: 0 }, { phase: 'over' });
      furthest = Math.max(furthest, hanging.angle);
    }
    assert.ok(furthest > 5 && furthest < 6 && Math.abs(hanging.angle - DOWN) < 0.1, `${furthest}, then ${hanging.angle} at ${dt} s`);
  }
});

test('nothing happens after the run, and a reset clears everything', () => {
  assert.equal(driveThrough({ phase: 'over' }).falls.length, 0);
  const { tunnel } = driveThrough();
  tunnel.reset();
  assert.equal(tunnel.falls.length + tunnel.bursts.length, 0);
});
