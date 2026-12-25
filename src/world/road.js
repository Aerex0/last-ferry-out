import { VIEW } from '../config.js';
import { lerp, smoothstep } from '../core/math.js';
import { opensToSea } from './landmarks/landmarkPlan.js';
import { createRibbon } from './ribbon.js';
import { createRoadMaterial } from './roadMaterial.js';
import { LEGS, legAt, waterDepthAt } from './route.js';

const SEGMENTS = 15;
const SURFACE = { downtown: 0, harbor: -1, tunnel: -3, boulevard: 1 };
const SURFACE_BLEND = 45;
const SEA_LEVEL = -1.6;

const point = (x, y, seaY = y) => ({ x, y, seaY, u: x });

const PROFILE = [
  point(-320, 0.04, SEA_LEVEL),
  point(-60, 0.05, SEA_LEVEL),
  point(-27, 0.08, SEA_LEVEL),
  point(-26.4, 0.1),
  point(-12, 0.14),
  point(-7.75, 0.14),
  point(-7.6, 0),
  point(-3.6, 0),
  point(0, 0),
  point(3.6, 0),
  point(7.6, 0),
  point(7.75, 0.14),
  point(12, 0.14),
  point(30, 0.1),
  point(120, 0.1),
];

/** Surface at s; open-air zones melt into each other, tunnel mouths are a clean cut, and the quay ends where the houses begin again. */
export function surfaceAt(s) {
  const { leg, index, start, end } = legAt(s);
  const own = SURFACE[leg.zone];
  const next = SURFACE[LEGS[(index + 1) % LEGS.length].zone];
  const previous = SURFACE[LEGS[(index + LEGS.length - 1) % LEGS.length].zone];
  if (opensToSea(s) || opensToSea(end)) return SURFACE.harbor;
  if (own === SURFACE.tunnel) return own;
  if (next !== SURFACE.tunnel) return lerp(own, (own + next) / 2, smoothstep(end - SURFACE_BLEND, end, s));
  if (index > 0 && previous !== SURFACE.tunnel) return lerp((own + previous) / 2, own, smoothstep(start, start + SURFACE_BLEND, s));
  return own;
}

const seaAt = (surface) => (surface === SURFACE.tunnel ? 0 : Math.abs(surface) * (surface < 0 ? 1 : 0.55));

export function createRoad(track, uniforms) {
  const ribbon = createRibbon(track, PROFILE, SEGMENTS, createRoadMaterial(uniforms), 'aRoad');
  const row = { s: 0, z: 0, w: 0, sea: 0 };
  const writeChunk = (slot, start) => {
    ribbon.write(slot, (i) => {
      row.s = start + (i / SEGMENTS) * VIEW.chunkLength;
      row.z = surfaceAt(row.s);
      row.sea = seaAt(row.z);
      row.w = waterDepthAt(row.s);
      return row;
    });
  };
  return { ...ribbon, writeChunk };
}
