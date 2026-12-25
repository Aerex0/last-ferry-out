import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { createBuilding } from '../buildings/buildingMesh.js';
import { merge, paint } from '../geometry.js';
import { dent, fracturedStone, loft, pipe, roundedRing } from '../organic.js';
import { printed } from '../posters.js';

const CROWN_TOWER = {
  style: 'glass', seed: 211,
  tiers: [
    { plan: 'octagon', depth: 34, width: 36, floors: 10 },
    { plan: 'octagon', depth: 28, width: 30, floors: 22 },
    { plan: 'octagon', depth: 23, width: 24, floors: 16 },
    { plan: 'round', depth: 17, width: 17, floors: 4, roof: [{ kind: 'crown', at: [0, 0] }] },
  ],
  wounds: [
    { at: [-10, 118, 12], size: [17, 26, 15] },
    { at: [-15, 52, -9], size: [9, 15, 10] },
    { at: [12, 168, 8], size: [10, 11, 9] },
  ],
};

export const crownTower = () => createBuilding(CROWN_TOWER, 'far');

const bar = (from, to, radius, hex) => pipe([from, to], radius, hex, { sides: 4, steps: 1 });

/** Square lattice girder that follows a list of [x, y, z] centres, `half` metres to each corner. */
export function lattice(centres, half, hex, cross = [[1, 0, 0], [0, 0, 1]]) {
  const parts = [];
  const corner = (centre, i) => {
    const a = i === 0 || i === 3 ? -half : half;
    const b = i < 2 ? -half : half;
    return centre.map((value, axis) => value + cross[0][axis] * a + cross[1][axis] * b);
  };
  for (let i = 0; i < centres.length - 1; i++) {
    for (let leg = 0; leg < 4; leg++) {
      const next = (leg + 1) % 4;
      parts.push(bar(corner(centres[i], leg), corner(centres[i + 1], leg), half * 0.14, hex));
      parts.push(bar(corner(centres[i], i % 2 ? leg : next), corner(centres[i + 1], i % 2 ? next : leg), half * 0.08, hex));
      parts.push(bar(corner(centres[i], leg), corner(centres[i], next), half * 0.08, hex));
    }
  }
  return parts;
}

const line = (from, to, count) => Array.from({ length: count + 1 }, (_, i) => from.map((value, axis) => value + ((to[axis] - value) * i) / count));

const YELLOW = '#b98a22';

const cab = (x, y, z) =>
  loft([[-1.2, 0.8, y - 1.4, y + 0.9, 4], [0.6, 0.9, y - 1.5, y + 1, 4], [1.2, 0.7, y - 1.2, y + 0.8, 4]].map((row) => roundedRing(...row, 10)), ([, cy]) => (cy > y - 0.4 ? '#1a242b' : '#c8c4b8')).translate(x, 0, z);

/** Tower crane folded at mid-height, its jib hanging from two cables that still hold. */
export function bentCrane() {
  const random = createRandom(3);
  const bend = [[0, 0, 0], [0, 12, 0], [0, 24, 0], [-0.8, 33, 0], [-4, 41, 0], [-10, 48, 0], [-17.5, 53, 0], [-25, 56, 0]];
  const curve = new THREE.CatmullRomCurve3(bend.map((point) => new THREE.Vector3(...point)));
  const mast = curve.getSpacedPoints(24).map((point) => point.toArray());
  const head = mast.at(-1);
  const jibEnd = [head[0] - 21, head[1] - 27, 6];
  const counter = [head[0] + 9, head[1] + 9, -2];
  const parts = [
    ...lattice(mast, 1.05, YELLOW, [[0.8, 0.5, 0], [0, 0, 1]]),
    ...lattice(line(head, jibEnd, 13), 0.75, YELLOW, [[0.75, -0.6, 0], [0, 0, 1]]),
    ...lattice(line(head, counter, 5), 0.75, YELLOW, [[0.7, -0.7, 0], [0, 0, 1]]),
    cab(head[0] - 1, head[1] - 1, 1.6),
    paint(fracturedStone(random, [4, 3.4, 3], 18).translate(...counter), '#6f6c66'),
    pipe([counter, [head[0] - 3, head[1] + 5, 0], [head[0] - 12, head[1] - 9, 3]], 0.07, '#1a1a1a', { sides: 4 }),
    pipe([jibEnd, [jibEnd[0] - 0.4, jibEnd[1] - 5, 6.3], [jibEnd[0] + 0.5, jibEnd[1] - 11, 6]], 0.06, '#1a1a1a', { sides: 4 }),
    paint(fracturedStone(random, [3, 1.1, 5.4], 16).translate(jibEnd[0] + 0.5, jibEnd[1] - 11.6, 6), '#7c786f'),
  ];
  return merge(parts);
}

