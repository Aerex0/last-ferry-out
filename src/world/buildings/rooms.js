import * as THREE from 'three';
import { smoothstep } from '../../core/math.js';
import { lowestOver } from './damage.js';
import { insetPlan, insideDistance } from './footprints.js';
import { furnish } from './furniture.js';
import { chance } from './sections.js';
import { BAY, FLOOR, PART, SLAB } from './surface.js';
import { emitTornPatch } from './tornPatch.js';

const ROOM_DEPTH = 4.4;
const BAYS_PER_ROOM = 2;
/** Rooms are left out where the damage is further away than this. */
export const WOUND_VIEW = 4.2;
/** Walls and columns outlast the front by this many metres, so a hole shows the building's inside. */
const ROOM_REACH = 1.4;
const CORE_REACH = 3.6;
const WALL_THICKNESS = 0.16;
const COLUMN = 0.24;
const LIT = 0.35;
/** Wall coordinates of one room and the next lie this many metres apart, which tells the facade material where a room ends. */
export const ROOM_STRIDE = 8;

/** It gets darker with every metre behind the front. */
export const shadeInside = (corners, x, z) => 1 - 0.58 * smoothstep(0, 6, insideDistance(corners, x, z));

/**
 * Rooms behind the walls of a tier, two window bays each: { key, corner, along, inward, width, core, hasWall, pillar }.
 * `core` is where its back wall starts and ends along the front, `hasWall` tells whether a wall stands at its start, unless that is the corner of the building.
 */
function planRooms(corners, bays) {
  const core = insetPlan(corners, ROOM_DEPTH);
  return corners.flatMap((corner, edge) => {
    const own = bays.filter((bay) => bay.edge === edge);
    if (!own[0].visible) return [];
    const { normal, normalA } = own[0];
    const [along, inward] = [[normal[2], -normal[0]], [-normal[0], -normal[2]]];
    const metresAlong = ([x, z]) => (x - corner[0]) * along[0] + (z - corner[1]) * along[1];
    const [coreStart, coreEnd] = [metresAlong(core[edge]), metresAlong(core[(edge + 1) % core.length])];
    const rooms = [];
    for (let i = 0; i < own.length; i += BAYS_PER_ROOM) {
      const last = own[Math.min(i + BAYS_PER_ROOM, own.length) - 1];
      const [start, end] = [metresAlong(own[i].a), metresAlong(last.b)];
      rooms.push({
        key: Math.round(own[i].u / BAY), corner: own[i].a, along, inward, width: end - start,
        core: [Math.max(start, coreStart) - start, Math.min(end, coreEnd) - start],
        hasWall: i > 0 || normalA !== normal,
        pillar: last === own[i] ? null : last.a,
      });
    }
    return rooms;
  });
}

