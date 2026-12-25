import * as THREE from 'three';
import { VIEW } from '../config.js';
import { createRandom } from '../core/math.js';
import { detailFor } from './detailLevel.js';
import { FIRE_FIELDS } from './fireLights.js';
import { legAt, zoneAt } from './route.js';
import { allKinds, SCENERY } from './scenery/index.js';
import { addSetPieces } from './scenery/setPieces.js';
import { firstChunk, lastChunk, nextMissingChunk, SLOT_COUNT, slotOf } from './streaming.js';
import { ZONES } from './zones.js';

const DETAIL_BEHIND = 12;
/** Scanned props show their finest shapes around the place this far ahead of the player. */
const FOCUS_AHEAD = 18;
const MAX_FIRES = 6;

/** Streams 60 m chunks of scenery and road into fixed per-slot storage. */
export function createChunks(ctx, pool, ribbons, assets) {
  const { track } = ctx;
  let composedFor = null;
  for (const [name, definition] of Object.entries(allKinds(assets))) {
    pool.define(name, definition);
    if (!definition.scan) continue;
    assets.models.whenReady(definition.scan, (geometries) => {
      pool.reshape(name, geometries);
      composedFor = null;
    });
  }

  const held = new Array(SLOT_COUNT).fill(null);
  const fires = Array.from({ length: SLOT_COUNT }, () => ({ count: 0, data: new Float32Array(MAX_FIRES * FIRE_FIELDS) }));
  const buildings = Array.from({ length: SLOT_COUNT }, () => []);
  /** What stands on the ground in each slot, for whatever moves the ground: { kind, index, s, x, y }. */
  const standing = Array.from({ length: SLOT_COUNT }, () => []);
  const order = new Array(SLOT_COUNT).fill(0);
  const matrix = new THREE.Matrix4();
  const fitting = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const borders = { start: 0, near: 0, end: 0 };
  const focus = new THREE.Vector3();

  const toMatrix = ({ s, x, y = 0, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = 1, sz = 1 }) => {
    track.toWorld(s, x, y, position);
    rotation.setFromEuler(euler.set(pitch, track.yaw(s) + yaw, roll));
    return matrix.compose(position, rotation, scale.set(sx, sy, sz));
  };

  /** A place on a building, in the building's own space: { on, x, y, z, yaw }. */
  const toMatrixOn = ({ on, x, y, z, yaw }) => toMatrix(on).multiply(fitting.makeRotationY(yaw).setPosition(x, y, z));

  const createContext = (index, slot) => {
    const point = new THREE.Vector3();
    return {
      index,
      random: createRandom(index * 7919 + 1013),
      yaw: track.yaw,
      point: (s, x, y) => track.toWorld(s, x, y, point),
      add(kind, place, color, values) {
        const added = pool.add(kind, slot, place.on ? toMatrixOn(place) : toMatrix(place), color, values);
        if (added >= 0 && !place.on) standing[slot].push({ kind, index: added, s: place.s, x: place.x, y: place.y ?? 0 });
      },
      every(spacing, place) {
        for (let s = Math.ceil(this.from / spacing) * spacing; s < this.to; s += spacing) place(s);
      },
      fire({ s, x, y, reach = 13 }, size) {
        const list = fires[slot];
        if (list.count >= MAX_FIRES) return;
        track.toWorld(s, x, y + size, point);
        list.data.set([point.x, point.y, point.z, size, s, reach], list.count++ * FIRE_FIELDS);
      },
      building: (building) => buildings[slot].push(building),
    };
  };

  // A chunk that straddles a leg boundary is built as one span per leg.
  const buildScenery = (chunk, start, end) => {
    let from = start;
    while (from < end) {
      const leg = legAt(from);
      const to = from < 0 ? Math.min(0, end) : Math.min(end, leg.end);
      chunk.zone = leg.leg.zone;
      chunk.from = from;
      chunk.to = to;
      chunk.length = to - from;
      chunk.legStart = leg.start;
      chunk.legEnd = leg.end;
      SCENERY[ZONES[chunk.zone].scenery].build(chunk);
      addSetPieces(chunk);
      if (to === leg.end) addPortal(chunk, leg);
      from = to;
    }
  };

  const addPortal = (chunk, leg) => {
    const inside = leg.leg.zone === 'tunnel';
    if (inside === (zoneAt(leg.end) === 'tunnel')) return;
    chunk.add('portal', { s: leg.end, x: 0, yaw: inside ? Math.PI : 0 }, undefined, [1]);
  };

  const build = (index) => {
    const slot = slotOf(index);
    const start = index * VIEW.chunkLength;
    pool.clearSlot(slot);
    fires[slot].count = 0;
    buildings[slot].length = 0;
    standing[slot] = [];
    buildScenery(createContext(index, slot), start, start + VIEW.chunkLength);
    for (const ribbon of ribbons) ribbon.writeChunk(slot, start);
    held[slot] = index;
  };

  const compose = (s) => {
    const first = firstChunk(s);
    const last = lastChunk(s);
    const density = ctx.quality.settings.sceneryDensity;
    const chunkAhead = (distance) => Math.floor((s + distance * density) / VIEW.chunkLength);
    const [firstNear, lastNear] = [chunkAhead(-DETAIL_BEHIND), chunkAhead(detailFor(ctx.quality.settings).reliefAhead)];
    let count = 0;
    const append = (index) => {
      if (index >= first && index <= last && held[slotOf(index)] === index) order[count++] = slotOf(index);
    };
    for (let index = firstNear; index <= lastNear; index++) append(index);
    borders.near = count;
    for (let index = lastNear + 1; index <= last; index++) append(index);
    for (let index = firstNear - 1; index >= first; index--) append(index);
    borders.end = count;
    pool.compose(order, borders, focusAt(s));
  };

  const focusAt = (s) => {
    track.toWorld(s + FOCUS_AHEAD, 0, 0, focus);
    return { x: focus.x, z: focus.z, share: ctx.quality.settings.sceneryDensity };
  };

  const update = (s) => {
    const current = Math.floor(s / VIEW.chunkLength);
    const missing = nextMissingChunk(held, s);
    if (missing !== null) build(missing);
    if (missing !== null || current !== composedFor) {
      compose(s);
      composedFor = current;
    } else pool.refine(focusAt(s));
  };

  const fill = (s) => {
    held.fill(null);
    for (let index = nextMissingChunk(held, s); index !== null; index = nextMissingChunk(held, s)) build(index);
    compose(s);
    composedFor = Math.floor(s / VIEW.chunkLength);
  };

  return { update, fill, fires, buildings, standing };
}
