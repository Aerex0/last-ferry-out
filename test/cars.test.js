import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { FIRST_PART } from '../src/hazards/bodywork.js';
import { buildCar } from '../src/hazards/carBody.js';
import { crashed } from '../src/hazards/carDamage.js';
import { WINDOW } from '../src/hazards/carFinishes.js';
import { beside } from '../src/hazards/carNets.js';
import { PARTS } from '../src/hazards/carShader.js';
import { panelGaps } from '../src/hazards/panelGaps.js';
import { createWrecks } from '../src/hazards/vehicleModels.js';
import { vehicleKinds } from '../src/world/scenery/vehicles.js';

const BODIES = ['saloon', 'hatchback', 'van'];
/** Most triangles of a car at each level of detail. */
const BUDGET = [11500, 6000, 1500];
/** Places that a vertex shader can read attributes from. */
const ATTRIBUTE_SLOTS = 16;

const sizeOf = (geometry) => {
  geometry.computeBoundingBox();
  return geometry.boundingBox;
};
const partsOf = ({ attributes: { photo } }) => new Set(Array.from({ length: photo.count }, (_, i) => photo.getZ(i) - FIRST_PART));

test('every car is as large as a real one and stands on its wheels', () => {
  for (const body of BODIES) {
    for (const level of [0, 1, 2]) {
      const { min, max } = sizeOf(buildCar(body, level));
      assert.ok(max.z - min.z > 4.2 && max.z - min.z < 4.6, `${body} ${level}: ${max.z - min.z} m long`);
      assert.ok(max.y > 1.35 && max.y < 1.9, `${body} ${level}: ${max.y} m high`);
      assert.ok(max.x < 1.1 && Math.abs(max.x + min.x) < 0.01, `${body} ${level}: ${max.x} m to its side`);
      assert.ok(Math.abs(min.y) < 0.03, `${body} ${level}: its wheels end at ${min.y} m`);
    }
  }
});

test('cars get simpler with distance and stay within their budget', () => {
  for (const [name, levels] of Object.entries(createWrecks())) {
    if (!Array.isArray(levels)) continue;
    const triangles = levels.map(({ index }) => index.count / 3);
    triangles.forEach((count, level) => assert.ok(count < BUDGET[level], `${name} ${level}: ${count} triangles`));
    assert.ok(triangles[0] > triangles[1] && triangles[1] > triangles[2], name);
  }
});

test('all bodies have the same vertices in the same order, so that one shape can carry them all', () => {
  for (const level of [0, 1, 2]) {
    const [first, ...others] = BODIES.map((body) => buildCar(body, level));
    for (const other of others) {
      assert.deepEqual(other.index.array, first.index.array);
      for (const name of ['color', 'photo', 'skin']) assert.equal(other.attributes[name].count, first.attributes[name].count);
    }
  }
});

test('every vertex is a real place with a direction, also on bent metal', () => {
  for (const levels of Object.values(createWrecks()).filter(Array.isArray)) {
    for (const { attributes } of levels) {
      for (const { array } of Object.values(attributes)) assert.ok(array.every(Number.isFinite));
      const { normal } = attributes;
      for (let i = 0; i < normal.count; i++) assert.ok(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) < 0.01);
    }
  }
});

test('a crash shortens the car and scrapes only the paint that it bends', () => {
  const [whole, bent] = [undefined, crashed].map((move) => buildCar('saloon', 0, { move }));
  assert.ok(sizeOf(bent).min.z > sizeOf(whole).min.z + 0.1);
  const { position, skin } = bent.attributes;
  const wear = (isThere) => Math.max(...Array.from({ length: position.count }, (_, i) => (skin.getZ(i) === 1 && isThere(position.getZ(i)) ? skin.getX(i) : 0)));
  assert.ok(wear((z) => z < -1.9) > 0.8);
  assert.ok(wear((z) => z > 1.5) < 0.05);
});

test('a burnt car keeps no paint, lamps or tyres', () => {
  const burnt = buildCar('saloon', 0, { worn: 2, windows: { windscreen: WINDOW.burnt } });
  const { skin } = burnt.attributes;
  assert.ok(Array.from({ length: skin.count }, (_, i) => skin.getZ(i)).every((tinted) => tinted === 0));
  assert.ok(![PARTS.headlamp, PARTS.tailLamp, PARTS.plate].some((part) => partsOf(burnt).has(part)));
  assert.ok(sizeOf(burnt).min.y > 0.1);
});

test('the picture of the gaps knows the edge of the front door from its middle', () => {
  const { image: { data, width } } = panelGaps();
  const nearestToEdge = (z, y) => {
    const at = (Math.floor((y - 0.1) / 0.0117) * width + Math.floor(beside(z) / 0.0117)) * 4;
    return Math.abs(data[at] - 128) / 2000;
  };
  assert.ok(nearestToEdge(0.3, 0.7) < 0.01);
  assert.ok(nearestToEdge(-0.3, 0.7) > 0.06);
});

test('cars beside the road fit into the attributes of one draw call', () => {
  const { car, wreckedCar, burntCar } = vehicleKinds({ uniforms: {}, materials: { prop: new THREE.MeshBasicMaterial() } });
  for (const { levels, attributes } of [car, wreckedCar, burntCar]) {
    assert.equal(levels.length, 3);
    const perInstance = 5 + Object.keys(attributes).length;
    assert.ok(Object.keys(levels[0].attributes).length + perInstance <= ATTRIBUTE_SLOTS);
  }
});
