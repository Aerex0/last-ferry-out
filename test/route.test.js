import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BERTH, CHECKPOINTS, FINISH_LINE, LAP_LENGTH, LEGS, legAt, pastArrival, routeProgress, sampleAtmosphere, stageAt, waterDepthAt } from '../src/world/route.js';
import { createTrack } from '../src/world/track.js';

test('legs are contiguous and repeat every lap', () => {
  assert.equal(legAt(0).leg.name, 'MARKET STREET');
  assert.equal(legAt(LEGS[0].length).leg.name, 'HARROW TUNNEL');
  const second = legAt(LAP_LENGTH);
  assert.equal(second.index, LEGS.length);
  assert.equal(second.start, LAP_LENGTH);
});

test('stages end at the checkpoints, and the first one of a lap begins behind the finish line', () => {
  assert.deepEqual(CHECKPOINTS.map((at) => stageAt(at - 1).end), CHECKPOINTS);
  assert.equal(CHECKPOINTS.at(-1), FINISH_LINE);
  const next = stageAt(FINISH_LINE);
  assert.deepEqual([next.index, next.leg, next.start, next.end], [0, LEGS[0], FINISH_LINE, LAP_LENGTH + LEGS[0].length]);
  assert.deepEqual(stageAt(LAP_LENGTH + 10), next);
});

test('progress runs from the start to the finish line and begins again behind it', () => {
  assert.equal(routeProgress(-5), 0);
  assert.equal(routeProgress(FINISH_LINE / 2), 0.5);
  assert.ok(routeProgress(FINISH_LINE - 1) > 0.999);
  assert.equal(routeProgress(BERTH), 0);
  assert.equal(routeProgress(LAP_LENGTH + FINISH_LINE / 2), 0.5);
});

test('the road is free from just before the finish line until the next lap has begun', () => {
  assert.equal(pastArrival(FINISH_LINE - 60), FINISH_LINE - 60);
  for (const s of [FINISH_LINE - 40, FINISH_LINE, BERTH, LAP_LENGTH, LAP_LENGTH + 30]) assert.equal(pastArrival(s), LAP_LENGTH + 40);
  assert.equal(pastArrival(LAP_LENGTH + 41), LAP_LENGTH + 41);
  assert.equal(pastArrival(LAP_LENGTH + BERTH), 2 * LAP_LENGTH + 40);
});

test('atmosphere is continuous across a leg boundary', () => {
  const boundary = LEGS[0].length;
  const before = sampleAtmosphere(boundary - 0.01);
  const after = sampleAtmosphere(boundary + 0.01);
  assert.ok(Math.abs(before.fogDensity - after.fogDensity) < 1e-5);
});

test('the city, the tunnel and the harbour have floods, the boulevard and both ends of the tunnel are dry', () => {
  const deepest = (from, to) => Array.from({ length: Math.floor((to - from) / 2) }, (_, i) => waterDepthAt(from + i * 2)).reduce((most, depth) => Math.max(most, depth), 0);
  const [downtown, tunnel, boulevard] = LEGS.map(({ length }) => length);
  const [mouth, exit, quay] = [downtown, downtown + tunnel, downtown + tunnel + boulevard];
  assert.deepEqual([deepest(0, mouth), deepest(mouth, exit), deepest(quay, LAP_LENGTH - 400)].map((depth) => depth > 0.1), [true, true, true]);
  assert.deepEqual([deepest(mouth, mouth + 380), deepest(mouth + 560, exit), deepest(exit, quay)], [0, 0, 0]);
});

test('track is continuous and x offsets are perpendicular', () => {
  const track = createTrack();
  for (let s = -20; s < 6000; s += 7) {
    const a = track.toWorld(s, 0, 0, {});
    const b = track.toWorld(s + 1, 0, 0, {});
    const step = Math.hypot(b.x - a.x, b.z - a.z);
    assert.ok(Math.abs(step - 1) < 0.02, `step ${step} at ${s}`);
    const right = track.toWorld(s, 5, 0, {});
    assert.ok(Math.abs(Math.hypot(right.x - a.x, right.z - a.z) - 5) < 1e-9);
  }
});

test('the road bends gently and joins up across laps', () => {
  const track = createTrack();
  for (let s = 0; s < LAP_LENGTH + 100; s += 5) {
    assert.ok(Math.abs(track.yaw(s)) <= 0.6, `yaw ${track.yaw(s)} at ${s}`);
    const turn = Math.abs(track.yaw(s + 5) - track.yaw(s));
    assert.ok(turn < 5 / 180, `radius ${5 / turn} at ${s}`);
  }
});

test('the light never jumps, not even where a lap ends', () => {
  for (let s = 0; s < LAP_LENGTH + 200; s += 2) {
    const [here, next] = [sampleAtmosphere(s), sampleAtmosphere(s + 2)];
    for (const [field, value] of Object.entries(here)) {
      if (typeof value === 'string' || field === 'skyBlend') continue;
      const [from, to] = [[value].flat(), [next[field]].flat()];
      from.forEach((number, i) => assert.ok(Math.abs(to[i] - number) < 0.12 * Math.max(1, Math.abs(number)), `${field} at ${s}`));
    }
  }
});

test('sky photos fade into each other slowly under the open sky', () => {
  const shareOf = ({ sky, nextSky, skyBlend }, name) => (sky === name ? 1 - skyBlend : 0) + (nextSky === name ? skyBlend : 0);
  for (let s = 0; s < LAP_LENGTH + 200; s += 2) {
    const [here, next] = [sampleAtmosphere(s), sampleAtmosphere(s + 2)];
    for (const name of ['downtown', 'boulevard', 'harbor']) assert.ok(Math.abs(shareOf(next, name) - shareOf(here, name)) < 0.04, `${name} at ${s}`);
  }
});