/** Broken suspension bridge standing in the water; the deck runs along local x toward the shore. */
export function bridgeTower() {
  const steel = '#8a4334';
  const parts = [];
  const legRing = (y, half, z) => roundedRing(0, half, -half * 0.8, half * 0.8, 6, 10).map(([a, b]) => [a, y, z + b]);
  for (const side of [-1, 1]) {
    const rings = [[-6, 5.6], [2, 5], [4, 3.2], [40, 2.7], [80, 2.3], [118, 2], [121, 2.6], [124, 1.6]].map(([y, half]) => legRing(y, half, side * (11 - Math.max(0, y) * 0.018)));
    parts.push(loft(rings, ([, y]) => (y < 4 ? '#6f6a60' : steel)));
  }
  for (const y of [18, 46, 74, 100, 116]) {
    const z = 11 - y * 0.018;
    parts.push(pipe([[0, y - 7, -z], [0, y, -z * 0.45], [0, y + 1.4, 0], [0, y, z * 0.45], [0, y - 7, z]], 1.1, steel, { sides: 8, steps: 14 }));
    if (y < 110) parts.push(bar([0, y, -z], [0, y + 20, z], 0.45, steel), bar([0, y, z], [0, y + 20, -z], 0.45, steel));
  }
  const deckY = (x) => 26 - Math.max(0, x - 34) ** 1.35 * 0.28 - Math.max(0, -x - 60) * 0.5;
  const deck = Array.from({ length: 19 }, (_, i) => {
    const x = -96 + i * 8.6;
    const torn = i === 0 || i === 18 ? 1 : 0;
    return [[-9.5, 1.1], [9.5, 1.1], [9.9, 0], [7, -2.2], [-7, -2.2], [-9.9, 0]].map(([z, y], corner) => [x + torn * Math.sin(corner * 2.3) * 3, deckY(x) + y + torn * Math.cos(corner * 3.1), z]);
  });
  parts.push(loft(deck, ([, , z]) => (Math.abs(z) > 7 ? steel : '#6d6a64')));
  for (const z of [-9.4, 9.4]) {
    const cableY = (x) => 124 - 98 * Math.min(1, Math.abs(x) / 100) ** 0.62;
    const far = Array.from({ length: 11 }, (_, i) => [-i * 10, cableY(i * 10), z]);
    parts.push(pipe(far, 0.5, '#5a3a30', { sides: 6, steps: 30 }));
    parts.push(pipe([[0, 124, z], [9, 104, z], [22, 72, z], [29, 46, z + 1], [31, 18, z + 3], [38, 3, z + 5]], 0.5, '#5a3a30', { sides: 6, steps: 26 }));
    for (let x = -84; x < 28; x += 9) {
      const top = x < 0 ? cableY(x) : 124 - x * 2.75;
      if (Math.abs(x) > 5 && top > deckY(x)) parts.push(bar([x, deckY(x), z], [x, top, z], 0.12, '#4a3a34'));
    }
  }
  return merge(parts);
}