/** Returns rooms(corners, bays, { floor, ceilingReach }): writes what the holes of a floor show. `floorReach(y)` tells how far that floor outlasts the front. */
export function createRoomWriter(surface, spec, { field, floorReach, cells, near, rebar }) {
  const isLit = (room, floor) => chance(room.key + 0.5, floor * 7.7 + spec.seed) < LIT;

  /** A place in a room: metres along its front and behind it. */
  const placeIn = ({ corner, along, inward }, s, depth) => [corner[0] + along[0] * s + inward[0] * depth, corner[1] + along[1] * s + inward[1] * depth];

  const wall = (corners, room, from, to, y, { part, back, reach }) => {
    const [[ax, az], [bx, bz]] = [placeIn(room, ...from), placeIn(room, ...to)];
    if (lowestOver(field, [ax, az], [bx, bz], y, y + FLOOR) > WOUND_VIEW) return;
    const length = Math.hypot(bx - ax, bz - az);
    const normal = [-(bz - az) / length, 0, (bx - ax) / length];
    const start = room.key * ROOM_STRIDE + from[0];
    emitTornPatch(surface, {
      columns: cells, rows: cells, thickness: WALL_THICKNESS, isRagged: () => near,
      field: (x, height, z) => field(x, height, z) + reach,
      at(s, t) {
        const [x, z] = [ax + (bx - ax) * s, az + (bz - az) * s];
        return { point: [x, y + FLOOR * t, z], normal, uv: [start + length * s, y + FLOOR * t], shade: shadeInside(corners, x, z) };
      },
      part, cutPart: PART.broken, doubleSided: back,
    });
  };

  /** The frame of the building stands on where its front is gone; a broken column ends halfway up in bare bars. */
  const column = ([x, z], y) => {
    const front = field(x, y + FLOOR * 0.5, z);
    const isBroken = field(x, y + FLOOR, z) < -ROOM_REACH;
    if (front > 0.8 || field(x, y, z) < -ROOM_REACH) return;
    const top = y + (isBroken ? FLOOR * (0.25 + 0.4 * chance(x, z + y)) : FLOOR);
    const ring = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([sx, sz]) => [x + sx * COLUMN, z + sz * COLUMN]);
    ring.forEach(([cx, cz], i) => {
      const [nx, nz] = ring[(i + 1) % 4];
      surface.polygon([[cx, y, cz], [nx, y, nz], [nx, top, nz], [cx, top, cz]], [[i, y], [i + 0.5, y], [i + 0.5, top], [i, top]], PART.concrete, 0.85);
    });
    if (near && isBroken) for (const [cx, cz] of ring) rebar([cx, top, cz], [(cx - x) * 0.6, 1, (cz - z) * 0.6]);
  };

  /** The light of its lamp on a ceiling. */
  const litCeiling = (room, floor, reach) => {
    const y = (floor + 1) * FLOOR;
    emitTornPatch(surface, {
      columns: cells, rows: cells, thickness: 0.01,
      field: (x, _height, z) => field(x, y, z) + reach - 0.2,
      at(s, t) {
        const [along, depth] = [(1 - s) * room.width, 0.4 + (ROOM_DEPTH - 0.4) * t];
        const [x, z] = placeIn(room, along, depth);
        return { point: [x, y - SLAB - 0.03, z], normal: [0, -1, 0], uv: [room.key * ROOM_STRIDE + along, (floor + depth / 5) * FLOOR], shade: 0.9 };
      },
      part: PART.litRoom, cutPart: PART.litRoom, doubleSided: null,
    });
  };

  const furnishRoom = (room, floor, reach) => {
    const y = floor * FLOOR;
    const [far, isOpen] = [placeIn(room, room.width, 0), (a, b) => lowestOver(field, a, b, y, y + FLOOR) < -0.3];
    if (!isOpen(room.corner, far)) return;
    const { corner: [x, z], along, inward } = room;
    const frame = new THREE.Matrix4().makeBasis(new THREE.Vector3(along[0], 0, along[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-inward[0], 0, -inward[1])).setPosition(x, y, z);
    const own = { frame, width: room.width, ceiling: FLOOR - SLAB, isLit: isLit(room, floor), style: spec.style, draw: chance(room.key + 3.1, floor + spec.seed) };
    furnish(surface, own, (px, py, pz) => field(px, py, pz) + (py > y + 1 ? reach : floorReach(y)) > 0.6);
    if (own.isLit) litCeiling(room, floor, reach);
  };

  return (corners, bays, { floor, ceilingReach }) => {
    const y = floor * FLOOR;
    const plan = planRooms(corners, bays);
    plan.forEach((room, i) => {
      const paintOf = (other) => (other && isLit(other, floor) ? PART.litRoom : PART.interior);
      const part = paintOf(room);
      if (room.core[1] - room.core[0] > 1) wall(corners, room, [room.core[0], ROOM_DEPTH], [room.core[1], ROOM_DEPTH], y, { part, back: PART.interior, reach: CORE_REACH });
      if (room.hasWall) wall(corners, room, [0, 0.4], [0, ROOM_DEPTH], y, { part, back: paintOf(plan[i - 1]), reach: ROOM_REACH });
      if (room.pillar) column(placeIn({ ...room, corner: room.pillar }, 0, 0.7), y);
      if (near) furnishRoom(room, floor, ceilingReach);
    });
  };
}
