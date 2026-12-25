import { lerp } from '../core/math.js';

/**
 * The single time-of-run timeline. `at` is the lap position in metres; sun and sky are interpolated between keys, so the
 * light keeps moving inside every zone. `sky` names the photo overhead, which cross-fades between keys that differ;
 * `skyTop` and `skyHorizon` are its colours: `skyTop` lights whatever faces up, and both stand in for a photo that is not there yet.
 */
const KEYS = [
  { at: 0, sky: 'downtown', skyExposure: 0.4, sunElevation: 0.42, sunAzimuth: 0.52, sunIntensity: 7.4, sunColor: [1.0, 0.7, 0.4], skyTop: [0.6, 0.7, 0.86], skyHorizon: [0.42, 0.43, 0.46] },
  { at: 1100, sky: 'downtown', skyExposure: 0.4, sunElevation: 0.38, sunAzimuth: 0.46, sunIntensity: 7.8, sunColor: [1.0, 0.69, 0.38], skyTop: [0.6, 0.69, 0.84], skyHorizon: [0.44, 0.43, 0.44] },
  { at: 1700, sky: 'downtown', skyExposure: 0.4, sunElevation: 0.36, sunAzimuth: 0.4, sunIntensity: 7.8, sunColor: [1.0, 0.68, 0.36], skyTop: [0.6, 0.67, 0.8], skyHorizon: [0.46, 0.43, 0.41] },
  { at: 2480, sky: 'downtown', skyExposure: 0.4, sunElevation: 0.4, sunAzimuth: 0.45, sunIntensity: 7.8, sunColor: [1.0, 0.72, 0.42], skyTop: [0.6, 0.67, 0.8], skyHorizon: [0.46, 0.43, 0.41] },
  { at: 2710, sky: 'downtown', skyExposure: 0.4, sunElevation: 0.4, sunAzimuth: 0.45, sunIntensity: 7.8, sunColor: [1.0, 0.72, 0.42], skyTop: [0.6, 0.67, 0.8], skyHorizon: [0.46, 0.43, 0.41] },
  { at: 2880, sky: 'boulevard', skyExposure: 0.34, sunElevation: 0.36, sunAzimuth: -0.42, sunIntensity: 4.4, sunColor: [1.0, 0.84, 0.6], skyTop: [0.62, 0.47, 0.32], skyHorizon: [0.74, 0.54, 0.36] },
  { at: 3000, sky: 'boulevard', skyExposure: 0.34, sunElevation: 0.36, sunAzimuth: -0.42, sunIntensity: 4.4, sunColor: [1.0, 0.84, 0.6], skyTop: [0.62, 0.47, 0.32], skyHorizon: [0.74, 0.54, 0.36] },
  { at: 4300, sky: 'boulevard', skyExposure: 0.33, sunElevation: 0.24, sunAzimuth: -0.5, sunIntensity: 4.8, sunColor: [1.0, 0.76, 0.47], skyTop: [0.58, 0.42, 0.28], skyHorizon: [0.74, 0.5, 0.3] },
  { at: 5100, sky: 'harbor', skyExposure: 0.26, sunElevation: 0.15, sunAzimuth: -0.42, sunIntensity: 4.8, sunColor: [1.0, 0.55, 0.25], skyTop: [0.34, 0.28, 0.33], skyHorizon: [0.8, 0.45, 0.24] },
  { at: 6080, sky: 'harbor', skyExposure: 0.225, sunElevation: 0.105, sunAzimuth: -0.42, sunIntensity: 4.3, sunColor: [1.0, 0.47, 0.21], skyTop: [0.28, 0.23, 0.29], skyHorizon: [0.71, 0.37, 0.21] },
  { at: 6440, sky: 'harbor', skyExposure: 0.22, sunElevation: 0.1, sunAzimuth: -0.42, sunIntensity: 4.2, sunColor: [1.0, 0.46, 0.2], skyTop: [0.27, 0.22, 0.29], skyHorizon: [0.7, 0.36, 0.2] },
  { at: 6460, sky: 'harbor', skyExposure: 0.22, sunElevation: 0.1, sunAzimuth: -0.42, sunIntensity: 2, sunColor: [1.0, 0.46, 0.2], skyTop: [0.27, 0.22, 0.29], skyHorizon: [0.7, 0.36, 0.2] },
  { at: 6486, sky: 'harbor', skyExposure: 0.22, sunElevation: 0.1, sunAzimuth: -0.42, sunIntensity: 0.6, sunColor: [1.0, 0.46, 0.2], skyTop: [0.27, 0.22, 0.29], skyHorizon: [0.7, 0.36, 0.2] },
  { at: 6540, sky: 'downtown', skyExposure: 0.4, sunElevation: 0.42, sunAzimuth: 0.52, sunIntensity: 0.6, sunColor: [1.0, 0.7, 0.4], skyTop: [0.6, 0.7, 0.86], skyHorizon: [0.42, 0.43, 0.46] },
  { at: 6548, sky: 'downtown', skyExposure: 0.4, sunElevation: 0.42, sunAzimuth: 0.52, sunIntensity: 1, sunColor: [1.0, 0.7, 0.4], skyTop: [0.6, 0.7, 0.86], skyHorizon: [0.42, 0.43, 0.46] },
  { at: 6566, sky: 'downtown', skyExposure: 0.4, sunElevation: 0.42, sunAzimuth: 0.52, sunIntensity: 2, sunColor: [1.0, 0.7, 0.4], skyTop: [0.6, 0.7, 0.86], skyHorizon: [0.42, 0.43, 0.46] },
  { at: 6584, sky: 'downtown', skyExposure: 0.4, sunElevation: 0.42, sunAzimuth: 0.52, sunIntensity: 4, sunColor: [1.0, 0.7, 0.4], skyTop: [0.6, 0.7, 0.86], skyHorizon: [0.42, 0.43, 0.46] },
];

const DAYLIGHT_FIELDS = Object.keys(KEYS[0]).filter((key) => key !== 'at' && key !== 'sky');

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
  target.sky = from.sky;
  target.nextSky = to.sky;
  target.skyBlend = from.sky === to.sky ? 0 : t;
  return target;
}
