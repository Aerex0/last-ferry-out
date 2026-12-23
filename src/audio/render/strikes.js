import {
  sampleRate,
  apply,
  createFilter,
  createNoise,
  decayRate,
  normalisePeak,
  peakOf,
  saturate,
  toSamples,
  trimTail,
} from './dsp.js';

const FADE_OUT = 0.05;
const PEAK = 0.95;

const between = (random, [low, high]) => low * (high / low) ** random();

/** Resonances of a struck object: many unrelated frequencies, the higher ones dying sooner. */
export function createModes(random, { count, frequency, decay, tilt = 0 }) {
  return Array.from({ length: count }, () => {
    const hertz = between(random, frequency);
    const height = Math.log(hertz / frequency[0]) / Math.log(frequency[1] / frequency[0]);
    return {
      frequency: hertz,
      decay: decay[1] * (decay[0] / decay[1]) ** height * (0.6 + 0.8 * random()),
      gain: (0.4 + 0.6 * random()) * 10 ** ((-tilt * height) / 20),
    };
  });
}

export const MATERIALS = {
  sheetMetal: { count: 26, frequency: [140, 5200], decay: [0.02, 0.22], tilt: 8 },
  girder: { count: 14, frequency: [90, 2400], decay: [0.1, 0.9], tilt: 6 },
  concrete: { count: 16, frequency: [70, 1500], decay: [0.006, 0.05], tilt: 10 },
  plastic: { count: 10, frequency: [180, 2200], decay: [0.008, 0.05], tilt: 5 },
  wood: { count: 10, frequency: [160, 1500], decay: [0.01, 0.06], tilt: 8 },
  glass: { count: 18, frequency: [2300, 9500], decay: [0.015, 0.09], tilt: 2 },
};

/** Lets every mode ring in answer to the excitation. */
export function ring(excitation, modes) {
  const out = new Float32Array(excitation.length);
  for (const { frequency, decay, gain } of modes) {
    const angle = (2 * Math.PI * frequency) / sampleRate;
    const radius = decayRate(decay);
    const a1 = 2 * radius * Math.cos(angle);
    const a2 = -radius * radius;
    const level = gain * Math.sin(angle);
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < out.length; i++) {
      const y = level * excitation[i] + a1 * y1 + a2 * y2;
      y2 = y1;
      y1 = y;
      out[i] += y;
    }
  }
  return out;
}

/** Hits at random moments, thinning out with the time constant `fade` after `from` seconds. */
export function scatter(seconds, { count, from = 0, fade, softness = 0.0004 }, random) {
  const data = new Float32Array(toSamples(seconds));
  const contact = Math.max(2, toSamples(softness));
  for (let hit = 0; hit < count; hit++) {
    const start = toSamples(from - fade * Math.log(1 - random() * 0.98));
    const strength = random() ** 2 * Math.sign(random() - 0.5);
    for (let i = 0; i < contact && start + i < data.length; i++) {
      data[start + i] += strength * Math.sin((Math.PI * i) / contact);
    }
  }
  return data;
}

/** An object of the given material, hit as described by `hits`. */
export const struck = (material, seconds, hits, random) =>
  ring(scatter(seconds, hits, random), createModes(random, MATERIALS[material]));

/** Long enough for an exponential decay to fall below -60 dB. */
const audibleLength = (attack, decay) => toSamples(attack + 7 * decay);

/** Noise with a fast attack and an exponential decay, its colour sliding between two frequencies. */
export function burst({ type = 'lowpass', from, to = from, q = 0.7, attack = 0.002, decay }, random) {
  const data = createNoise(audibleLength(attack, decay), random);
  const filter = createFilter(type, from, q);
  const rise = toSamples(attack);
  const fall = decayRate(decay);
  let level = 1;
  for (let i = 0; i < data.length; i++) {
    if (i % 32 === 0) filter.tune(to + (from - to) * level);
    if (i > rise) level *= fall;
    data[i] = filter(data[i]) * Math.min(1, i / rise) * level;
  }
  return data;
}

/** Falling sine: the body of a heavy blow. */
export function thump({ from, to, glide = 0.04, attack = 0.002, decay }) {
  const data = new Float32Array(audibleLength(attack, decay));
  const rise = toSamples(attack);
  let phase = 0;
  for (let i = 0; i < data.length; i++) {
    const time = i / sampleRate;
    phase += (2 * Math.PI * (to + (from - to) * Math.exp(-time / glide))) / sampleRate;
    data[i] = Math.sin(phase) * Math.min(1, i / rise) * Math.exp(-time / decay);
  }
  return data;
}

/** Sums [data, peak, delaySeconds?] layers, each brought to its own peak first, and fades the end out. */
export function mix(seconds, layers) {
  const out = new Float32Array(toSamples(seconds));
  for (const [data, peak, delay = 0] of layers) {
    const level = peak / peakOf([data]);
    const offset = toSamples(delay);
    const end = Math.min(data.length, out.length - offset);
    for (let i = 0; i < end; i++) out[offset + i] += level * data[i];
  }
  const fade = toSamples(FADE_OUT);
  return apply(out, (x, i) => x * Math.min(1, (out.length - 1 - i) / fade));
}

/** Drives a mix into its final density and removes what lies below hearing. */
export function finish(data, drive) {
  normalisePeak([data], 1);
  const clean = createFilter('highpass', 28);
  apply(data, (x) => clean(saturate(x, drive)));
  return trimTail(normalisePeak([data], PEAK));
}
