import { clamp, lerp, smoothstep } from '../core/math.js';
import { ZONES } from './zones.js';

/** One lap of the escape. Each leg ends at a named waypoint, which is also a checkpoint. */
export const LEGS = [
  { name: 'MARKET STREET', zone: 'downtown', length: 2200, waypoint: 'TARGET', icon: 'target' },
  { name: 'BAY TUNNEL', zone: 'tunnel', length: 1700, waypoint: 'SKYWALK', icon: 'skywalk' },
  { name: 'PALM BOULEVARD', zone: 'boulevard', length: 2600, waypoint: 'WATERFRONT', icon: 'waterfront' },
  { name: 'HARBOR FLATS', zone: 'harbor', length: 2500, waypoint: 'FERRY TERMINAL', icon: 'ferry' },
];

export const LAP_LENGTH = LEGS.reduce((total, leg) => total + leg.length, 0);

const BLEND_DISTANCE = 90;
const FLOOD_SPACING = { downtown: 520, harbor: 300 };
const FLOOD_LENGTH = { downtown: 70, harbor: 130 };
const FLOOD_DEPTH = 0.16;

/** Leg containing s, with absolute start/end; index counts up across laps. */
export function legAt(s) {
  const distance = Math.max(0, s);
  const lap = Math.floor(distance / LAP_LENGTH);
  let start = lap * LAP_LENGTH;
  for (let i = 0; i < LEGS.length; i++) {
    const end = start + LEGS[i].length;
    if (distance < end) return { leg: LEGS[i], index: lap * LEGS.length + i, lap, start, end };
    start = end;
  }
  throw new Error(`No leg at ${s}`);
}

export const zoneAt = (s) => legAt(s).leg.zone;

/** Water depth in metres over the full road width at s; 0 when dry. */
export function waterDepthAt(s) {
  const { leg, start, end } = legAt(s);
  const spacing = FLOOD_SPACING[leg.zone];
  if (!spacing || s < 0) return 0;
  const local = s - start;
  const index = Math.floor(local / spacing);
  const centre = (index + 0.6) * spacing;
  const half = FLOOD_LENGTH[leg.zone] / 2;
  if (start + centre + half > end - 40) return 0;
  return FLOOD_DEPTH * (1 - smoothstep(half - 12, half, Math.abs(local - centre)));
}

const mixValue = (from, to, t) =>
  Array.isArray(from) ? from.map((value, i) => lerp(value, to[i], t)) : lerp(from, to, t);

/** Zone look at s, cross-faded around leg boundaries. Pass the previous result to reuse it. */
export function sampleAtmosphere(s, target = {}) {
  const { index, start, end, leg } = legAt(s);
  const legCount = LEGS.length;
  let other = leg.zone;
  let t = 0;
  if (end - s < BLEND_DISTANCE) {
    other = LEGS[(index + 1) % legCount].zone;
    t = 0.5 * (1 - (end - s) / BLEND_DISTANCE);
  } else if (index > 0 && s - start < BLEND_DISTANCE) {
    other = LEGS[(index - 1) % legCount].zone;
    t = 0.5 * (1 - (s - start) / BLEND_DISTANCE);
  }
  const from = ZONES[leg.zone];
  const to = ZONES[other];
  for (const key of Object.keys(from)) {
    if (key !== 'scenery') target[key] = mixValue(from[key], to[key], clamp(t, 0, 1));
  }
  target.zone = leg.zone;
  return target;
}
