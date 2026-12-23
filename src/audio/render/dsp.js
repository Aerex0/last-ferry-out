/** Samples per second of everything rendered here. */
export let sampleRate = 48000;
/** Only before anything is rendered: loops, filters and envelopes are all built for one rate. */
export const setSampleRate = (rate) => {
  sampleRate = rate;
};

export const toSamples = (seconds) => Math.round(seconds * sampleRate);
/** Per-sample factor of an exponential decay with the given time constant in seconds. */
export const decayRate = (seconds) => Math.exp(-1 / (seconds * sampleRate));

export function createNoise(length, random) {
  const data = new Float32Array(length);
  for (let i = 0; i < length; i++) data[i] = random() * 2 - 1;
  return data;
}

/** Bell-shaped random number, about -1..1 most of the time. */
export const gaussian = (random) => (random() + random() + random() + random() - 2) * 1.7;

const COEFFICIENTS = {
  lowpass: (cos, alpha) => [(1 - cos) / 2, 1 - cos, (1 - cos) / 2, 1 + alpha, -2 * cos, 1 - alpha],
  highpass: (cos, alpha) => [(1 + cos) / 2, -1 - cos, (1 + cos) / 2, 1 + alpha, -2 * cos, 1 - alpha],
  bandpass: (cos, alpha) => [alpha, 0, -alpha, 1 + alpha, -2 * cos, 1 - alpha],
  peak: (cos, alpha, a) => [1 + alpha * a, -2 * cos, 1 - alpha * a, 1 + alpha / a, -2 * cos, 1 - alpha / a],
};

/** Second-order filter as a function of one sample; tune() moves it while it runs. */
export function createFilter(type, frequency, q = Math.SQRT1_2, decibels = 0) {
  const amplitude = 10 ** (decibels / 40);
  let b0, b1, b2, a1, a2;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;

  const process = (x) => {
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
  process.tune = (hertz) => {
    const angle = (2 * Math.PI * Math.min(hertz, sampleRate * 0.45)) / sampleRate;
    const [n0, n1, n2, d0, d1, d2] = COEFFICIENTS[type](Math.cos(angle), Math.sin(angle) / (2 * q), amplitude);
    b0 = n0 / d0;
    b1 = n1 / d0;
    b2 = n2 / d0;
    a1 = d1 / d0;
    a2 = d2 / d0;
  };
  process.tune(frequency);
  return process;
}

/** Applies a per-sample function in place. */
export function apply(data, process) {
  for (let i = 0; i < data.length; i++) data[i] = process(data[i], i);
  return data;
}

const WARM_UP = 8192;

/** Like apply, for loops: running over the end first makes the start follow from it. */
export function applyLooped(data, process) {
  for (let i = Math.max(0, data.length - WARM_UP); i < data.length; i++) process(data[i], i);
  return apply(data, process);
}

/** Echo with a damped reflection, as in a pipe: negative reflections make an open end. */
export function createPipe(seconds, reflection, damping) {
  const line = new Float32Array(toSamples(seconds));
  const smooth = createFilter('lowpass', damping, 0.6);
  let index = 0;
  return (x) => {
    const y = x + reflection * smooth(line[index]);
    line[index] = y;
    index = (index + 1) % line.length;
    return y;
  };
}

/** Smooth random curve in -1..1 that joins up at the ends; `rate` is about how often it turns per second. */
export function createDrift(length, rate, random) {
  const count = Math.max(4, Math.round((length / sampleRate) * rate));
  const points = createNoise(count, random);
  const data = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const position = (i / length) * count;
    const index = Math.floor(position);
    const t = position - index;
    const blend = t * t * (3 - 2 * t);
    data[i] = points[index] + (points[(index + 1) % count] - points[index]) * blend;
  }
  return data;
}

/** Removes the average, so nothing pushes the speaker off its rest position. */
export function centre(data) {
  let sum = 0;
  for (const value of data) sum += value;
  const mean = sum / data.length;
  return apply(data, (value) => value - mean);
}

export const saturate = (x, drive) => Math.tanh(x * drive) / Math.tanh(drive);

export function peakOf(channels) {
  let peak = 0;
  for (const data of channels) for (const value of data) peak = Math.max(peak, Math.abs(value));
  return peak;
}

function levelOf(channels) {
  let sum = 0;
  for (const data of channels) for (const value of data) sum += value * value;
  return Math.sqrt(sum / (channels.length * channels[0].length));
}

const scale = (channels, factor) => {
  for (const data of channels) for (let i = 0; i < data.length; i++) data[i] *= factor;
  return channels;
};

export const normalisePeak = (channels, peak = 0.9) => scale(channels, peak / peakOf(channels));
export const normaliseLevel = (channels, level) => scale(channels, level / levelOf(channels));

/** Drops the end of a decaying sound once it is too quiet to hear. */
export function trimTail(channels, floor = 0.001) {
  let end = channels[0].length;
  while (end > 1 && channels.every((data) => Math.abs(data[end - 1]) < floor)) end--;
  return channels.map((data) => data.slice(0, end));
}
