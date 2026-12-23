import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOAD_BANDS, OVERRUN_BANDS, cycleRate, layerWeights, loopCycles, rateFactor } from '../src/audio/engineLayers.js';
import { renderEngineLoop } from '../src/audio/render/engineLoops.js';
import { sampleRate } from '../src/audio/render/dsp.js';
import { createRandom } from '../src/core/math.js';

const everyRpm = (visit) => {
  for (let rpm = 0.15; rpm <= 1; rpm += 0.001) visit(rpm);
};
const weightsAt = (bands, rpm) => layerWeights(bands, rpm, new Float32Array(bands.length));

for (const [name, bands] of Object.entries({ load: LOAD_BANDS, overrun: OVERRUN_BANDS })) {
  test(`${name} layers crossfade between neighbours with equal power`, () => {
    everyRpm((rpm) => {
      const weights = weightsAt(bands, rpm);
      const heard = [...weights.keys()].filter((i) => weights[i] > 1e-6);
      assert.ok(heard.length === 1 || (heard.length === 2 && heard[1] === heard[0] + 1), `rpm ${rpm}: ${weights}`);
      assert.ok(Math.abs(weights.reduce((sum, weight) => sum + weight ** 2, 0) - 1) < 1e-5);
    });
  });

  test(`${name} layers stay near their own pitch`, () => {
    everyRpm((rpm) => {
      weightsAt(bands, rpm).forEach((weight, i) => {
        const rate = rpm / bands[i];
        if (weight > 0.01) assert.ok(rate > 0.78 && rate < 1.23, `rpm ${rpm} plays band ${bands[i]} at rate ${rate}`);
      });
    });
  });

  test(`${name} layers never jump`, () => {
    let previous = weightsAt(bands, 0.15);
    everyRpm((rpm) => {
      const weights = weightsAt(bands, rpm);
      weights.forEach((weight, i) => assert.ok(Math.abs(weight - previous[i]) < 0.1, `rpm ${rpm}`));
      previous = weights;
    });
  });
}

test('all loops turn at the same speed for one rpm', () => {
  for (const band of LOAD_BANDS) {
    const duration = Math.round((loopCycles(band) / cycleRate(band)) * sampleRate) / sampleRate;
    const cyclesPerSecond = (loopCycles(band) / duration) * rateFactor(band, duration) * 0.5;
    assert.ok(Math.abs(cyclesPerSecond - cycleRate(0.5)) < 1e-9);
  }
});

test('an engine loop ends where it starts', () => {
  for (const channel of renderEngineLoop(0.7, 'load', createRandom(1))) {
    let largestStep = 0;
    for (let i = 1; i < channel.length; i++) largestStep = Math.max(largestStep, Math.abs(channel[i] - channel[i - 1]));
    assert.ok(Math.abs(channel[0] - channel[channel.length - 1]) <= largestStep);
  }
});
