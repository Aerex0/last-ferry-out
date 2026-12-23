import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { SAMPLED_NOTES, STRING_TAKES } from '../src/audio/music/palette.js';
import { SOUNDS } from '../src/audio/render/catalog.js';
import { sampleRate, setSampleRate } from '../src/audio/render/dsp.js';
import { createRandom } from '../src/core/math.js';

const usualRate = sampleRate;
/** Low enough to render everything within a second or two. */
const TEST_RATE = 8000;
const LOOPS = [
  ...['engineLoad', 'engineOverrun', 'turbine'].map((name) => ['car', name]),
  ...['wind', 'road', 'rain', 'sand', 'water', 'tunnel', 'screech', 'skid', 'drone', 'roar', 'rubble'].map((name) => ['world', name]),
];

const peakOf = (channels) => channels.reduce((peak, data) => data.reduce((most, x) => Math.max(most, Math.abs(x)), peak), 0);
const largestStep = (data) => data.reduce((most, x, i) => (i === 0 ? most : Math.max(most, Math.abs(x - data[i - 1]))), 0);

after(() => setSampleRate(usualRate));

test('every sound renders without bad values, silence or clipping', () => {
  setSampleRate(TEST_RATE);
  for (const [group, sounds] of Object.entries(SOUNDS)) {
    for (const [name, takes] of Object.entries(sounds)) {
      takes.forEach((render, take) => {
        const channels = render(createRandom(take + 1));
        const peak = peakOf(channels);
        assert.ok(channels.every((data) => data.every(Number.isFinite)), `${group} ${name} ${take} has bad values`);
        assert.ok(peak > 0.02 && peak <= 1, `${group} ${name} ${take} peaks at ${peak}`);
      });
    }
  }
});

test('loops join up at the ends', () => {
  setSampleRate(TEST_RATE);
  for (const [group, name] of LOOPS) {
    for (const data of SOUNDS[group][name][0](createRandom(4))) {
      assert.ok(Math.abs(data[0] - data[data.length - 1]) <= largestStep(data), `${name} jumps where it repeats`);
    }
  }
});

test('sounds last equally long at any sample rate', () => {
  const secondsAt = (rate) => {
    setSampleRate(rate);
    return [SOUNDS.car.engineLoad[4], SOUNDS.world.wind[0], SOUNDS.world.street[0], SOUNDS.music.bell[0]].map(
      (render) => render(createRandom(1))[0].length / rate,
    );
  };
  const low = secondsAt(TEST_RATE);
  secondsAt(12000).forEach((seconds, i) => assert.ok(Math.abs(seconds / low[i] - 1) < 0.02, `${seconds} s and ${low[i]} s`));
});

test('there is a sample for every note the instruments are said to have', () => {
  for (const [name, notes] of Object.entries(SAMPLED_NOTES)) {
    assert.equal(SOUNDS.music[name].length, notes.length * (name === 'strings' ? STRING_TAKES : 1), name);
  }
});
