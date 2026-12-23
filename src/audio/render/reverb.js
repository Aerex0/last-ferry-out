import { decayRate, sampleRate, toSamples } from './dsp.js';

const LINES = [0.025, 0.0286, 0.0328, 0.0362, 0.0406, 0.0442, 0.0486, 0.0529];
const DIFFUSERS = [0.00256, 0.00451, 0.00764, 0.01277];
const DIFFUSION = 0.62;
const STEREO_SPREAD = 0.0004;

/** Smears clicks into a dense wash before they reach the echo lines. */
function diffuse(input, length, spread) {
  const data = new Float32Array(length);
  data.set(input);
  for (const seconds of DIFFUSERS) {
    const line = new Float32Array(toSamples(seconds + spread));
    let slot = 0;
    for (let i = 0; i < length; i++) {
      const delayed = line[slot];
      line[slot] = data[i] - DIFFUSION * delayed;
      data[i] = delayed + DIFFUSION * line[slot];
      if (++slot === line.length) slot = 0;
    }
  }
  return data;
}

/**
 * Feedback delay network. Returns new stereo channels, longer by the tail, with the room mixed in at `level`.
 * `size` stretches the echo spacing, `damping` is the frequency above which echoes fade faster.
 */
export function addReverb(channels, { seconds, level, size = 1, damping = 5000, dry = 1 }) {
  const length = channels[0].length + toSamples(seconds);
  const sources = [channels[0], channels[channels.length - 1]];
  const fed = sources.map((data, side) => diffuse(data, length, side * STEREO_SPREAD));
  const out = [new Float32Array(length), new Float32Array(length)];
  const lines = LINES.map((spacing) => new Float32Array(toSamples(spacing * size)));
  const feedback = lines.map((line) => decayRate(seconds / 6.9) ** line.length);
  const slots = new Int32Array(lines.length);
  const taps = new Float32Array(lines.length);
  const smoothed = new Float32Array(lines.length);
  const openness = 1 - Math.exp((-2 * Math.PI * damping) / sampleRate);

  for (let i = 0; i < length; i++) {
    let sum = 0;
    for (let k = 0; k < taps.length; k++) {
      taps[k] = lines[k][slots[k]];
      sum += taps[k];
    }
    const shared = (2 / taps.length) * sum;
    for (let k = 0; k < taps.length; k++) {
      const line = lines[k];
      const side = k % 2;
      smoothed[k] += openness * (fed[side][i] + feedback[k] * (taps[k] - shared) - smoothed[k]);
      line[slots[k]] = smoothed[k];
      if (++slots[k] === line.length) slots[k] = 0;
      out[side][i] += (k % 4 < 2 ? level : -level) * taps[k];
    }
  }
  sources.forEach((data, side) => {
    for (let i = 0; i < data.length; i++) out[side][i] += dry * data[i];
  });
  return out;
}
