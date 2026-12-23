import { clamp } from '../core/math.js';

/** Engine speeds, as fractions of the redline, at which the loops are recorded. */
export const LOAD_BANDS = [0.17, 0.22, 0.285, 0.37, 0.47, 0.58, 0.7, 0.85, 0.98];
export const OVERRUN_BANDS = [0.17, 0.23, 0.31, 0.42, 0.56, 0.75, 0.95];

const LOOP_SECONDS = 2.4;
const REDLINE = 145;

/** Engine cycles per second, two turns of the crankshaft each. */
export const cycleRate = (rpm) => (rpm * REDLINE) / 2;
/** Every loop holds a whole number of cycles. */
export const loopCycles = (band) => Math.round(LOOP_SECONDS * cycleRate(band));
/** Playback rate per unit of rpm for a loop of the given length. */
export const rateFactor = (band, duration) => (cycleRate(1) * duration) / loopCycles(band);

const LOWEST_RATE = 0.8;
const HIGHEST_RATE = 1.2;
const LEAST_OVERLAP = 1.1;

/** Where the crossfade between two neighbouring bands starts and ends: as wide as possible with both near their own pitch. */
function crossfade(low, high) {
  const start = Math.max(low, high * LOWEST_RATE);
  const end = Math.min(high, low * HIGHEST_RATE);
  if (end / start >= LEAST_OVERLAP) return [start, end];
  const middle = Math.sqrt(low * high);
  const reach = Math.sqrt(LEAST_OVERLAP);
  return [middle / reach, middle * reach];
}

/** Equal-power gains of the one or two bands around rpm, written into `weights`. */
export function layerWeights(bands, rpm, weights) {
  weights.fill(0);
  let below = 0;
  while (below < bands.length - 2 && rpm >= bands[below + 1]) below++;
  const [start, end] = crossfade(bands[below], bands[below + 1]);
  const angle = (clamp((rpm - start) / (end - start), 0, 1) * Math.PI) / 2;
  weights[below] = Math.cos(angle);
  weights[below + 1] = Math.sin(angle);
  return weights;
}