export function ferrisWheel() {
  const random = createRandom(71);
  const radius = 38;
  const hub = 43;
  const paintwork = '#c9c2b4';
  const cabins = ['#a83c2c', '#2f6a80', '#b98a22', '#4f7044'];
  const parts = [];
  const at = (angle, reach, z) => [Math.cos(angle) * reach, hub + Math.sin(angle) * reach, z];
  const spokes = 20;
  const lost = (i) => i === 4 || i === 5 || i === 13;
  for (const z of [-2.6, 2.6]) {
    for (const reach of [radius, radius - 4]) {
      const rim = Array.from({ length: 48 }, (_, i) => at((i / 48) * Math.PI * 1.86 - 0.35, reach + Math.sin(i * 0.7) * 0.35, z));
      parts.push(pipe(rim, 0.3, paintwork, { sides: 5, steps: 90 }));
    }
  }
  for (let i = 0; i < spokes; i++) {
    const angle = (i / spokes) * Math.PI * 2 + 0.1;
    for (const z of [-2.6, 2.6]) {
      if (random() < 0.88) parts.push(bar(at(angle, 1.5, z * 0.5), at(angle, radius, z), 0.12, paintwork));
      parts.push(bar(at(angle, radius - 4, z), at(angle + Math.PI / spokes, radius, z), 0.1, paintwork));
    }
    parts.push(bar(at(angle, radius, -2.6), at(angle, radius, 2.6), 0.14, paintwork));
    if (lost(i)) continue;
    const [x, y] = at(angle, radius, 0);
    const swing = (random() - 0.5) * 0.7;
    const cabin = loft([[-1.5, 0.9, -3.4, -1.4, 3], [-1.1, 1.4, -3.8, -0.9, 3], [1.1, 1.4, -3.8, -0.9, 3], [1.5, 0.9, -3.4, -1.4, 3]].map((row) => roundedRing(...row, 10)), ([, cy]) => (cy > -2.6 && cy < -1.5 ? '#1a2026' : cabins[i % 4]));
    parts.push(cabin.rotateZ(swing).translate(x, y, 0));
  }
  for (const z of [-7, 7]) {
    parts.push(pipe([[-17, -4, z], [-8, 21, z * 0.75], [0, hub, z * 0.4]], 0.8, '#7f8488', { sides: 7, steps: 6 }));
    parts.push(pipe([[17, -4, z], [9, 20, z * 0.8], [0, hub, z * 0.4]], 0.8, '#7f8488', { sides: 7, steps: 6 }));
  }
  parts.push(paint(new THREE.CylinderGeometry(1.7, 1.7, 8, 14).rotateX(Math.PI / 2).translate(0, hub, 0), '#7f8488'));
  return merge(parts);
}

/** Mast and turntable of the crane that fails over Market Street; its jib is a separate piece. */
export function siteCraneMast() {
  return merge([...lattice(line([0, 0, 0], [0, 44, 0], 20), 0.95, YELLOW), cab(0.4, 45.4, 1.9), paint(new THREE.CylinderGeometry(1.5, 1.7, 1.2, 14).translate(0, 44.4, 0), '#4a4d50')]);
}

/** Jib with counterweight, pivoting at the origin and reaching 38 m along -x. */
export function siteCraneJib() {
  const random = createRandom(8);
  const cross = [[0, 1, 0], [0, 0, 1]];
  return merge([
    ...lattice(line([0, 0.8, 0], [-38, 0.8, 0], 20), 0.75, YELLOW, cross),
    ...lattice(line([0, 0.8, 0], [12, 0.8, 0], 6), 0.75, YELLOW, cross),
    ...[-1, 0, 1].map((i) => paint(fracturedStone(random, [1.6, 4.4, 2.6], 22).translate(10 + i * 1.5, -0.6, 0), '#7a766d')),
    pipe([[0, 7.5, 0], [-14, 4, 0], [-28, 1.8, 0]], 0.08, '#17181a', { sides: 4 }),
    pipe([[0, 7.5, 0], [6, 4.4, 0], [11, 1.8, 0]], 0.08, '#17181a', { sides: 4 }),
    bar([0, 0, 0], [0, 7.6, 0], 0.3, YELLOW),
    pipe([[-30, 0, 0], [-30.2, -5, 0.2], [-30, -10, 0]], 0.06, '#17181a', { sides: 4 }),
    paint(new THREE.SphereGeometry(0.7, 8, 6).scale(1, 1.4, 0.6).translate(-30, -10.6, 0), '#c0541c'),
  ]);
}

