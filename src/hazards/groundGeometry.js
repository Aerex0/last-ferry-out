import * as THREE from 'three';
import { createRandom, lerp } from '../core/math.js';
import { groundAt, INNER_EDGE, PATTERN, STRIPS } from './groundPlates.js';

/**
 * What a corner belongs to. Cut sides have their depth below the surface instead, the tops of plates how far away their
 * edge is, but negative. `earth` is the floor of the hole and what sticks to a plate from below.
 */
export const PART = { earth: 5, steel: 9, pipe: 10, cable: 11 };

const ATTRIBUTES = { position: 3, aPlate: 4, aMove: 4, aCut: 2, aBlock: 3 };
/** Levels below the surface at which a cut side has corners, and how far these stand back from the edge. */
const PLATE_CUT = [[0, 0], [0.09, 0.03], [1, 0.1]];
const WALL_CUT = [[0, 0], [0.09, 0.02], [0.45, 0.07], [1.2, -0.05], [2.8, -0.3]];
/** The underside of a plate in rings: their share of the way from its edge to its middle, and how deep they hang in metres. */
const BELLY = [{ inwards: [0, 0], deep: [0, 0] }, { inwards: [0.2, 0.42], deep: [0.02, 0.17] }, { inwards: [0.55, 0.82], deep: [0.03, 0.2] }];
const STEEL_SHARE = 0.4;
/** Where and how large lumps are, how fast they fly up, and from what depths they come. */
const LUMPS = {
  count: 50, across: [0.4, 3.8], size: [0.1, 0.46], leap: [4, 9], cuts: [0.13, 0.7],
  faces: [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]],
};
/** Pipes in the hole: metres from the inner edge, below the surface and across, and the pieces that are left of them. */
const PIPES = [
  { out: 1.5, deep: 0.95, radius: 0.2, pieces: [[-0.2, 5.6], [8.9, 20.2]] },
  { out: 3, deep: 1.3, radius: 0.11, pieces: [[-0.2, 12.4], [14, 20.2]] },
];
const CABLES = 7;
const FLOOR = { deep: [1.6, 2.5], cell: 0.9, rows: 22 };
/** Depth of each row of the floor where that of the road meets that beside it. */
const SEAM = Array.from({ length: FLOOR.rows }, (_, row) => lerp(...FLOOR.deep, (row * 0.618) % 1));
/**
 * What stays standing around a hole beside the road: how far out it is at each depth, and whether it looks out from the
 * road or back to it. The side of the road, with a reach below zero, goes together with the road.
 */
const BANKS = [
  { x: INNER_EDGE, rows: [[-0.02, 0], [0, 0.09], [0.08, 0.5], [0, 1.2], [-0.2, 2.8]], columns: 40, faces: 1, reach: -1 },
  { x: PATTERN.half, rows: [[0, -0.14], [0.05, 0], [-0.05, 0.6], [-0.3, 2.8]], columns: 25, faces: -1, reach: 1 },
];
const RAGGED = 0.1;

/** For what does not belong to a plate. */
const STILL = { x: 0, s: 0, number: 0, isLoose: false, leap: 0, rest: 0, tip: 0, towards: 0, reach: 0, block: { x: 0, s: 0, number: 0 } };

function createSkin() {
  const lists = Object.fromEntries(Object.keys(ATTRIBUTES).map((name) => [name, []]));
  const index = [];
  let count = 0;
  return {
    corner(x, y, s, plate, cut) {
      lists.position.push(x, y, -s);
      lists.aPlate.push(plate.x, plate.s, plate.number, plate.isLoose ? 1 : 0);
      lists.aMove.push(plate.leap, plate.rest, plate.tip, plate.towards);
      lists.aCut.push(cut, plate.reach);
      lists.aBlock.push(plate.block.x, plate.block.s, plate.block.number);
      return count++;
    },
    face: (...corners) => index.push(...corners),
    finish() {
      const geometry = new THREE.BufferGeometry().setIndex(index);
      for (const [name, size] of Object.entries(ATTRIBUTES)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(lists[name], size));
      geometry.computeVertexNormals();
      return geometry;
    },
  };
}

function addTop(skin, plate) {
  const { outline } = plate;
  const reach = Math.min(...outline.map(({ x, s }) => Math.hypot(x - plate.x, s - plate.s)));
  const middle = skin.corner(plate.x, groundAt(plate.x), plate.s, plate, -reach);
  const ring = outline.map(({ x, s }) => skin.corner(x, groundAt(x), s, plate, -0.001));
  ring.forEach((corner, i) => skin.face(middle, corner, ring[(i + 1) % ring.length]));
}

