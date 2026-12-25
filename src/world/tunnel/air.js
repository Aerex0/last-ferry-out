import { lerp } from '../../core/math.js';
import { ZONES } from '../zones.js';

/**
 * How the look of the tunnel changes on the way: [metres from its beginning, value], from key to key. It is whole at first,
 * then its lights fail, it is dark, flooded and on fire, lies open to the sky from 845 to 990, and ends in dusty daylight.
 */
const KEYS = {
  fogColor: [
    [0, [0.095, 0.104, 0.092]], [190, [0.085, 0.094, 0.084]], [300, [0.045, 0.05, 0.046]], [385, [0.012, 0.016, 0.018]], [570, [0.014, 0.016, 0.018]], [625, [0.07, 0.032, 0.013]],
    [700, [0.026, 0.022, 0.018]], [800, [0.08, 0.088, 0.096]], [850, [0.2, 0.21, 0.225]], [980, [0.2, 0.21, 0.225]], [1035, [0.07, 0.078, 0.074]], [1200, [0.066, 0.068, 0.06]], [1300, [0.12, 0.1, 0.072]],
  ],
  fogDensity: [[0, 0.0125], [200, 0.012], [300, 0.008], [390, 0.005], [570, 0.005], [630, 0.0062], [760, 0.0048], [850, 0.0034], [980, 0.0034], [1040, 0.0075], [1200, 0.008], [1300, 0.0065]],
  ambient: [[0, 0.55], [200, 0.55], [300, 0.34], [385, 0.13], [600, 0.13], [640, 0.18], [790, 0.2], [850, 0.85], [985, 0.85], [1035, 0.36], [1180, 0.28], [1300, 0.3]],
  groundLight: [[0, [0.114, 0.125, 0.11]], [200, [0.114, 0.125, 0.11]], [385, [0.03, 0.034, 0.034]], [790, [0.04, 0.04, 0.04]], [850, [0.3, 0.3, 0.28]], [985, [0.3, 0.3, 0.28]], [1035, [0.09, 0.1, 0.088]], [1300, [0.114, 0.125, 0.11]]],
  wetness: [[0, 0.45], [360, 0.5], [400, 1], [560, 1], [610, 0.6], [800, 0.6], [850, 1], [985, 1], [1040, 0.5], [1300, 0.45]],
  rain: [[0, 0], [815, 0], [860, 0.8], [980, 0.8], [1015, 0]],
  dust: [[0, 0.75], [380, 0.75], [420, 0.2], [560, 0.2], [600, 0.9], [800, 0.6], [850, 0.1], [985, 0.1], [1035, 0.9], [1300, 0.75]],
  headlights: [[0, 1], [220, 1], [390, 4.5], [700, 4.5], [790, 1.6], [850, 0.5], [975, 0.5], [1030, 1.3], [1200, 1.3], [1300, 1]],
  enclosed: [[0, 1], [800, 1], [855, 0.25], [985, 0.25], [1030, 1]],
  canyon: [[0, 0], [780, 0], [800, 1], [1010, 1], [1040, 0]],
  bloom: [[0, 0.75], [400, 0.95], [600, 0.95], [850, 0.6], [985, 0.6], [1040, 0.75]],
  skyTint: [[0, ZONES.downtown.skyTint], [1010, ZONES.downtown.skyTint], [1100, ZONES.boulevard.skyTint]],
  skyContrast: [[0, ZONES.downtown.skyContrast], [1010, ZONES.downtown.skyContrast], [1100, ZONES.boulevard.skyContrast]],
  skyGlow: [[0, ZONES.downtown.skyGlow], [1010, ZONES.downtown.skyGlow], [1100, ZONES.boulevard.skyGlow]],
};

const look = { ...ZONES.tunnel };

/** The value between the two keys around `metres`; before the first and after the last key it stays the same. */
export function betweenKeys(keys, metres) {
  const next = keys.findIndex(([at]) => at > metres);
  if (next === 0) return keys[0][1];
  if (next < 0) return keys.at(-1)[1];
  const [[from, before], [to, after]] = [keys[next - 1], keys[next]];
  const t = (metres - from) / (to - from);
  return Array.isArray(before) ? before.map((value, i) => lerp(value, after[i], t)) : lerp(before, after, t);
}

export const ambientAt = (metres) => betweenKeys(KEYS.ambient, metres);

/** The entry of zones.js for this place in the tunnel. Shared: read it before the next call. */
export function tunnelLook(metres) {
  for (const [field, keys] of Object.entries(KEYS)) look[field] = betweenKeys(keys, metres);
  return look;
}