/** Quay crane with a turning lattice jib that reaches 40 m out over the water at -x. */
export function quayCrane() {
  const paintwork = '#7d4a2c';
  const dark = '#2b3136';
  const parts = [];
  const beam = (from, to, half, hex = paintwork) => parts.push(loft([[from, half], [to, half * 0.8]].map(([[x, y, z], r]) => [[x - r, y, z - r], [x + r, y, z - r], [x + r, y, z + r], [x - r, y, z + r]]), () => hex));
  const tie = (from, to, radius = 0.05, hex = '#1a1a1a') => parts.push(pipe([from, to], radius, hex, { sides: 4, steps: 1 }));
  for (const z of [-5, 5]) {
    for (const x of [-4.4, 4.4]) {
      beam([x, 1.1, z], [x * 0.5, 13, z * 0.5], 0.52);
      parts.push(paint(new THREE.BoxGeometry(0.9, 0.7, 3.2).translate(x, 0.95, z), dark));
      for (const along of [-1.1, -0.35, 0.35, 1.1]) parts.push(paint(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12).rotateZ(Math.PI / 2).translate(x, 0.34, z + along), '#3a3f42'));
    }
    parts.push(bar([-3.4, 6.6, z * 0.77], [3.4, 6.6, z * 0.77], 0.3, paintwork), bar([-4.1, 2.4, z * 0.95], [2.9, 11, z * 0.6], 0.16, paintwork), bar([4.1, 2.4, z * 0.95], [-2.9, 11, z * 0.6], 0.16, paintwork));
  }
  for (const x of [-1, 1]) parts.push(bar([x * 4.35, 1.5, -5], [x * 4.35, 1.5, 5], 0.32, paintwork), bar([x * 3.4, 6.6, -3.9], [x * 3.4, 6.6, 3.9], 0.28, paintwork));
  parts.push(paint(new THREE.CylinderGeometry(3, 3.3, 0.7, 20).translate(0, 13.3, 0), dark), paint(new THREE.CylinderGeometry(1.9, 1.9, 1.1, 18).translate(0, 14.2, 0), '#4a4d50'));

  const house = [[-1.6, 1.9, 14.8, 18], [-1.5, 2.05, 14.7, 18.3], [5.8, 2.05, 14.7, 18.3], [6, 1.9, 14.9, 18]].map(([x, half, low, high]) => roundedRing(0, half, low, high, 7, 14).map(([z, y]) => [x, y, z]));
  parts.push(loft(house, ([x, y, z]) => (y > 16.4 && y < 17.6 && Math.abs(z) > 1.6 && Math.abs(x - 3) < 3 ? '#161c20' : '#9a8f7a')));
  parts.push(paint(new THREE.BoxGeometry(2.2, 2.6, 4.4).translate(7, 16, 0), '#5d5a54'));
  parts.push(cab(-3.2, 16.6, 1.5));
  parts.push(...lattice(line([-0.6, 18, 0], [0.4, 31, 0], 7), 0.85, paintwork), ...lattice(line([-2.4, 17, 0], [-27, 42, 0], 16), 0.7, paintwork, [[0.71, 0.71, 0], [0, 0, 1]]));
  parts.push(...lattice(line([-23, 44.5, 0], [-39, 40.5, 0], 9), 0.55, paintwork, [[0.24, 0.97, 0], [0, 0, 1]]));
  for (const z of [-0.6, 0.6]) {
    tie([0.4, 31, z], [-23, 45, z], 0.09, paintwork);
    tie([0.4, 31, z], [6.6, 18, z * 2], 0.09, paintwork);
    tie([-38.6, 40.6, z * 0.4], [-38.4, 17, z * 0.2]);
  }
  parts.push(paint(new THREE.SphereGeometry(0.55, 10, 8).scale(1, 1.3, 0.7).translate(-38.4, 16.4, 0), '#c0541c'), pipe([[-38.4, 15.8, 0], [-38.4, 15, 0], [-38, 14.6, 0], [-37.9, 15.1, 0]], 0.13, dark, { sides: 5, steps: 8 }));

  const landings = [[4.7, 1.2, -5.6], [4.4, 4.6, -1.6], [4.2, 7.6, -4.6], [3.6, 10.6, -1.4], [3.1, 13.4, -3.4]];
  landings.slice(1).forEach((landing, i) => {
    beam([landings[i][0] + 0.5, landings[i][1], landings[i][2]], [landing[0] + 0.5, landing[1], landing[2]], 0.22, dark);
    tie([landings[i][0] + 0.8, landings[i][1] + 1, landings[i][2]], [landing[0] + 0.8, landing[1] + 1, landing[2]], 0.035, '#c9962a');
  });
  return merge(parts);
}

