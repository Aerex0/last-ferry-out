import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { VIEW } from '../src/config.js';
import { createRandom } from '../src/core/math.js';
import { createBursts } from '../src/world/bursts.js';
import { footprintOf, STREET_BUILDINGS } from '../src/world/buildings/buildingPlans.js';
import { burstSlot, SLOT_COUNT, SPILL, UNTOUCHED, WARNING } from '../src/world/buildings/burstMotion.js';
import { BURSTS } from '../src/world/buildings/burstPlan.js';
import { createPlug } from '../src/world/buildings/plug.js';
import { legAt } from '../src/world/route.js';
import { SCENERY } from '../src/world/scenery/index.js';
import { ZONES } from '../src/world/zones.js';

const ROAD_EDGE = 7.6;
const NEAREST_BUILDING_LINE = 16;

test('no piece of a front comes to rest on the road', () => {
  for (const [name, plan] of Object.entries(STREET_BUILDINGS)) {
    const plug = createPlug(plan);
    if (!plug) continue;
    const { position, aPiece, aDrop, aShard } = plug.geometry.attributes;
    const [corner, middle, shard] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let nearest = Infinity;
    for (let i = 0; i < position.count; i++) {
      corner.fromBufferAttribute(position, i);
      middle.fromBufferAttribute(aPiece, i);
      shard.fromBufferAttribute(aShard, i);
      const isHanging = aDrop.getY(i) < 0;
      const reach = corner.distanceTo(shard) + (isHanging ? 0 : middle.distanceTo(shard) * SPILL);
      const rest = isHanging ? shard.x : middle.x - aDrop.getZ(i);
      nearest = Math.min(nearest, NEAREST_BUILDING_LINE + footprintOf(plan).depth / 2 + rest - reach);
    }
    assert.ok(nearest > ROAD_EDGE, `${name} reaches ${nearest}`);
  }
});

/** The buildings of the chunk around a lap position. */
function buildingsAround(s) {
  const index = Math.floor(s / VIEW.chunkLength);
  const { leg, start, end } = legAt(s);
  const [from, to] = [Math.max(start, index * VIEW.chunkLength), Math.min(end, (index + 1) * VIEW.chunkLength)];
  const buildings = [];
  const chunk = {
    index, from, to, length: to - from, zone: leg.zone, legStart: start, legEnd: end, random: createRandom(index * 7919 + 1013),
    yaw: () => 0, point: (at, x, y) => new THREE.Vector3(x, y, -at), add() {}, every() {}, fire() {},
    building: (building) => buildings.push(building),
  };
  SCENERY[ZONES[leg.zone].scenery].build(chunk);
  return buildings;
}

test('every planned burst gets its building, whole and in its place', () => {
  for (const { s, side, building } of BURSTS) {
    const found = buildingsAround(s).filter((candidate) => candidate.bursts);
    assert.equal(found.length, 1, `at ${s}`);
    assert.equal(found[0].side, side);
    assert.ok(found[0].isKept);
    assert.equal(found[0].s, s + footprintOf(STREET_BUILDINGS[building]).width / 2);
  }
});

const PIECE = { x: -8, y: 10, z: 0, leaves: 0.5, falls: 1.4, out: 3 };
const createBuilding = (changes) => ({ s: 400, side: 1, x: 16, middleX: 24, height: 20, stretch: 1, isKept: true, bursts: true, pieces: [PIECE], age: UNTOUCHED, ...changes });

function createScene(buildings) {
  const ages = Array.from({ length: SLOT_COUNT / 4 }, () => new THREE.Vector4());
  const puffs = [];
  const landings = [];
  const track = { toWorld: (s, x, y, target) => target.set(x, y, -s) };
  const particles = { emit: (kind, position) => puffs.push({ kind, x: position.x }) };
  const events = { emit: (name, landing) => landings.push({ name, ...landing }) };
  const bursts = createBursts({ track, particles, events }, [buildings], ages);
  const ageOf = ({ s, side }) => ages[burstSlot(s, side) >> 2].getComponent(burstSlot(s, side) & 3);
  /** Drives at 60 m/s for some seconds. */
  const drive = (from, seconds, phase = 'running') => {
    for (let t = 0; t < seconds; t += 1 / 60) bursts.update(1 / 60, { s: from + t * 60, speed: 60 }, { phase });
  };
  return { drive, ageOf, puffs, landings };
}

test('a front holds until the player comes near, warns with dust and then comes down once', () => {
  const building = createBuilding();
  const { drive, ageOf, puffs, landings } = createScene([building]);
  drive(0, 1);
  assert.equal(ageOf(building), UNTOUCHED);
  drive(200, WARNING / 2);
  assert.ok(ageOf(building) < 0 && ageOf(building) > -WARNING);
  assert.ok(puffs.length > 0 && landings.length === 0);
  drive(260, 4);
  assert.ok(ageOf(building) > PIECE.leaves + PIECE.falls);
  assert.equal(landings.length, 1);
  assert.equal(landings[0].x, building.middleX + PIECE.x - PIECE.out);
});

test('a building that only kept its front holds, and so does every front before the run starts', () => {
  const [quiet, waiting] = [createBuilding({ bursts: false }), createBuilding()];
  const still = createScene([quiet]);
  still.drive(200, 4);
  assert.equal(still.ageOf(quiet), UNTOUCHED);
  const title = createScene([waiting]);
  title.drive(200, 4, 'title');
  assert.equal(title.ageOf(waiting), UNTOUCHED);
});

test('no two buildings in view share an age', () => {
  const taken = new Set();
  const inView = VIEW.ahead + VIEW.behind;
  for (let s = 0; s < inView; s += 8) for (const side of [-1, 1]) taken.add(burstSlot(s + 1000, side));
  assert.equal(taken.size, Math.ceil(inView / 8) * 2);
});
