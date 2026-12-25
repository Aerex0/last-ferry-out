import { clamp, lerp, smoothstep } from '../core/math.js';
import { sampleDaylight } from './daylight.js';
import { tunnelLook } from './tunnel/air.js';
import { ZONES } from './zones.js';

/** One lap of the escape. Each leg ends at a named waypoint, which is also a checkpoint; the last one comes early, see FINISH_LINE. */
export const LEGS = [
  { name: 'MARKET STREET', zone: 'downtown', length: 1700, waypoint: 'TARGET', icon: 'target' },
  { name: 'HARROW TUNNEL', zone: 'tunnel', length: 1300, waypoint: 'SKYWALK', icon: 'skywalk' },
  { name: 'PALM BOULEVARD', zone: 'boulevard', length: 1900, waypoint: 'WATERFRONT', icon: 'waterfront' },
  { name: 'HARBOR FLATS', zone: 'harbor', length: 1700, waypoint: 'FERRY TERMINAL', icon: 'ferry' },
];

export const LAP_LENGTH = LEGS.reduce((total, leg) => total + leg.length, 0);

/** The race ends inside the harbour, which leaves the car room to stop at BERTH beside the ferry. Both are lap positions. */
export const FINISH_LINE = LAP_LENGTH - 330;
export const BERTH = FINISH_LINE + 150;

/** Lap positions of the checkpoints: the end of each leg, or the finish line if that comes first. */
export const CHECKPOINTS = LEGS.map((_, i) => Math.min(FINISH_LINE, LEGS.slice(0, i + 1).reduce((total, leg) => total + leg.length, 0)));

/** The road is kept free of obstacles from this far before the finish line to this far into the next lap. */
const ARRIVAL = { before: 45, after: 40 };

/** Metres over which one zone turns into the next before and behind their border, and the share of the change that is done there. */
const BORDER = { before: 90, behind: 90, done: 0.5 };
/** It stays dark in the tunnel until its mouth is close. */
const TUNNEL_EXIT = { before: 70, behind: 60, done: 0.85 };
const borderAfter = (index) => (LEGS[index].zone === 'tunnel' ? TUNNEL_EXIT : BORDER);
/** The end of the lap turns back into its beginning while the sky does, before the next lap starts. */
const TURN_BACK = { from: BERTH + 50, to: LAP_LENGTH - 30 };
/** Every `spacing` metres the road is under water for `length` metres, around `middle` as a share of that spacing. */
const FLOODS = { downtown: { spacing: 520, middle: 0.6, length: 80 }, tunnel: { spacing: 1300, middle: 0.362, length: 150 }, harbor: { spacing: 290, middle: 0.6, length: 130 } };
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

/** The stretch between two checkpoints that s lies in: its leg, the number of that leg on the lap, start and end. */
export function stageAt(s) {
  const distance = Math.max(0, s);
  const lapStart = Math.floor(distance / LAP_LENGTH) * LAP_LENGTH;
  const ahead = CHECKPOINTS.findIndex((at) => distance < lapStart + at);
  const index = Math.max(0, ahead);
  const base = ahead < 0 ? lapStart + LAP_LENGTH : lapStart;
  const start = base + (index > 0 ? CHECKPOINTS[index - 1] : FINISH_LINE - LAP_LENGTH);
  return { leg: LEGS[index], index, start, end: base + CHECKPOINTS[index] };
}

/** 0..1 along the escape; the next one starts right behind the finish line. */
export function routeProgress(s) {
  const position = Math.max(0, s) % LAP_LENGTH;
  return position < FINISH_LINE ? position / FINISH_LINE : 0;
}

/** s, or the first place behind it where obstacles may stand again if it lies in the stretch kept free for the arrival. */
export function pastArrival(s) {
  const lap = Math.floor((s + ARRIVAL.before - FINISH_LINE) / LAP_LENGTH);
  return lap < 0 ? s : Math.max(s, (lap + 1) * LAP_LENGTH + ARRIVAL.after);
}

/** Water depth in metres over the full road width at s; 0 when dry. */
export function waterDepthAt(s) {
  const { leg, start, end } = legAt(s);
  if (!FLOODS[leg.zone] || s < 0) return 0;
  const { spacing, middle, length } = FLOODS[leg.zone];
  const local = s - start;
  const centre = (Math.floor(local / spacing) + middle) * spacing;
  const half = length / 2;
  if (start + centre + half > end - 40) return 0;
  return FLOOD_DEPTH * (1 - smoothstep(half - 12, half, Math.abs(local - centre)));
}

const ZONE_FIELDS = Object.keys(ZONES.downtown).filter((key) => key !== 'scenery');

const lookOf = (zone, metres) => (zone === 'tunnel' ? tunnelLook(metres) : ZONES[zone]);

const mixInto = (target, field, from, to, t) => {
  if (!Array.isArray(from)) {
    target[field] = lerp(from, to, t);
    return;
  }
  target[field] ??= [0, 0, 0];
  for (let i = 0; i < 3; i++) target[field][i] = lerp(from[i], to[i], t);
};

/** The air is clearer at the ferry terminal, so that the ship stands out against the light. */
const hazeAt = (lapS) => 1 - 0.68 * smoothstep(FINISH_LINE - 330, FINISH_LINE - 120, lapS) * (1 - smoothstep(BERTH + 40, LAP_LENGTH - 20, lapS));

/** Zone look at s, cross-faded around leg boundaries, under the time-of-run light. Pass the previous result to reuse it. */
export function sampleAtmosphere(s, target = {}) {
  const { start, end, leg } = legAt(s);
  const lapS = Math.max(0, s) % LAP_LENGTH;
  const index = LEGS.indexOf(leg);
  let other = leg.zone;
  let metresIntoOther = 0;
  let t = 0;
  if (index === LEGS.length - 1 && lapS > TURN_BACK.from) {
    other = LEGS[0].zone;
    t = (lapS - TURN_BACK.from) / (TURN_BACK.to - TURN_BACK.from);
  } else if (index < LEGS.length - 1 && end - s < borderAfter(index).before) {
    const { before, done } = borderAfter(index);
    other = LEGS[index + 1].zone;
    t = done * (1 - (end - s) / before);
  } else if (index > 0 && s - start < borderAfter(index - 1).behind) {
    const { behind, done } = borderAfter(index - 1);
    other = LEGS[index - 1].zone;
    metresIntoOther = LEGS[index - 1].length;
    t = (1 - done) * (1 - (s - start) / behind);
  }
  const from = lookOf(leg.zone, s - start);
  const to = other === leg.zone ? from : lookOf(other, metresIntoOther);
  for (const field of ZONE_FIELDS) mixInto(target, field, from[field], to[field], clamp(t, 0, 1));
  target.fogDensity *= hazeAt(lapS);
  sampleDaylight(lapS, LAP_LENGTH, target);
  target.zone = leg.zone;
  return target;
}