/** Skin between rows of corners; `isClosed` joins the last corner of a row to its first. */
function addRows(skin, rows, isClosed) {
  for (let row = 0; row < rows.length - 1; row++) {
    const { length } = rows[row];
    for (let i = 0; i < length - (isClosed ? 0 : 1); i++) {
      const next = (i + 1) % length;
      skin.face(rows[row][i], rows[row + 1][i], rows[row][next], rows[row][next], rows[row + 1][i], rows[row + 1][next]);
    }
  }
}

function addPlate(skin, random, plate) {
  const { outline, isLoose, thickness } = plate;
  const levels = isLoose ? PLATE_CUT.map(([level, back]) => [Math.min(level, thickness), back]) : WALL_CUT;
  const rings = levels.map(([level, back], i) => outline.map(({ x, s }) => {
    const away = Math.hypot(x - plate.x, s - plate.s) || 1;
    const shift = i === 0 ? 0 : (back * (0.4 + 1.2 * random())) / away;
    const at = { x: lerp(x, plate.x, shift), s: lerp(s, plate.s, shift) };
    return { ...at, corner: skin.corner(at.x, groundAt(x) - level, at.s, plate, level) };
  }));
  addRows(skin, rings.map((ring) => ring.map(({ corner }) => corner)), true);
  if (!isLoose) return;
  addTop(skin, plate);
  addBelly(skin, random, plate, rings.at(-1));
  if (random() < STEEL_SHARE) addSteel(skin, random, plate);
}

function addBelly(skin, random, plate, edge) {
  const corner = ({ x, s }, share, deep) => {
    const at = { x: lerp(x, plate.x, share), s: lerp(s, plate.s, share) };
    return skin.corner(at.x, groundAt(at.x) - plate.thickness - deep, at.s, plate, PART.earth + deep);
  };
  const rings = BELLY.map(({ inwards, deep }) => edge.map((at) => corner(at, lerp(...inwards, random()), lerp(...deep, random()))));
  const middle = corner(plate, 1, 0.1);
  addRows(skin, rings, true);
  rings.at(-1).forEach((from, i, ring) => skin.face(from, middle, ring[(i + 1) % ring.length]));
}

/** A bar or pipe through the given points [x, y, s]. */
function addTube(skin, points, radius, sides, plate, part) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, s]) => new THREE.Vector3(x, y, s)));
  const steps = Math.max(1, (points.length - 1) * (points.length > 2 ? 3 : 1));
  const { normals, binormals } = curve.computeFrenetFrames(steps);
  addRows(skin, Array.from({ length: steps + 1 }, (_, step) => {
    const { x, y, z } = curve.getPointAt(step / steps);
    return Array.from({ length: sides }, (_, side) => {
      const angle = (side / sides) * Math.PI * 2;
      const out = ['x', 'y', 'z'].map((axis) => (Math.cos(angle) * normals[step][axis] + Math.sin(angle) * binormals[step][axis]) * radius);
      return skin.corner(x + out[0], y + out[1], z + out[2], plate, part);
    });
  }), true);
}

/** Bars of steel that stick out of a broken side, bent by what tore them. */
function addSteel(skin, random, plate) {
  const { outline } = plate;
  const first = Math.floor(random() * outline.length);
  for (let bar = 0; bar < 6; bar++) {
    const from = outline[(first + bar) % outline.length];
    const away = Math.hypot(from.x - plate.x, from.s - plate.s) || 1;
    const length = lerp(0.2, 0.8, random());
    const droop = lerp(-0.4, 0.5, random());
    const sway = lerp(-0.3, 0.3, random());
    addTube(skin, [-0.15, length * 0.45, length].map((reach) => {
      const bend = (reach / length) ** 2 * length;
      const [x, s] = [(from.x - plate.x) / away, (from.s - plate.s) / away];
      return [from.x + x * reach - s * sway * bend, groundAt(from.x) - plate.thickness * 0.55 - droop * bend, from.s + s * reach + x * sway * bend];
    }), 0.012, 3, plate, PART.steel);
  }
}

