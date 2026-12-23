import { clamp, lerp, smoothstep } from '../core/math.js';
import { sampleDaylight } from './daylight.js';
import { ZONES } from './zones.js';

/** One lap of the escape. Each leg ends at a named waypoint, which is also a checkpoint. */
export const LEGS = [
  { name: 'MARKET STREET', zone: 'downtown', length: 1700, waypoint: 'TARGET', icon: 'target' },
  { name: 'BAY TUNNEL', zone: 'tunnel', length: 1300, waypoint: 'SKYWALK', icon: 'skywalk' },
  { name: 'PALM BOULEVARD', zone: 'boulevard', length: 1900, waypoint: 'WATERFRONT', icon: 'waterfront' },
  { name: 'HARBOR FLATS', zone: 'harbor', length: 1700, waypoint: 'FERRY TERMINAL', icon: 'ferry' },
];

export const LAP_LENGTH = LEGS.reduce((total, leg) => total + leg.length, 0);

const BLEND_DISTANCE = 90;
const FLOOD_SPACING = { downtown: 520, harbor: 290 };
const FLOOD_LENGTH = { downtown: 80, harbor: 130 };
const FLOOD_DEPTH = 0.16;

let latest = null;

/** Leg containing s, with absolute start/end; index counts up across laps. Do not modify the result: it is shared. */
export function legAt(s) {
  const distance = Math.max(0, s);
  if (!latest || distance < latest.start || distance >= latest.end) latest = findLeg(distance);
  return latest;
}

function findLeg(distance) {
  const lap = Math.floor(distance / LAP_LENGTH);
  let start = lap * LAP_LENGTH;
  for (let i = 0; i < LEGS.length; i++) {
    const end = start + LEGS[i].length;
    if (distance < end) return { leg: LEGS[i], index: lap * LEGS.length + i, lap, start, end };
    start = end;
  }
  throw new Error(`No leg at ${distance}`);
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

const ZONE_FIELDS = Object.keys(ZONES.downtown).filter((key) => key !== 'scenery');

const mixInto = (target, field, from, to, t) => {
  if (!Array.isArray(from)) {
    target[field] = lerp(from, to, t);
    return;
  }
  target[field] ??= [0, 0, 0];
  for (let i = 0; i < 3; i++) target[field][i] = lerp(from[i], to[i], t);
};

/** Zone look at s, cross-faded around leg boundaries, under the time-of-run light. Pass the previous result to reuse it. */
export function sampleAtmosphere(s, target = {}) {
  const { index, start, end, leg } = legAt(s);
  let other = leg.zone;
  let t = 0;
  if (end - s < BLEND_DISTANCE) {
    other = LEGS[(index + 1) % LEGS.length].zone;
    t = 0.5 * (1 - (end - s) / BLEND_DISTANCE);
  } else if (index > 0 && s - start < BLEND_DISTANCE) {
    other = LEGS[(index - 1) % LEGS.length].zone;
    t = 0.5 * (1 - (s - start) / BLEND_DISTANCE);
  }
  const from = ZONES[leg.zone];
  const to = ZONES[other];
  for (const field of ZONE_FIELDS) mixInto(target, field, from[field], to[field], clamp(t, 0, 1));
  sampleDaylight(Math.max(0, s) % LAP_LENGTH, LAP_LENGTH, target);
  target.zone = leg.zone;
  return target;
}
