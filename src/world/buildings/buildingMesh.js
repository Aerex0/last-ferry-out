import { createRandom, lerp } from '../../core/math.js';
import { writeBrokenSlab } from './brokenSlab.js';
import { createDamageField, lowestOver } from './damage.js';
import { createReliefWriter, ledgesOf, styleOf } from './facadeRelief.js';
import { insideDistance, layoutTiers, planBays } from './footprints.js';
import { createRebar } from './rebar.js';
import { addRoofscape } from './roofscape.js';
import { createRoomWriter, shadeInside, WOUND_VIEW } from './rooms.js';
import { chance, createSections } from './sections.js';
import { createSurface, FLOOR, LEDGE_ROOM, LOOSE, PART, ROOF_GRID, SLAB, TORN_BELOW, WALL, WALL_GRID } from './surface.js';
import { emitTornPatch } from './tornPatch.js';

/** Floors outlast the front by this many metres. */
const FLOOR_REACH = [0.4, 2.8];
/** Floors break off in small steps up to this far from the break itself; elsewhere they just end out of sight. */
const RAGGED = 1.6;
const UNSEEN_TOPS = 9;
const DETAIL = { near: { wall: WALL_GRID, slab: ROOF_GRID, room: 3 }, far: { wall: 2, slab: 3, room: 1 } };
/** Plates that broke off the edge of a floor and hang from their steel: how many per metre of edge, and how far apart at least. */
const PLATE = { share: 0.3, spacing: 2.4, width: [1.1, 2.6], reach: [0.7, 2.3], turn: [0.75, 1.5] };

const push = (point, direction, distance) => point.map((value, i) => value + direction[i] * distance);
const distanceTo = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));

/**
 * Builds one damaged building as a single geometry, street side at -x.
 * spec: { style, tiers: [{ plan, depth, width, radius, steps, floors, x, z, roof }], wounds, shears, seed, shops, balconies }
 */
