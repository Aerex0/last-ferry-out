import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LAP_LENGTH, LEGS, legAt, sampleAtmosphere, waterDepthAt } from '../src/world/route.js';
import { createTrack } from '../src/world/track.js';

test('legs are contiguous and repeat every lap', () => {
  assert.equal(legAt(0).leg.name, 'MARKET STREET');
  assert.equal(legAt(LEGS[0].length).leg.name, 'BAY TUNNEL');
  const second = legAt(LAP_LENGTH);
  assert.equal(second.index, LEGS.length);
  assert.equal(second.start, LAP_LENGTH);
});

test('atmosphere is continuous across a leg boundary', () => {
  const boundary = LEGS[0].length;
  const before = sampleAtmosphere(boundary - 0.01);
  const after = sampleAtmosphere(boundary + 0.01);
  assert.ok(Math.abs(before.fogDensity - after.fogDensity) < 1e-5);
});

test('floods only happen in wet zones', () => {
  let wettest = 0;
  for (let s = 0; s < LEGS[0].length; s += 2) wettest = Math.max(wettest, waterDepthAt(s));
  assert.ok(wettest > 0.1);
  assert.equal(waterDepthAt(LEGS[0].length + 500), 0);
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
      if (field === 'zone') continue;
      const [from, to] = [[value].flat(), [next[field]].flat()];
      from.forEach((number, i) => assert.ok(Math.abs(to[i] - number) < 0.12 * Math.max(1, Math.abs(number)), `${field} at ${s}`));
    }
  }
});
