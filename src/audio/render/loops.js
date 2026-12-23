import {
  sampleRate,
  apply,
  applyLooped,
  createDrift,
  createFilter,
  createNoise,
  normaliseLevel,
  toSamples,
} from './dsp.js';
import { ring } from './strikes.js';

const LOOP_LEVEL = 0.16;
const PEAK = 0.6;
const LEAD_IN = 0.5;

/** Looped noise through a list of [type, frequency, q] filters. */
export function colouredNoise(length, filters, random) {
  const data = createNoise(length, random);
  for (const filter of filters) applyLooped(data, createFilter(...filter));
  return normaliseLevel([data], 1)[0];
}

/** Level curve that wanders between `low` and 1 about `rate` times per second. */
export function createSway(length, rate, low, random) {
  const middle = (1 + low) / 2;
  return createDrift(length, rate, random).map((value) => middle + value * (1 - middle));
}

/** Phase in radians of a tone whose pitch wanders by the fractions in `bend`, ending on a whole turn. */
export function createPhase(length, frequency, bend) {
  const phase = new Float64Array(length);
  let total = 0;
  for (let i = 0; i < length; i++) {
    phase[i] = total;
    total += 1 + bend[i];
  }
  const turns = Math.round((frequency * length) / sampleRate);
  return phase.map((value) => (2 * Math.PI * turns * value) / total);
}

/** Steady patter: `rate` hits per second on an object with the given modes. */
export function patter(length, rate, modes, random) {
  const leadIn = toSamples(LEAD_IN);
  const hits = new Float32Array(leadIn + length);
  for (let hit = 0; hit < (rate * length) / sampleRate; hit++) {
    hits[leadIn + Math.floor(random() * length)] = random() ** 2 * Math.sign(random() - 0.5);
  }
  hits.copyWithin(0, length);
  return normaliseLevel([ring(hits, modes).subarray(leadIn)], 1)[0];
}

/** Sums [data, level, sway?] layers. */
export function blend(length, layers) {
  const out = new Float32Array(length);
  for (const [data, level, sway] of layers) {
    for (let i = 0; i < length; i++) out[i] += level * data[i] * (sway ? sway[i] : 1);
  }
  return out;
}

/** Rounds off the odd peak that would stick out of a steady bed. */
const settle = (channels) => {
  normaliseLevel(channels, LOOP_LEVEL);
  for (const data of channels) apply(data, (x) => PEAK * Math.tanh(x / PEAK));
  return channels;
};

export const mono = (data) => settle([data]);
/** Two independent takes of the same recipe, for a wide sound without a centre. */
export const wide = (render) => settle([render(), render()]);
