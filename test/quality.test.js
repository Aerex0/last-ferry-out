import assert from 'node:assert/strict';
import test from 'node:test';
import { createGovernor, createQuality, guessRung, measureRefresh, pixelRatioFor } from '../src/core/quality.js';
import { createEvents } from '../src/core/events.js';

const run = (governor, frameTime, seconds) => {
  let rung;
  for (let t = 0; t < seconds; t += frameTime) rung = governor.update(frameTime);
  return rung;
};

test('holds the start rung during warm up', () => {
  assert.equal(run(createGovernor(5, 3), 0.033, 3.5), 3);
});

test('steps down one rung after some slow seconds, and sooner the slower it is', () => {
  const governor = createGovernor(5, 3);
  run(governor, 1 / 60, 5);
  assert.equal(run(governor, 0.02, 1.5), 3);
  assert.equal(run(governor, 0.02, 1.5), 2);
  const overloaded = createGovernor(5, 3);
  run(overloaded, 1 / 60, 5);
  assert.equal(run(overloaded, 0.05, 1.2), 2);
});

test('keeps its detail at any frame rate from 60 up', () => {
  const governor = createGovernor(5, 4);
  for (const rate of [240, 144, 90, 75, 60]) assert.equal(run(governor, 1 / rate, 20), 4);
});

test('a screen that shows 30 or 50 pictures per second is not taken for a slow one', () => {
  assert.equal(run(createGovernor(5, 4, 1 / 30), 1 / 30, 30), 4);
  assert.equal(run(createGovernor(5, 4, 1 / 50), 1 / 50, 30), 4);
  assert.equal(run(createGovernor(5, 4, 1 / 50), 1 / 25, 20), 0);
});

test('the refresh of the screen is measured from its regular frames', async () => {
  const gaps = [120, 33.4, 16.7, 16.6, 50, 16.7, 16.7, 33.3, 16.8, 16.7];
  let time = 0;
  let next = 0;
  const seconds = await measureRefresh(async () => (time += gaps[next++ % gaps.length]), 10);
  assert.ok(Math.abs(seconds - 1 / 60) < 0.0002);
});

test('ignores hidden tab gaps', () => {
  const governor = createGovernor(5, 3);
  run(governor, 1 / 60, 5);
  for (let i = 0; i < 100; i++) governor.update(2);
  assert.equal(governor.update(1 / 60), 3);
});

test('climbs only after a long calm spell', () => {
  const governor = createGovernor(5, 3);
  assert.equal(run(governor, 1 / 60, 12), 3);
  assert.equal(run(governor, 1 / 60, 5), 4);
});

test('never oscillates when a higher rung is too expensive', () => {
  const governor = createGovernor(5, 3);
  let rung = 3;
  let changes = 0;
  for (let t = 0; t < 600;) {
    const frameTime = rung >= 4 ? 0.025 : 1 / 60;
    const next = governor.update(frameTime);
    if (next !== rung) changes++;
    rung = next;
    t += frameTime;
  }
  assert.equal(rung, 3);
  assert.equal(changes, 4);
});

test('pixel ratio is capped by the pixel budget and the device ratio', () => {
  assert.equal(pixelRatioFor(1280 * 720, 2560, 1440, 1), 0.5);
  assert.equal(pixelRatioFor(1920 * 1080, 800, 450, 1), 1);
});

test('medium quality renders a full HD window at native resolution', () => {
  const events = createEvents();
  globalThis.window = { innerWidth: 1920, innerHeight: 1080, devicePixelRatio: 1 };
  const quality = createQuality({ renderer: { shadowMap: {} }, events });
  events.emit('qualityMode', { mode: 'medium' });
  assert.equal(quality.settings.pixelRatio, 1);
  delete globalThis.window;
});

test('emits quality with updated settings when the rung changes', () => {
  const events = createEvents();
  const quality = createQuality({ renderer: { shadowMap: {} }, events });
  const seen = [];
  events.on('quality', ({ settings }) => seen.push(settings));
  for (let i = 0; i < 400; i++) quality.update(0.03);
  assert.equal(seen[0], quality.settings);
  assert.notEqual(quality.level, 'high');
});

test('guesses a starting rung from the device', () => {
  assert.equal(guessRung({ gpu: 'llvmpipe (LLVM 19)' }), 0);
  assert.equal(guessRung({ gpu: 'Mali-G52', mobile: true }), 2);
  assert.equal(guessRung({ gpu: 'ANGLE (Intel, Mesa Intel(R) UHD Graphics (TGL GT1), OpenGL ES 3.2)' }), 1);
  assert.equal(guessRung({ gpu: 'Intel(R) Iris(R) Xe Graphics' }), 3);
  assert.equal(guessRung({ gpu: 'ANGLE (NVIDIA, Vulkan 1.4.357 (NVIDIA NVIDIA GeForce RTX 3050 Laptop GPU (0x000025A2)), NVIDIA)' }), 4);
  assert.equal(guessRung(), 3);
});

test('a manual mode overrides the automatic one until auto is chosen again', () => {
  const events = createEvents();
  const quality = createQuality({ renderer: { shadowMap: {} }, events });
  events.emit('qualityMode', { mode: 'high' });
  for (let i = 0; i < 400; i++) quality.update(0.03);
  assert.equal(quality.level, 'high');
  assert.equal(quality.mode, 'high');
  events.emit('qualityMode', { mode: 'auto' });
  for (let i = 0; i < 400; i++) quality.update(0.03);
  assert.equal(quality.level, 'low');
});
