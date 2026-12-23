import { apply, createDrift, saturate, toSamples } from './dsp.js';
import { blend, colouredNoise, createPhase, createSway, mono, patter, wide } from './loops.js';
import { MATERIALS, createModes } from './strikes.js';

const DROPS = { count: 30, frequency: [1500, 9500], decay: [0.0003, 0.0011] };
const SQUEALS = [770, 905, 1070];
const WHISTLES = [870, 1290, 1930];

export function renderWind(random) {
  const length = toSamples(5);
  const gusts = createSway(length, 1.2, 0.35, random);
  return wide(() =>
    blend(length, [
      [colouredNoise(length, [['lowpass', 170]], random), 0.8, createSway(length, 5, 0.3, random)],
      [colouredNoise(length, [['bandpass', 520, 0.6]], random), 1, gusts],
      [colouredNoise(length, [['bandpass', 1900, 0.7]], random), 0.32, createSway(length, 3, 0.2, random)],
    ]),
  );
}

export function renderRoad(random) {
  const length = toSamples(4);
  const bumps = createModes(random, { count: 6, frequency: [48, 210], decay: [0.02, 0.05] });
  return wide(() =>
    blend(length, [
      [colouredNoise(length, [['bandpass', 105, 0.8]], random), 1, createSway(length, 7, 0.5, random)],
      [colouredNoise(length, [['bandpass', 310, 3]], random), 0.45],
      [colouredNoise(length, [['bandpass', 950, 0.8]], random), 0.4, createSway(length, 11, 0.6, random)],
      [patter(length, 5, bumps, random), 0.5],
    ]),
  );
}

export function renderRain(random) {
  const length = toSamples(4);
  const drops = createModes(random, DROPS);
  const roof = createModes(random, { count: 20, frequency: [420, 2600], decay: [0.0012, 0.004] });
  return wide(() =>
    blend(length, [
      [colouredNoise(length, [['highpass', 2200], ['lowpass', 8500]], random), 0.5, createSway(length, 4, 0.7, random)],
      [colouredNoise(length, [['bandpass', 620, 0.6]], random), 0.3],
      [patter(length, 2400, drops, random), 0.55],
      [patter(length, 110, roof, random), 0.3],
    ]),
  );
}

/** Dry wind with the whistle of sand streaming past. */
export function renderSand(random) {
  const length = toSamples(5);
  return wide(() =>
    blend(length, [
      ...WHISTLES.map((pitch, i) => [
        colouredNoise(length, [['bandpass', pitch * (0.94 + 0.12 * random()), 9]], random),
        0.5 - 0.1 * i,
        createSway(length, 0.9 + 0.5 * i, 0, random),
      ]),
      [colouredNoise(length, [['highpass', 4200]], random), 0.5, createSway(length, 22, 0.15, random)],
      [colouredNoise(length, [['bandpass', 420, 0.7]], random), 0.7, createSway(length, 1.6, 0.25, random)],
    ]),
  );
}

/** Standing water thrown up by the tyres. */
export function renderWater(random) {
  const length = toSamples(2.6);
  const drops = createModes(random, DROPS);
  return wide(() =>
    blend(length, [
      [colouredNoise(length, [['highpass', 900], ['lowpass', 6500]], random), 1, createSway(length, 34, 0.45, random)],
      [colouredNoise(length, [['bandpass', 260, 0.7]], random), 0.6, createSway(length, 13, 0.2, random)],
      [patter(length, 500, drops, random), 0.3],
    ]),
  );
}

/** Air moving through a long concrete tube, with its fans humming far off. */
export function renderTunnel(random) {
  const length = toSamples(5);
  const phase = createPhase(length, 98, createDrift(length, 1, random).map((value) => value * 0.004));
  const fans = Float32Array.from(phase, (angle) => Math.sin(angle) + 0.5 * Math.sin(2 * angle) + 0.2 * Math.sin(3 * angle));
  return wide(() =>
    blend(length, [
      [colouredNoise(length, [['lowpass', 150]], random), 1, createSway(length, 1.5, 0.5, random)],
      ...[62, 93, 187].map((pitch) => [colouredNoise(length, [['bandpass', pitch, 14]], random), 0.5]),
      [colouredNoise(length, [['bandpass', 700, 0.6]], random), 0.12, createSway(length, 0.8, 0.2, random)],
      [fans, 0.16],
    ]),
  );
}

/** Three tyres sticking and slipping at their own wandering pitch. */
export function renderScreech(random) {
  const length = toSamples(3.2);
  const layers = SQUEALS.map((pitch) => {
    const slow = createDrift(length, 4, random);
    const fast = createDrift(length, 90, random);
    const phase = createPhase(length, pitch, slow.map((value, i) => 0.05 * value + 0.03 * fast[i]));
    const squeal = Float32Array.from(phase, (angle) => saturate(Math.sin(angle) + 0.5 * Math.sin(2 * angle + 0.8), 2.2));
    return [squeal, 0.5, createSway(length, 9, 0.05, random)];
  });
  const rough = createSway(length, 120, 0.35, random);
  const data = blend(length, [
    ...layers,
    [colouredNoise(length, [['bandpass', 2700, 0.8]], random), 0.3, createSway(length, 40, 0.3, random)],
  ]);
  return mono(apply(data, (x, i) => x * rough[i]));
}

/** Rubber scrubbing over asphalt without catching. */
export function renderSkid(random) {
  const length = toSamples(2.4);
  return wide(() =>
    blend(length, [
      [colouredNoise(length, [['bandpass', 620, 0.8]], random), 1, createSway(length, 45, 0.25, random)],
      [colouredNoise(length, [['bandpass', 2300, 0.7]], random), 0.55, createSway(length, 60, 0.3, random)],
      [patter(length, 60, createModes(random, MATERIALS.concrete), random), 0.35],
    ]),
  );
}