export function createBuilding(spec, level) {
  const detail = DETAIL[level];
  const near = level === 'near';
  const random = createRandom(spec.seed);
  const field = createDamageField(spec);
  const surface = createSurface();
  const relief = createReliefWriter(surface);
  const rebar = createRebar(surface, random);
  const sectionAt = createSections(spec);
  const floorReach = (y) => lerp(...FLOOR_REACH, chance(y, spec.seed));
  const writeRooms = createRoomWriter(surface, spec, { field, floorReach, cells: detail.room, near, rebar });

  const enterFloor = (floor) => {
    const { index, foot } = sectionAt(floor);
    surface.setSection(foot, index);
  };

  const woundNear = (a, b, y0, y1) => lowestOver(field, a, b, y0, y1);

  const hangingSheet = (point, outward) => {
    const along = [-outward[2], 0, outward[0]];
    const width = 0.7 + random() * 0.8;
    const drop = 1.2 + random() * 1.8;
    const swing = 0.2 + random() * 1.1;
    const twist = (random() - 0.5) * 0.9;
    const top = [point, push(point, along, width)];
    const middle = top.map((corner, i) => push(push(corner, [0, -1, 0], drop * 0.55), outward, swing * 0.35 + twist * i * 0.4));
    const foot = middle.map((corner, i) => push(push(corner, [0, -1, 0], drop * 0.45), outward, swing + twist * i));
    for (const [high, low] of [[top, middle], [middle, foot]]) {
      const sheet = [low[0], low[1], high[1], high[0]];
      const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
      surface.polygon(sheet, uvs, PART.curtain + LOOSE);
      surface.polygon([...sheet].reverse(), uvs, PART.curtain + LOOSE);
    }
  };

  const tornWall = (bay, floor) => {
    emitTornPatch(surface, {
      columns: detail.wall, rows: detail.wall, at: relief.patch(bay, floor), field, thickness: WALL,
      part: PART.facade, cutPart: PART.broken, doubleSided: PART.interior, isRagged: () => near,
      onCut(from, to, outward) {
        if (!near) return;
        const length = distanceTo(from, to);
        if (random() < 0.1 * length) rebar(from, outward);
        if (field(from[0], from[1] - 0.5, from[2]) < 0 && random() < 0.07 * length) hangingSheet(from, outward);
      },
    });
  };

  const wallBay = (bay, floor, style) => {
    const least = woundNear(bay.a, bay.b, floor * FLOOR, (floor + 1) * FLOOR);
    if (least < TORN_BELOW) tornWall(bay, floor);
    else relief.bay(bay, floor, style);
  };

  /** Distant walls: one tall panel per bay and section, torn only where damaged. */
  const farColumn = (bay, base, floors) => {
    let start = base;
    const flush = (end) => {
      if (end > start) {
        enterFloor(start);
        relief.flat(bay, start, end - start);
      }
    };
    for (let floor = base; floor < base + floors; floor++) {
      const torn = woundNear(bay.a, bay.b, floor * FLOOR, (floor + 1) * FLOOR) < TORN_BELOW;
      if (torn || sectionAt(floor).isFirst) {
        flush(floor);
        start = floor;
      }
      if (torn) {
        enterFloor(floor);
        tornWall(bay, floor);
        start = floor + 1;
      }
    }
    flush(base + floors);
  };

  /** Bars stick out side by side wherever concrete broke. */
  const rebarAlong = (from, to, direction) => {
    const bars = Math.floor(distanceTo(from, to) / 0.45 + random());
    for (let i = 0; i < bars; i++) if (random() < 0.7) rebar(from.map((value, axis) => value + ((to[axis] - value) * (i + 0.5)) / bars), direction);
  };

  const between = ([from, to]) => lerp(from, to, random());

  /** Broken plates hang from the edge of a floor by their steel. */
  const hangPlates = (edges) => {
    const hung = [];
    for (const { middle, outward, length } of edges) {
      if (random() > PLATE.share * length || hung.some((other) => distanceTo(other, middle) < PLATE.spacing)) continue;
      hung.push(middle);
      const [width, turn] = [between(PLATE.width), between(PLATE.turn)];
      const along = [-outward[2], 0, outward[0]];
      const [down, back] = [[Math.cos(turn), -Math.sin(turn)], [Math.sin(turn), Math.cos(turn)]].map(([out, up]) => [outward[0] * out, up, outward[2] * out]);
      const place = (share, depth, drop) => push(push(push(middle, along, (share - 0.5) * width), down, depth), back, -drop);
      writeBrokenSlab(surface, place, { root: 0.12, reach: PLATE.reach }, random, rebar);
    }
  };

  const slab = (corners, y, { roof = false } = {}) => {
    const xs = corners.map(([x]) => x);
    const zs = corners.map(([, z]) => z);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const columns = Math.ceil((x1 - x0) / detail.slab);
    const rows = Math.ceil((z1 - z0) / detail.slab);
    const reach = roof ? 0 : floorReach(y);
    const edges = [];
    emitTornPatch(surface, {
      columns, rows,
      isRagged: ([x, , z]) => near && Math.abs(field(x, y, z) + reach) < RAGGED,
      at(s, t) {
        const x = x0 + (x1 - x0) * s;
        const z = z1 + (z0 - z1) * t;
        return { point: [x, y, z], normal: [0, 1, 0], uv: [x, z], shade: roof ? 0.95 : shadeInside(corners, x, z) };
      },
      field(x, _height, z) {
        const front = field(x, y, z);
        const useful = roof ? front : Math.min(front + reach, WOUND_VIEW - front);
        return Math.min(useful, insideDistance(corners, x, z) - 0.06);
      },
      thickness: SLAB, part: y > UNSEEN_TOPS && !near ? null : PART.concrete, cutPart: PART.broken, doubleSided: PART.concrete,
      onCut(from, to) {
        if (!near || field(from[0], y, from[2]) + reach > 0.4) return;
        const length = distanceTo(from, to) || 1;
        const across = [(to[2] - from[2]) / length, 0, (from[0] - to[0]) / length];
        const side = field(from[0] + across[0], y, from[2] + across[2]) < field(from[0], y, from[2]) ? 1 : -1;
        const outward = across.map((value) => value * side);
        rebarAlong(push(from, [0, -1, 0], SLAB * 0.5), push(to, [0, -1, 0], SLAB * 0.5), outward);
        edges.push({ middle: from, outward, length });
      },
    });
    hangPlates(edges);
  };

  const isDamaged = (corners, y) => corners.some(([x, z]) => field(x, y, z) < 1) || planBays(corners).some(({ a }) => field(a[0], y, a[1]) < 1);

  const tierFloor = ({ tier, bays, corners, base }, floor) => {
    enterFloor(floor);
    const y = floor * FLOOR;
    const style = styleOf(spec, floor);
    if (near) {
      for (const bay of bays) {
        if (bay.visible) wallBay(bay, floor, style);
        else farColumn(bay, floor, 1);
      }
    }
    if (isDamaged(corners, y + FLOOR * 0.5) || isDamaged(corners, y)) {
      if (floor > 0) slab(corners, y);
      const isTop = floor === base + tier.floors - 1;
      if (near || (floor - base) % 2 === 0) writeRooms(corners, bays, { floor, ceilingReach: isTop ? 0 : floorReach(y + FLOOR) });
    }
  };

  const ledges = ({ tier, bays, base }) => {
    for (const { floor, t, reach, height } of ledgesOf(spec, { tier, base }, near)) {
      enterFloor(floor);
      const y = (floor + t) * FLOOR;
      for (const bay of bays) if (woundNear(bay.a, bay.b, y - LEDGE_ROOM, y + LEDGE_ROOM) > LEDGE_ROOM) relief.cornice(bay, floor, t, reach, height);
    }
  };

  for (const layout of layoutTiers(spec)) {
    const { tier, corners, bays, base } = layout;
    if (!near) for (const bay of bays) farColumn(bay, base, tier.floors);
    const top = base + tier.floors;
    for (let floor = base; floor < top; floor++) tierFloor(layout, floor);
    enterFloor(top - 1);
    slab(corners, top * FLOOR, { roof: true });
    ledges(layout);
    addRoofscape(surface, tier.roof ?? [], top * FLOOR, field);
  }
  return surface.toGeometry();
}
