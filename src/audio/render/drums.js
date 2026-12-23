import {
  sampleRate,
  apply,
  createFilter,
  createNoise,
  gaussian,
  normaliseLevel,
  normalisePeak,
  saturate,
  toSamples,
  trimTail,
} from './dsp.js';
import { addReverb } from './reverb.js';
import { burst, createModes, mix, ring, scatter, thump } from './strikes.js';

const PEAK = 0.9;
const HALL = { seconds: 1.3, level: 0.3, size: 1.2, damping: 3200 };
const MEMBRANE = [1, 1.59, 2.14, 2.3, 2.65, 2.92, 3.5, 4.06];

const inHall = (data, drive, hall = HALL) => {
  normalisePeak([data], 1);
  apply(data, (x) => saturate(x, drive));
  return trimTail(normalisePeak(addReverb([data], hall), PEAK));
};

/** Skin of a drum: its modes are fixed ratios of the lowest one, which sinks as the blow relaxes. */
function membrane(seconds, { pitch, decay }, random) {
  const skin = MEMBRANE.map((ratio, i) => [
    thump({
      from: pitch * ratio * 1.28,
      to: pitch * ratio * (1 + 0.01 * gaussian(random)),
      glide: 0.022,
      attack: 0.0015,
      decay: decay / (1 + 0.7 * i),
    }),
    0.9 / (1 + 0.8 * i),
  ]);
  return mix(seconds, skin);
}

export function renderTaiko(random, variation) {
  const pitch = 66 + 5 * variation;
  return inHall(
    mix(1.4, [
      [membrane(1.4, { pitch, decay: 0.34 }, random), 1],
      [burst({ from: 3800, to: 300, attack: 0.0008, decay: 0.013 }, random), 0.6],
    ]),
    2.2,
  );
}

export function renderTom(random, variation) {
  const pitch = 104 + 22 * variation;
  return inHall(
    mix(0.8, [
      [membrane(0.8, { pitch, decay: 0.17 }, random), 1],
      [burst({ from: 5200, to: 500, attack: 0.0006, decay: 0.01 }, random), 0.55],
    ]),
    1.8,
  );
}

/** Several players at once, so the attack is a cluster and not a click. */
export function renderSnare(random) {
  const hits = Array.from({ length: 4 }, () => [
    burst({ type: 'bandpass', from: 3300, to: 1900, q: 0.5, attack: 0.0008, decay: 0.055 + 0.02 * random() }, random),
    0.7,
    0.013 * random(),
  ]);
  const shell = thump({ from: 290, to: 182, glide: 0.012, attack: 0.001, decay: 0.05 });
  return inHall(mix(0.6, [...hits, [shell, 0.8]]), 1.6);
}

export function renderClack(random) {
  const rim = { count: 9, frequency: [620, 3600], decay: [0.004, 0.022], tilt: 4 };
  const hit = scatter(0.3, { count: 3, fade: 0.002, softness: 0.0002 }, random);
  return inHall(mix(0.3, [[ring(hit, createModes(random, rim)), 1]]), 1.4, { ...HALL, seconds: 0.9 });
}

export function renderTick(random) {
  return inHall(
    mix(0.12, [[burst({ type: 'highpass', from: 7200, attack: 0.001, decay: 0.012 + 0.012 * random() }, random), 1]]),
    1,
    { ...HALL, seconds: 0.4, level: 0.15, damping: 9000 },
  );
}

export function renderAnvil(random) {
  const steel = { count: 14, frequency: [480, 7200], decay: [0.12, 0.6], tilt: 3 };
  const hit = scatter(1.2, { count: 2, fade: 0.0015, softness: 0.0002 }, random);
  return inHall(mix(1.2, [[ring(hit, createModes(random, steel)), 1]]), 1.3);
}

export function renderCrash(random) {
  const bronze = { count: 90, frequency: [1900, 13500], decay: [0.3, 0.8], tilt: -5 };
  const hit = scatter(2.4, { count: 14, fade: 0.004, softness: 0 }, random);
  return inHall(
    mix(2.4, [
      [ring(hit, createModes(random, bronze)), 0.8],
      [burst({ type: 'highpass', from: 5200, to: 3200, attack: 0.002, decay: 0.42 }, random), 0.55],
    ]),
    1.4,
    { ...HALL, damping: 7000 },
  );
}

/** The low hit under a big moment. */
export function renderBoom(random) {
  return inHall(
    mix(2.2, [
      [thump({ from: 105, to: 31, glide: 0.13, attack: 0.002, decay: 0.55 }), 1],
      [burst({ from: 1500, to: 80, attack: 0.001, decay: 0.12 }, random), 0.7],
    ]),
    2.4,
    { ...HALL, seconds: 2.4, level: 0.35, damping: 1800 },
  );
}

/** Air drawn in over `seconds`, cut off at the moment it announces. */
export function renderRiser(seconds, random) {
  const length = toSamples(seconds);
  const fade = toSamples(0.02);
  const channels = [0, 1].map(() => {
    const data = createNoise(length, random);
    const filter = createFilter('bandpass', 300, 1.6);
    return apply(data, (x, i) => {
      const progress = i / length;
      if (i % 64 === 0) filter.tune(260 * 24 ** progress);
      return filter(x) * progress ** 2.2 * Math.min(1, (length - i) / fade);
    });
  });
  return normalisePeak(normaliseLevel(channels, 1), PEAK * 0.6);
}

/** Strings and horns losing their grip: a chord sliding down out of the scene. */
export function renderFall(random) {
  const length = toSamples(2.8);
  const channels = [new Float32Array(length), new Float32Array(length)];
  for (const [index, note] of [64, 65, 58, 52, 46, 40].entries()) {
    const start = 440 * 2 ** ((note - 69 + 0.1 * gaussian(random)) / 12);
    let phase = random();
    for (let i = 0; i < length; i++) {
      const time = i / sampleRate;
      phase += (start * 2 ** (-0.55 * time ** 1.6)) / sampleRate;
      const value = (2 * (phase % 1) - 1) * Math.exp(-time / 0.9);
      channels[index % 2][i] += value;
      channels[1 - (index % 2)][i] += 0.4 * value;
    }
  }
  for (const data of channels) {
    const filter = createFilter('lowpass', 2600, 0.8);
    apply(data, (x, i) => {
      if (i % 64 === 0) filter.tune(150 + 2600 * Math.exp(-i / sampleRate / 0.7));
      return filter(x);
    });
    normalisePeak([data], 1);
    apply(data, (x) => saturate(x, 2));
  }
  return trimTail(normalisePeak(addReverb(channels, { ...HALL, seconds: 2.2, level: 0.45 }), PEAK));
}