/** Lumps that fly out of the tear, higher than the plates. */
function addLumps(skin, random, side) {
  const turned = new THREE.Quaternion();
  const arm = new THREE.Vector3();
  for (let i = 0; i < LUMPS.count; i++) {
    const size = lerp(...LUMPS.size, random() ** 2);
    const cut = LUMPS.cuts[i % LUMPS.cuts.length];
    const lump = {
      ...STILL, x: side * (INNER_EDGE + lerp(...LUMPS.across, random())), s: random() * PATTERN.length, number: Math.floor(random() * 255), isLoose: true,
      leap: lerp(...LUMPS.leap, random() ** 1.5), rest: -lerp(0.7, 1.7, random()), tip: lerp(1.5, 8, random()), towards: random() * Math.PI * 2,
    };
    turned.setFromEuler(new THREE.Euler(random() * 6.3, random() * 6.3, random() * 6.3));
    const flat = lerp(0.35, 0.9, random());
    const corners = Array.from({ length: 8 }, (_, corner) => {
      const [a, b, c] = [1, 2, 4].map((bit) => (corner & bit ? 1 : -1) * size * lerp(0.12, 0.62, random()));
      arm.set(a, b * flat, c).applyQuaternion(turned);
      return skin.corner(lump.x + arm.x, arm.y - 0.35, lump.s + arm.z, lump, cut);
    });
    for (const [a, b, c, d] of LUMPS.faces) skin.face(corners[a], corners[c], corners[b], corners[a], corners[d], corners[c]);
  }
}

/** Broken pipes and torn cables that a break lays bare. */
function addMains(skin, random, side) {
  for (const { out, deep, radius, pieces } of PIPES) {
    const x = side * (INNER_EDGE + out);
    for (const [from, to] of pieces) addTube(skin, [[x, -deep, from], [x, -deep, to]], radius, 9, STILL, PART.pipe);
  }
  for (let i = 0; i < CABLES; i++) {
    const s = random() * PATTERN.length;
    const [out, along] = [lerp(0.5, 1.6, random()), lerp(-1.8, 1.8, random())];
    const x = (metres) => side * (INNER_EDGE + metres);
    const points = [[x(-0.1), -0.3, s], [x(out * 0.45), -0.25 - random() * 0.3, s + along * 0.3], [x(out), -0.8 - random() * 0.5, s + along * 0.7], [x(out * 0.8), -1.2 - random() * 0.6, s + along]];
    addTube(skin, points, 0.02, 4, STILL, PART.cable);
  }
}

/** Broken ground far below the surface that closes the hole. */
function addFloor(skin, random, { from, to }) {
  const columns = Math.ceil((to - from) / FLOOR.cell);
  const across = Array.from({ length: columns + 1 }, (_, column) => lerp(to, from, column / columns));
  const isSeam = (x) => Math.abs(Math.abs(x) - INNER_EDGE) < 0.01;
  const depths = SEAM.map((seam) => across.map((x) => (isSeam(x) ? seam : lerp(...FLOOR.deep, random()))));
  addRows(skin, Array.from({ length: FLOOR.rows + 1 }, (_, row) => across.map((x, column) => {
    const deep = depths[row % FLOOR.rows][column];
    return skin.corner(x, -deep, (row / FLOOR.rows) * PATTERN.length, STILL, PART.earth + deep);
  })), false);
}

function addBank(skin, random, side, { x, rows, columns, faces, reach }) {
  const corners = rows.map(([out, deep]) => {
    const ragged = Array.from({ length: columns }, () => (deep > 0 ? (random() - 0.5) * RAGGED : 0));
    return Array.from({ length: columns + 1 }, (_, column) =>
      skin.corner(side * (x + out + ragged[column % columns]), -deep, (column / columns) * PATTERN.length, { ...STILL, reach }, Math.max(0, deep)));
  });
  addRows(skin, side * faces > 0 ? corners : corners.map((row) => row.reverse()), false);
}

/** One repeat of the pattern as a mesh for each strip. x: across the road, y: up, -z: along it. */
export function createGroundGeometry(plates) {
  return Object.fromEntries(Object.entries(plates).map(([name, list]) => {
    const random = createRandom(STRIPS[name].seed + 1);
    const skin = createSkin();
    for (const plate of list) addPlate(skin, random, plate);
    addFloor(skin, random, STRIPS[name]);
    const side = { left: -1, road: 0, right: 1 }[name];
    if (side) {
      addLumps(skin, random, side);
      addMains(skin, random, side);
      for (const bank of BANKS) addBank(skin, random, side, bank);
    }
    return [name, skin.finish()];
  }));
}