const BOARDS = { half: 7.5, low: 8.6, high: 16.4 };
const boardWarp = (x) => 0.75 + Math.sin((x + BOARDS.half) * 0.84) * 0.14;

/** Hoarding on lattice legs, standing at the origin and facing +z. Its upper right corner has broken off. */
export function hoarding() {
  const random = createRandom(15);
  const steel = '#5a4a40';
  const wood = { hex: '#6f6350', photo: 'planks' };
  const { half, low, high } = BOARDS;
  const columns = 14;
  const boards = Array.from({ length: columns + 1 }, (_, i) => {
    const x = -half + (i / columns) * 2 * half;
    const top = high - (i > 10 ? (i - 10) * 0.8 + random() * 0.6 : random() * 0.2);
    const front = boardWarp(x) - 0.03;
    return [[x, low, front - 0.12], [x, top, front - 0.12], [x, top, front], [x, low, front]];
  });
  const walkway = [-half, 0, half].map((x) => [x, low - 0.25, 1.3]);
  return merge([
    ...[-4.6, 0, 4.6].flatMap((x) => lattice(line([x, 0, 0], [x, 9, 0], 6), 0.4, steel)),
    ...[-6.4, -2.2, 2.2, 6.4].map((x) => bar([x, low, 0.4], [x, high - (x > 5 ? 2.6 : 0.6), 0.4], 0.07, steel)),
    ...[10, 13].map((y) => bar([-half, y, 0.42], [half - 0.6, y, 0.42], 0.07, steel)),
    loft(boards, () => wood),
    paint(new THREE.BoxGeometry(2 * half, 0.05, 0.75).translate(0, low - 0.3, 1.15), wood),
    pipe(walkway.map(([x, y, z]) => [x, y + 1, z + 0.2]), 0.03, steel, { sides: 5 }),
    ...[-6.6, -3.3, 0, 3.3, 6.6].flatMap((x) => [bar([x, low - 0.3, 1.5], [x, low + 0.75, 1.5], 0.03, steel), bar([x, low - 0.35, 0.3], [x, low - 0.35, 1.5], 0.05, steel)]),
    ...[-5, -1.7, 1.7, 5].flatMap((x) => [bar([x, low - 0.2, 1.4], [x, low - 0.05, 2.5], 0.025, steel), paint(new THREE.BoxGeometry(0.7, 0.14, 0.24).rotateX(0.7).translate(x, low, 2.55), '#2b2f31')]),
  ]);
}

/** The advertisement on the hoarding's boards. */
export function hoardingPoster() {
  const { half, low, high } = BOARDS;
  const sheet = new THREE.PlaneGeometry(2 * half, high - low, 14, 1).translate(0, (low + high) / 2, 0);
  const { position } = sheet.attributes;
  for (let i = 0; i < position.count; i++) position.setZ(i, boardWarp(position.getX(i)));
  sheet.computeVertexNormals();
  return printed(sheet, 'hoarding');
}

/** Stations of the cargo ship's hull from the stem back: [along, half width, underside, deck, squareness]. */
const SHIP_HULL = [
  [0, 0.5, 17.5, 25, 2], [3, 2.4, 15.6, 24.6, 2.2], [7, 5, 13.4, 24, 2.4], [12, 7.8, 11.6, 23.2, 2.7], [17, 9.8, 10.2, 22.6, 3], [22.5, 11, 8.9, 22.2, 3.4], [23.3, 11.1, 7.6, 22.1, 3.5],
  [26, 11.6, 3.4, 22, 4], [30, 12, -3, 21.8, 5], [60, 12.2, -4, 21.4, 6], [100, 12.2, -5, 21, 6], [128, 11.6, -4.5, 21.4, 5], [138, 9.4, 1.5, 22, 4], [142, 7, 6, 22, 3],
];
/** Colours of the hull and the height up to which each one goes. */
const SHIP_PAINT = [['#7c2b20', 7.6], ['#8f8a7e', 8.1], ['#23394a', 19.4], ['#c9c2b2', 40]];

