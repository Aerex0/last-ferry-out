import { VIEW } from '../config.js';
import { createRibbon } from './ribbon.js';
import { createRoadMaterial } from './roadMaterial.js';
import { waterDepthAt, zoneAt } from './route.js';

const SEGMENTS = 15;
const SURFACE = { downtown: 0, harbor: 0, tunnel: 1, boulevard: 2 };

const point = (x, y, gap) => ({ x, y, u: x, gap });

const PROFILE = [
  point(-200, 0.04),
  point(-60, 0.05),
  point(-30, 0.08),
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

export function createRoad(track, uniforms) {
  const ribbon = createRibbon(track, PROFILE, SEGMENTS, createRoadMaterial(uniforms), 'aRoad');
  const row = { s: 0, z: 0, w: 0 };
  const writeChunk = (slot, start) => {
    ribbon.write(slot, (i) => {
      row.s = start + (i / SEGMENTS) * VIEW.chunkLength;
      row.z = SURFACE[zoneAt(row.s)] ?? 0;
      row.w = waterDepthAt(row.s);
      return row;
    });
  };
  return { ...ribbon, writeChunk };
}
