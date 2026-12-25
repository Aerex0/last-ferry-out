import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { writeBrokenSlab } from './brokenSlab.js';
import { fallOf, hangOf } from './burstMotion.js';
import { createDamageField, lowestOver } from './damage.js';
import { createReliefWriter, ledgesOf, styleOf } from './facadeRelief.js';
import { insideDistance, layoutTiers } from './footprints.js';
import { createRebar } from './rebar.js';
import { chance, createSections } from './sections.js';
import { BAY, createSurface, FLOOR, LEDGE_ROOM, PART, ROOF_GRID, SLAB, TORN_BELOW, WALL, WALL_GRID } from './surface.js';
import { emitTornPatch } from './tornPatch.js';

/** How a wall or a roof breaks: metres between the middles of its parts, and how much further than the others each kind of part reaches. */
const PIECES = { spacing: 2.2, reaches: [2.6, 1.2, 0.5, 0, 0] };
const SHARDS = { spacing: 1.35, reaches: [0.4, 0] };
const RAGGED = 0.7;
/** Share of the lost window bays that come down in one block with their floor, and of the small pieces along the rim that stay hanging. */
const BLOCKS = 0.55;
const HANGING = 0.5;
const HANGING_RADIUS = 2.1;
/** Metres of floor that such a block may take along, at its shortest and longest corner. */
const STUB = [1, 3];

/** From 0 at the foot of the wound that (x, y, z) belongs to, to 1 at its top. */
function heightInWound({ wounds = [], shears = [] }, roof, [x, y, z]) {
  let nearest = Infinity;
  let share = 1;
  for (const { at, size } of wounds) {
    const reach = Math.hypot((x - at[0]) / size[0], (y - at[1]) / size[1], (z - at[2]) / size[2]);
    if (reach >= nearest) continue;
    nearest = reach;
    share = (y - at[1] + size[1]) / (2 * size[1]);
  }
  if (nearest > 1.4 && shears.length) share = (y - shears[0].at[1]) / (roof - shears[0].at[1]);
  return Math.min(1, Math.max(0, share));
}

/** Which part a spot of a wall belongs to: that of the nearest of many scattered middles, big parts reaching further and all borders ragged. */
function partAt(u, v, { spacing, reaches }, seed) {
  const [column, row] = [Math.floor(u / spacing), Math.floor(v / spacing)];
  let nearest = Infinity;
  let part = '';
  for (let i = column - 2; i <= column + 2; i++) {
    for (let j = row - 2; j <= row + 2; j++) {
      const away = Math.hypot((i + chance(i, j + seed)) * spacing - u, (j + chance(j, i - seed)) * spacing - v);
      const reach = reaches[Math.floor(chance(i * 5.3 - seed, j * 7.1) * reaches.length)];
      const distance = away - reach + RAGGED * chance(u * 3.1 + i, v * 2.3 + j);
      if (distance >= nearest) continue;
      nearest = distance;
      part = `${i} ${j}`;
    }
  }
  return part;
}

const createPart = (own) => ({ own, sum: [0, 0, 0], corners: [], rim: null });
const middleOf = ({ sum, corners }) => sum.map((value) => value / corners.length);
const furthest = ({ corners }, middle) => Math.max(...corners.map((corner) => Math.hypot(...corner.map((value, i) => value - middle[i]))));

/**
 * The skin that a damaged building has lost, in pieces that fit its torn edges: { geometry, pieces }, or null if nothing is missing.
 * Whole window bays come with a part of their floor, the rest in ragged chunks of every size.
 * The attributes aPiece, aDrop and aShard are explained in burstMotion.js; `pieces` lists those that fall: { x, y, z, radius, leaves, falls, out },
 * the first to leave first.
 */
