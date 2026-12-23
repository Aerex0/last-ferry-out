import { createRandom } from '../../core/math.js';
import { createDamageField } from './damage.js';
import { createReliefWriter } from './facadeRelief.js';
import { insetPlan, insideDistance, planBays, planCorners } from './footprints.js';
import { addRoofscape } from './roofscape.js';
import { createSurface, FLOOR, PART } from './surface.js';
import { emitTornPatch } from './tornPatch.js';

const SECTION_COUNT = 3;
const WALL = 0.38;
const SLAB = 0.32;
const ROOM_DEPTH = 4.4;
const WOUND_VIEW = 4.2;
const UNSEEN_TOPS = 9;
const DETAIL = { near: { wall: 4, slab: 1.35, room: 3 }, far: { wall: 2, slab: 3, room: 1 } };

const push = (point, direction, distance) => point.map((value, i) => value + direction[i] * distance);

/**
 * Builds one damaged building as a single geometry, street side at -x.
 * spec: { style, tiers: [{ plan, depth, width, radius, steps, floors, x, z, roof }], wounds, shears, seed, shops, balconies, fireEscape }
 */
export function createBuilding(spec, level) {
  const detail = DETAIL[level];
  const near = level === 'near';
  const random = createRandom(spec.seed);
  const field = createDamageField(spec);
  const surface = createSurface();
  const relief = createReliefWriter(surface, random);
  const totalFloors = spec.tiers.reduce((sum, tier) => sum + tier.floors, 0);
  const sectionFloors = Math.ceil(totalFloors / SECTION_COUNT);

  const enterFloor = (floor) => {
    const index = Math.min(SECTION_COUNT - 1, Math.floor(floor / sectionFloors));
    surface.setSection(index * sectionFloors * FLOOR, index);
  };

  /** Lowest field value over a wall panel, sampled coarsely. */
  const woundNear = ([ax, az], [bx, bz], y0, y1) => {
    let least = Infinity;
    for (const t of [0, 0.5, 1]) for (const v of [0, 0.5, 1]) least = Math.min(least, field(ax + (bx - ax) * t, y0 + (y1 - y0) * v, az + (bz - az) * t));
    return least;
  };

  const rebar = (point, direction) => {
    const length = 0.6 + random() * 1.5;
    const bend = push(point, [direction[0], -0.15 - random() * 0.5, direction[2]], length * 0.55);
    const tip = push(bend, [direction[0] * 0.4 + random() - 0.5, random() * 1.4 - 1, direction[2] * 0.4 + random() - 0.5], length * 0.6);
    const width = 0.05;
    for (const [from, to] of [[point, bend], [bend, tip]]) {
      const lifted = [push(from, [0, 1, 0], width), push(to, [0, 1, 0], width)];
      const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
      surface.polygon([from, to, lifted[1], lifted[0]], uvs, PART.rebar);
      surface.polygon([to, from, lifted[0], lifted[1]], uvs, PART.rebar);
    }
  };

  const hangingSheet = (point, outward) => {
    const along = [-outward[2], 0, outward[0]];
    const width = 0.8 + random() * 1.5;
    const drop = 1.2 + random() * 2.6;
    const swing = 0.2 + random() * 1.1;
    const twist = (random() - 0.5) * 0.9;
    const top = [point, push(point, along, width)];
    const middle = top.map((corner, i) => push(push(corner, [0, -1, 0], drop * 0.55), outward, swing * 0.35 + twist * i * 0.4));
    const foot = middle.map((corner, i) => push(push(corner, [0, -1, 0], drop * 0.45), outward, swing + twist * i));
    for (const [high, low] of [[top, middle], [middle, foot]]) {
      const sheet = [low[0], low[1], high[1], high[0]];
      const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
      surface.polygon(sheet, uvs, PART.curtain);
      surface.polygon([...sheet].reverse(), uvs, PART.curtain);
    }
  };

  const tornWall = (bay, floor) => {
    emitTornPatch(surface, {
      columns: detail.wall, rows: detail.wall, at: relief.patch(bay, floor), field, thickness: WALL,
      part: PART.facade, cutPart: PART.concrete, shade: 1, doubleSided: PART.interior,
      onCut(from, _to, outward) {
        if (!near) return;
        if (random() < 0.05) rebar(from, outward);
        if (field(from[0], from[1] - 0.5, from[2]) < 0 && random() < 0.09) hangingSheet(from, outward);
      },
    });
  };

  const wallBay = (bay, floor, style) => {
    const least = woundNear(bay.a, bay.b, floor * FLOOR, (floor + 1) * FLOOR);
    if (least < 0.25) tornWall(bay, floor);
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
      const torn = woundNear(bay.a, bay.b, floor * FLOOR, (floor + 1) * FLOOR) < 0.25;
      if (torn || floor % sectionFloors === 0) {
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

  const slab = (corners, y, { roof = false } = {}) => {
    const xs = corners.map(([x]) => x);
    const zs = corners.map(([, z]) => z);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const columns = Math.ceil((x1 - x0) / detail.slab);
    const rows = Math.ceil((z1 - z0) / detail.slab);
    const sagging = (x, z) => {
      const distance = Math.min(3.2, Math.max(0, field(x, y, z)));
      const edge = 1 - distance / 3.2;
      return edge * edge * (0.5 + 0.9 * Math.abs(Math.sin(x * 0.4 + z * 0.31 + y)));
    };
    emitTornPatch(surface, {
      columns, rows,
      at(s, t) {
        const x = x0 + (x1 - x0) * s;
        const z = z1 + (z0 - z1) * t;
        return { point: [x, y - sagging(x, z), z], normal: [0, 1, 0], uv: [x, z] };
      },
      field([x, , z]) {
        const broken = field(x, y, z);
        const useful = roof ? broken : Math.min(broken, WOUND_VIEW - broken);
        return Math.min(useful, insideDistance(corners, x, z) - 0.06);
      },
      thickness: SLAB, part: y > UNSEEN_TOPS && !near ? null : PART.concrete, cutPart: PART.concrete, shade: 0.95, doubleSided: PART.concrete,
      onCut(from) {
        if (!near || random() > 0.2 || field(from[0], y, from[2]) > 0.4) return;
        const angle = random() * Math.PI * 2;
        rebar(push(from, [0, -1, 0], SLAB * 0.5), [Math.cos(angle), 0, Math.sin(angle)]);
      },
    });
  };

  const roomWall = ([ax, az], [bx, bz], y) => {
    const least = woundNear([ax, az], [bx, bz], y, y + FLOOR);
    if (least > WOUND_VIEW) return;
    const length = Math.hypot(bx - ax, bz - az) || 1;
    const normal = [-(bz - az) / length, 0, (bx - ax) / length];
    const start = ax * 1.7 + az;
    emitTornPatch(surface, {
      columns: detail.room, rows: detail.room, field, thickness: 0.16,
      at: (s, t) => ({ point: [ax + (bx - ax) * s, y + FLOOR * t, az + (bz - az) * s], normal, uv: [start + length * s, y + FLOOR * t] }),
      part: PART.interior, cutPart: PART.concrete, shade: 0.9, doubleSided: PART.interior,
    });
  };

  const rooms = (corners, bays, y) => {
    const core = insetPlan(corners, ROOM_DEPTH);
    core.forEach((corner, i) => roomWall(corner, core[(i + 1) % core.length], y));
    bays.forEach(({ a, normalA }, i) => {
      if (i % 2 === 0) roomWall([a[0] - normalA[0] * 0.3, a[1] - normalA[2] * 0.3], [a[0] - normalA[0] * ROOM_DEPTH, a[1] - normalA[2] * ROOM_DEPTH], y);
    });
  };

  const isDamaged = (corners, y) => corners.some(([x, z]) => field(x, y, z) < 1) || planBays(corners).some(({ a }) => field(a[0], y, a[1]) < 1);

  const tierFloor = (tier, bays, corners, floor, local, isBase) => {
    enterFloor(floor);
    const y = floor * FLOOR;
    const style = isBase && local === 0 && spec.shops ? 'shop' : spec.style;
    if (near) {
      for (const bay of bays) {
        if (bay.visible) wallBay(bay, floor, style);
        else farColumn(bay, floor, 1);
      }
    }
    if (isDamaged(corners, y + FLOOR * 0.5) || isDamaged(corners, y)) {
      if (floor > 0) slab(corners, y);
      if (near || local % 2 === 0) rooms(corners, bays, y);
    }
  };

  const ledges = (tier, bays, base, isBase) => {
    const ledge = (floor, t, reach, height) => {
      enterFloor(floor);
      for (const bay of bays) {
        const y = (floor + t) * FLOOR;
        if (woundNear(bay.a, bay.b, y - 0.6, y + 0.6) > 0.6) relief.cornice(bay, floor, t, reach, height);
      }
    };
    const top = base + tier.floors - 1;
    ledge(top, 0.97, spec.style === 'glass' ? 0.25 : 0.75, 0.75);
    if (near && isBase && spec.style !== 'glass') ledge(0, 0.96, 0.45, 0.4);
    if (near && spec.style === 'stone' && tier.floors > 4) ledge(top - 1, 0.95, 0.35, 0.3);
  };

  let base = 0;
  spec.tiers.forEach((tier, index) => {
    const shift = ([x, z]) => [x + (tier.x ?? 0), z + (tier.z ?? 0)];
    const corners = planCorners(tier).map(shift);
    const bays = planBays(corners);
    bays.forEach((bay, i) => {
      bay.balcony = spec.balconies > 0 && i % spec.balconies === 1;
      bay.fireEscape = spec.fireEscape === i;
    });
    if (!near) for (const bay of bays) farColumn(bay, base, tier.floors);
    for (let local = 0; local < tier.floors; local++) tierFloor(tier, bays, corners, base + local, local, index === 0);
    base += tier.floors;
    enterFloor(base - 1);
    slab(corners, base * FLOOR, { roof: true });
    ledges(tier, bays, base - tier.floors, index === 0);
    addRoofscape(surface, tier.roof ?? [], base * FLOOR, field);
  });
  return surface.toGeometry();
}
