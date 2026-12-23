import { lerp } from '../core/math.js';

/**
 * The single time-of-run timeline. `at` is the lap position in metres; sun and sky are
 * interpolated between keys, so the light keeps moving inside every zone.
 */
const KEYS = [
  { at: 0, sunElevation: 0.95, sunAzimuth: 0.75, sunIntensity: 2.8, sunColor: [0.95, 0.97, 1.0], skyTop: [0.33, 0.4, 0.47], skyHorizon: [0.72, 0.79, 0.85] },
  { at: 1100, sunElevation: 0.8, sunAzimuth: 0.55, sunIntensity: 3.3, sunColor: [1.0, 0.97, 0.92], skyTop: [0.31, 0.38, 0.45], skyHorizon: [0.74, 0.78, 0.81] },
  { at: 1700, sunElevation: 0.7, sunAzimuth: 0.3, sunIntensity: 3.2, sunColor: [1.0, 0.93, 0.82], skyTop: [0.3, 0.34, 0.39], skyHorizon: [0.74, 0.74, 0.71] },
  { at: 3000, sunElevation: 0.36, sunAzimuth: -0.42, sunIntensity: 4.2, sunColor: [1.0, 0.73, 0.42], skyTop: [0.27, 0.27, 0.29], skyHorizon: [1.0, 0.68, 0.36] },
  { at: 4300, sunElevation: 0.24, sunAzimuth: -0.5, sunIntensity: 4.6, sunColor: [1.0, 0.64, 0.31], skyTop: [0.24, 0.2, 0.22], skyHorizon: [1.05, 0.58, 0.25] },
  { at: 5200, sunElevation: 0.15, sunAzimuth: -0.42, sunIntensity: 4.8, sunColor: [1.0, 0.5, 0.22], skyTop: [0.12, 0.13, 0.2], skyHorizon: [0.98, 0.42, 0.2] },
  { at: 6250, sunElevation: 0.1, sunAzimuth: -0.36, sunIntensity: 4.2, sunColor: [1.0, 0.42, 0.18], skyTop: [0.09, 0.1, 0.18], skyHorizon: [0.9, 0.34, 0.19] },
  { at: 6470, sunElevation: 0.12, sunAzimuth: -0.3, sunIntensity: 0.4, sunColor: [0.95, 0.6, 0.45], skyTop: [0.13, 0.16, 0.23], skyHorizon: [0.62, 0.48, 0.44] },
  { at: 6530, sunElevation: 0.95, sunAzimuth: 0.75, sunIntensity: 0.4, sunColor: [0.86, 0.9, 1.0], skyTop: [0.28, 0.34, 0.41], skyHorizon: [0.68, 0.72, 0.76] },
];

const DAYLIGHT_FIELDS = Object.keys(KEYS[0]).filter((key) => key !== 'at');

/** Writes the sun and sky for lap position `lapS` into target, reusing its arrays. */
export function sampleDaylight(lapS, lapLength, target) {
  let next = KEYS.findIndex((key) => key.at > lapS);
  if (next < 0) next = KEYS.length;
  const from = KEYS[next - 1];
  const to = KEYS[next % KEYS.length];
  const span = (next === KEYS.length ? lapLength : to.at) - from.at;
  const t = (lapS - from.at) / span;
  for (const field of DAYLIGHT_FIELDS) {
    if (Array.isArray(from[field])) {
      target[field] ??= [0, 0, 0];
      for (let i = 0; i < 3; i++) target[field][i] = lerp(from[field][i], to[field][i], t);
    } else {
      target[field] = lerp(from[field], to[field], t);
    }
  }
  return target;
}