/** Ring of a hull section between two heights, so that a coat of paint ends in a level line. */
function hullRing([along, half, low, high, square], from, to) {
  const middle = (low + high) / 2;
  const reach = (high - low) / 2;
  const angleOf = (y) => {
    const t = Math.min(1, Math.max(-1, (y - middle) / reach));
    return Math.asin(Math.sign(t) * Math.abs(t) ** (square / 2));
  };
  const [start, end] = [angleOf(from), angleOf(to)];
  const side = Array.from({ length: 6 }, (_, i) => {
    const angle = start + ((end - start) * i) / 5;
    return [half * Math.max(0, Math.cos(angle)) ** (2 / square), middle + Math.sign(angle) * Math.abs(Math.sin(angle)) ** (2 / square) * reach];
  });
  return [...side, ...side.map(([x, y]) => [-x, y]).reverse()].map(([x, y]) => [x, y, along]);
}

/**
 * Cargo ship lying across the harbour. The bow points along +x: local x = 0 is the stem,
 * the hull underside stays above 8.5 m for x > -23.
 */
export function cargoShip() {
  const parts = SHIP_PAINT.map(([hex, to], i) => {
    const from = i ? SHIP_PAINT[i - 1][1] : -40;
    return dent(loft(SHIP_HULL.map((station) => hullRing(station, from, to)), () => hex), 0.16, 4);
  });
  const house = [[0, 9, 21, 30, 5], [1, 9.4, 21, 33, 6], [9, 9.4, 21, 36, 6], [10, 8, 21, 35, 5]].map(([along, ...row]) => roundedRing(118 + along, ...row, 16));
  parts.push(loft(house, ([, y]) => (y > 32 && y < 34.6 ? '#141d24' : '#d2ccbd')));
  parts.push(paint(new THREE.CylinderGeometry(1.8, 2.3, 9, 14).scale(1, 1, 1.4).translate(0, 38, 131), '#a83c28'));
  parts.push(pipe([[0, 24, 5], [0, 33, 5.6], [0.4, 40, 6]], 0.28, '#c9c2b2'), pipe([[6, 20, 13], [7.2, 15, 12.6], [7, 10.6, 12.4]], 0.16, '#2a2622', { sides: 5 }));
  parts.push(paint(new THREE.TorusGeometry(1, 0.26, 6, 12, Math.PI).rotateZ(Math.PI).translate(7, 10.6, 12.4), '#2a2622'));
  for (const side of [-1, 1]) {
    for (const height of [0.6, 1.2]) parts.push(pipe(SHIP_HULL.slice(1, -1).map(([along, half, , high]) => [side * half * 0.8, high + height - 0.4, along]), 0.05, '#c9c2b2', { sides: 4, steps: 40 }));
  }
  return merge(parts).rotateY(-Math.PI / 2);
}

/** Where the cargo ship carries its containers, in the ship's own space: { x, y, z, yaw, roll }. */
export function shipCargo() {
  const random = createRandom(27);
  const places = [];
  for (let bay = 0; bay < 12; bay++) {
    for (let row = -4; row <= 4; row++) {
      const height = Math.max(0, Math.round(2.6 + Math.sin(bay * 1.7 + row) * 1.6 - (bay === 4 ? 2 : 0)));
      for (let level = 0; level < height; level++) {
        const slide = level === height - 1 ? (random() - 0.5) * 0.5 : 0;
        places.push({ x: -(33 + bay * 6.9), y: 21.6 + level * 2.6, z: row * 2.55 + slide * 2, yaw: Math.PI / 2 + slide, roll: slide * 0.4 });
      }
    }
  }
  return places;
}
