import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { VIEW } from '../src/config.js';
import { BEACH, FIRES, LAND, stretchesIn } from '../src/world/boulevard/course.js';
import { lettering } from '../src/world/boulevard/lettering.js';
import { WALLS } from '../src/world/boulevard/paintedWalls.js';
import { copiesOf } from '../src/world/boulevard/parts.js';
import { createStormTexture } from '../src/world/boulevard/stormTexture.js';
import { STREET_BUILDINGS, footprintOf } from '../src/world/buildings/buildingPlans.js';
import { BURSTS } from '../src/world/buildings/burstPlan.js';
import { box, merge } from '../src/world/geometry.js';
import { legAt } from '../src/world/route.js';

const LEG = legAt(3000);
const LENGTH = LEG.end - LEG.start;

const chunkAt = (from) => ({ from, to: from + VIEW.chunkLength, length: VIEW.chunkLength, legStart: LEG.start });
const boundsOf = (parts) => {
  const { min, max } = new THREE.Box3().setFromObject(new THREE.Mesh(merge(parts)));
  return { min, max };
};

test('both sides of the boulevard are planned from its beginning to its end', () => {
  for (const course of [LAND, BEACH]) {
    const ends = course.map(({ until }) => until);
    assert.deepEqual(ends, [...new Set(ends)].sort((a, b) => a - b));
    assert.equal(ends.at(-1), LENGTH);
  }
  for (const { at } of FIRES) assert.ok(at > 0 && at < LENGTH);
});

test('the stretches in a chunk follow each other and fill it', () => {
  for (let from = LEG.start; from + VIEW.chunkLength <= LEG.end; from += VIEW.chunkLength) {
    const chunk = chunkAt(from);
    const parts = stretchesIn(LAND, chunk).map(([, part]) => part);
    assert.equal(parts[0].from, chunk.from);
    assert.equal(parts.at(-1).to, chunk.to);
    for (let i = 1; i < parts.length; i++) assert.equal(parts[i].from, parts[i - 1].to);
    assert.equal(parts.reduce((sum, { length }) => sum + length, 0), VIEW.chunkLength);
  }
});

test('a painted wall belongs to a building of its own, in full view and within one chunk', () => {
  LAND.forEach(({ until, row, advert }, i) => {
    if (!advert) return;
    const from = LAND[i - 1].until;
    assert.equal(Math.floor(from / VIEW.chunkLength), Math.floor((until - 1) / VIEW.chunkLength), advert);
    assert.deepEqual(row.buildings, [WALLS[advert].building]);
    assert.ok(footprintOf(STREET_BUILDINGS[row.buildings[0]]).width <= until - from, advert);
    assert.equal(LAND[i - 1].row, null, `${advert} is hidden behind a neighbour`);
  });
});

test('every front that is going to burst stands in a row of buildings', () => {
  for (const { s, side, building } of BURSTS) {
    if (side < 0 || s < LEG.start || s >= LEG.end) continue;
    const at = s - LEG.start;
    const { row } = LAND.find(({ until }) => until > at);
    assert.ok(row, `open ground at ${at}`);
    const { until } = LAND.find((stretch) => stretch.until > at);
    assert.ok(at + footprintOf(STREET_BUILDINGS[building]).width <= until, `${building} at ${at} is cut off`);
  }
});

test('letters stand on their line, centred, and as high as asked', () => {
  const { min, max } = boundsOf(lettering('HOTEL', 2, '#ffffff', { weight: 0.1, depth: 0.1 }));
  assert.ok(Math.abs(min.x + max.x) < 1e-6);
  assert.ok(min.y >= -0.11 && min.y <= 0);
  assert.ok(max.y >= 2 && max.y <= 2.11);
  assert.ok(max.z <= 1e-6 && min.z >= -0.2 - 1e-6);
});

test('copies of a shape lie where they are put', () => {
  const shape = box(1, 2, 1, 0, 1, 0, '#ffffff');
  const { min, max } = boundsOf([copiesOf(shape, [{ x: -5 }, { x: 5, y: 1, size: 2 }])]);
  assert.deepEqual([min.x, min.y, max.x, max.y], [-5.5, 0, 6, 5]);
});

test('the storm begins with a steep front and leaves the sky above it clear', () => {
  const { width, height, data } = createStormTexture().image;
  const thickness = (u, v) => data[(Math.floor(v * height) * width + Math.floor(u * width)) * 4 + 3];
  assert.equal(thickness(0, 0.05), 0);
  assert.equal(thickness(0.12, 0.3), 255);
  for (let u = 0; u < 1; u += 0.01) assert.equal(thickness(u, 0.995), 0);
});