export function createPlug(spec) {
  const damage = createDamageField(spec);
  const missing = (x, y, z) => -damage(x, y, z);
  const random = createRandom(spec.seed + 1);
  const sectionAt = createSections(spec);
  const surface = createSurface();
  const tiers = layoutTiers(spec);
  const roof = FLOOR * tiers.reduce((sum, { tier }) => sum + tier.floors, 0);
  const buildingLine = -spec.tiers[0].depth / 2;
  const pieces = new Map();
  const shards = new Map();
  const owners = [];
  let piece = null;
  let shard = null;

  const partOf = (parts, name) => {
    if (!parts.has(name)) parts.set(name, createPart(0.01 + 0.98 * random()));
    return parts.get(name);
  };
  /** Everything written from now on belongs to this shard of this piece. */
  const enter = (pieceName, shardName, isRoof = false) => {
    piece = partOf(pieces, pieceName);
    piece.isRoof = isRoof;
    shard = partOf(shards, `${pieceName} / ${shardName}`);
  };
  const writer = {
    polygon(points, ...rest) {
      surface.polygon(points, ...rest);
      for (const point of points) {
        for (const part of [piece, shard]) {
          part.corners.push(point);
          part.sum = part.sum.map((value, i) => value + point[i]);
        }
        owners.push({ piece, shard });
      }
    },
  };
  const relief = createReliefWriter(writer);
  const rebar = createRebar(writer, random);
  const enterFloor = (floor) => {
    const { index, foot } = sectionAt(floor);
    surface.setSection(foot, index);
  };
  const onCut = ([x, y, z]) => {
    if (!piece.rim || y > piece.rim[1]) piece.rim = [x, y, z];
  };

  const isGone = ({ a, b }, floor) => lowestOver(missing, a, b, floor * FLOOR, (floor + 1) * FLOOR) > 0.4;

  const floorStub = (at) => {
    const place = (along, depth, drop) => {
      const { point, normal } = at(along, 0);
      return [point[0] - normal[0] * depth, point[1] - drop, point[2] - normal[2] * depth];
    };
    writeBrokenSlab(writer, place, { root: WALL, reach: STUB }, random, rebar);
  };

  /** One window bay with all its relief, closed at the back. */
  const wholeBay = (bay, floor, name) => {
    enter(name, `wall ${bay.u}`);
    relief.bay(bay, floor, styleOf(spec, floor));
    const at = relief.patch(bay, floor);
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([s, t]) => at(s, t));
    const inner = corners.map(({ point, normal }) => point.map((value, i) => value - normal[i] * WALL));
    writer.polygon([...inner].reverse(), corners.map(({ uv }) => uv).reverse(), PART.interior, 0.7);
    corners.forEach(({ point, uv }, i) => {
      const next = (i + 1) % 4;
      writer.polygon([corners[next].point, point, inner[i], inner[next]], [corners[next].uv, uv, uv, corners[next].uv], PART.broken, 0.9);
    });
    if (floor === 0 || random() < 0.2) return;
    enter(name, `floor ${bay.u}`);
    floorStub(at);
  };

  const raggedWall = (bay, floor, tier) => {
    const spot = (column, row) => [bay.u + ((column + 0.5) / WALL_GRID) * BAY, (floor + (row + 0.5) / WALL_GRID) * FLOOR];
    const pieceAt = (column, row) => `${tier} ${partAt(...spot(column, row), PIECES, tier + 3)}`;
    const shardAt = (column, row) => partAt(...spot(column, row), SHARDS, tier + 11);
    const at = relief.patch(bay, floor);
    emitTornPatch(writer, {
      columns: WALL_GRID, rows: WALL_GRID, at, field: missing, thickness: WALL, isRagged: () => true,
      part: PART.facade, cutPart: PART.broken, doubleSided: PART.interior, onCut,
      groupAt: (column, row) => `${pieceAt(column, row)} / ${shardAt(column, row)}`,
      onCell: (column, row) => enter(pieceAt(column, row), shardAt(column, row)),
    });
  };

  /** Bays leave in pairs that are laid like bricks from floor to floor. */
  const wall = (bay, i, floor, tier) => {
    if (lowestOver(damage, bay.a, bay.b, floor * FLOOR, (floor + 1) * FLOOR) >= TORN_BELOW) return;
    enterFloor(floor);
    const pair = Math.floor((i + (floor % 2)) / 2);
    if (bay.wide && isGone(bay, floor) && chance(pair * 3.7 + tier, floor) < BLOCKS) wholeBay(bay, floor, `block ${tier} ${pair} ${floor}`);
    else raggedWall(bay, floor, tier);
  };

  const ledges = ({ bays, ...layout }) => {
    for (const { floor, t, reach, height } of ledgesOf(spec, layout, true)) {
      enterFloor(floor);
      const y = (floor + t) * FLOOR;
      for (const bay of bays) {
        if (lowestOver(damage, bay.a, bay.b, y - LEDGE_ROOM, y + LEDGE_ROOM) > LEDGE_ROOM) continue;
        enter(`ledge ${floor} ${t} ${bay.u}`, '');
        relief.cornice(bay, floor, t, reach, height);
      }
    }
  };

  const cover = (corners, floor, tier) => {
    const [xs, zs] = [0, 1].map((axis) => corners.map((corner) => corner[axis]));
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const [columns, rows] = [Math.ceil((x1 - x0) / ROOF_GRID), Math.ceil((z1 - z0) / ROOF_GRID)];
    const spot = (column, row) => [(column + 0.5) * ROOF_GRID, (row + 0.5) * ROOF_GRID];
    const pieceAt = (column, row) => `roof ${tier} ${partAt(...spot(column, row), PIECES, tier + 7)}`;
    const shardAt = (column, row) => partAt(...spot(column, row), { ...SHARDS, spacing: 2 }, tier + 5);
    enterFloor(floor - 1);
    emitTornPatch(writer, {
      columns, rows,
      at(s, t) {
        const [x, z] = [x0 + (x1 - x0) * s, z1 + (z0 - z1) * t];
        return { point: [x, floor * FLOOR, z], normal: [0, 1, 0], uv: [x, z], shade: 0.95 };
      },
      field: (x, y, z) => Math.min(missing(x, y, z), insideDistance(corners, x, z) - 0.06),
      thickness: SLAB, part: PART.concrete, cutPart: PART.broken, doubleSided: PART.concrete, isRagged: () => true,
      groupAt: (column, row) => `${pieceAt(column, row)} / ${shardAt(column, row)}`,
      onCell: (column, row) => enter(pieceAt(column, row), shardAt(column, row), true),
    });
  };

  tiers.forEach((layout, tier) => {
    const { bays, base, corners } = layout;
    const top = base + layout.tier.floors;
    for (let floor = base; floor < top; floor++) bays.forEach((bay, i) => wall(bay, i, floor, tier));
    ledges(layout);
    cover(corners, top, tier);
  });
  if (!owners.length) return null;

  const falling = [];
  const isWritten = ({ corners }) => corners.length > 0;
  for (const part of [...shards.values()].filter(isWritten)) part.middle = middleOf(part);
  for (const part of [...pieces.values()].filter(isWritten)) {
    const [x, y, z] = middleOf(part);
    const { own, rim } = part;
    const radius = furthest(part, [x, y, z]);
    const high = heightInWound(spec, roof, [x, y, z]);
    part.middle = [x, y, z];
    part.isHanging = rim !== null && !part.isRoof && rim[1] > y + 0.4 && radius < HANGING_RADIUS && own < HANGING;
    const motion = part.isHanging
      ? hangOf({ turn: 0.85 * Math.atan2(rim[2] - z, rim[1] - y), high, own })
      : fallOf({ y, beyond: x - buildingLine, radius, high, own });
    part.drop = [motion.leaves, motion.falls, motion.out, high];
    if (!part.isHanging) falling.push({ x, y, z, radius, ...motion });
  }

  const geometry = surface.toGeometry();
  const attribute = (name, read) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(owners.flatMap(read), 4));
  attribute('aPiece', ({ piece: { middle, own, isRoof } }) => [...middle, isRoof ? -own : own]);
  attribute('aDrop', ({ piece: { drop } }) => drop);
  attribute('aShard', ({ piece: { isHanging, rim }, shard: { middle, own } }) => [...(isHanging ? rim : middle), own]);
  return { geometry, pieces: falling.sort((a, b) => a.leaves - b.leaves) };
}
