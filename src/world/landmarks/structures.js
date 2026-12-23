import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { createBuilding } from '../buildings/buildingMesh.js';
import { merge, paint } from '../geometry.js';
import { dent, fracturedStone, loft, pipe, roundedRing } from '../organic.js';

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

/** Hoarding on lattice legs, standing at the origin and facing +z. */
export function hoarding() {
  const random = createRandom(15);
  const parts = [];
  for (const x of [-4.6, 0, 4.6]) parts.push(...lattice(line([x, 0, 0], [x, 9, 0], 6), 0.4, '#5a4a40'));
  const columns = 14;
  const panel = Array.from({ length: columns + 1 }, (_, i) => {
    const x = -7.5 + (i / columns) * 15;
    const warp = Math.sin(i * 0.9) * 0.14;
    const top = 16.4 - (i > 10 ? (i - 10) * 0.8 + random() * 0.6 : random() * 0.2);
    return [[x, 8.6, 0.4 + warp], [x, top, 0.55 + warp], [x, top, 0.75 + warp], [x, 8.6, 0.6 + warp]];
  });
  const poster = ([x, y, z]) => {
    if (z < 0.58) return '#4c4a46';
    const wave = 11.6 + Math.sin(x * 0.7) * 1.3;
    if (y > wave + 1.6) return '#e8a13a';
    return y > wave ? '#c8502c' : '#1f4f66';
  };
  for (let band = 0; band < 4; band++) {
    const slice = panel.map((ring) => ring.map(([x, y, z]) => [x, 8.6 + (band + (y > 8.7 ? 1 : 0)) * ((ring[1][1] - 8.6) / 4), z]));
    parts.push(loft(slice, poster));
  }
  parts.push(pipe([[-7.5, 8.4, 1.3], [0, 8.3, 1.3], [7.5, 8.4, 1.3]], 0.08, '#5a4a40', { sides: 4 }));
  return merge(parts);
}

/**
 * Cargo ship lying across the harbour. The bow points along +x: local x = 0 is the stem,
 * the hull underside stays above 8.5 m for x > -23.
 */
export function cargoShip() {
  const random = createRandom(27);
  const stations = [
    [0, 0.5, 17.5, 25, 2], [3, 2.4, 15.6, 24.6, 2.2], [7, 5, 13.4, 24, 2.4], [12, 7.8, 11.6, 23.2, 2.7], [17, 9.8, 10.2, 22.6, 3], [22.5, 11, 8.9, 22.2, 3.4],
    [26, 11.6, 3.4, 22, 4], [30, 12, -3, 21.8, 5], [60, 12.2, -4, 21.4, 6], [100, 12.2, -5, 21, 6], [128, 11.6, -4.5, 21.4, 5], [138, 9.4, 1.5, 22, 4], [142, 7, 6, 22, 3],
  ];
  const hull = loft(stations.map(([along, half, low, high, square]) => roundedRing(along, half, low, high, square, 26)), ([, y, z]) => {
    if (y > 19.4) return '#c9c2b2';
    if (y > 7.6 + Math.sin(z * 0.35) * 0.3) return '#23394a';
    return '#7c2b20';
  });
  const parts = [dent(hull, 0.16, 4)];
  const paints = ['#8f3d24', '#2f5c74', '#9c7a24', '#5c6c3c', '#a09c92', '#6c2f3c'];
  for (let bay = 0; bay < 9; bay++) {
    for (let row = -3; row <= 3; row++) {
      const height = Math.max(0, Math.round(2.6 + Math.sin(bay * 1.7 + row) * 1.6 - (bay === 4 ? 2 : 0)));
      for (let level = 0; level < height; level++) {
        const slide = level === height - 1 ? (random() - 0.5) * 0.5 : 0;
        const container = new THREE.BoxGeometry(2.4, 2.5, 6).rotateY(slide).rotateZ(slide * 0.4).translate(row * 2.6 + slide * 2, 23 + level * 2.6, 34 + bay * 8.4);
        parts.push(paint(container, paints[Math.floor(random() * paints.length)]));
      }
    }
  }
  const house = [[0, 9, 21, 30, 5], [1, 9.4, 21, 33, 6], [9, 9.4, 21, 36, 6], [10, 8, 21, 35, 5]].map(([along, ...row]) => roundedRing(118 + along, ...row, 16));
  parts.push(loft(house, ([, y]) => (y > 32 && y < 34.6 ? '#141d24' : '#d2ccbd')));
  parts.push(paint(new THREE.CylinderGeometry(1.8, 2.3, 9, 14).scale(1, 1, 1.4).translate(0, 38, 131), '#a83c28'));
  parts.push(pipe([[0, 24, 5], [0, 33, 5.6], [0.4, 40, 6]], 0.28, '#c9c2b2'), pipe([[6, 20, 13], [7.2, 15, 12.6], [7, 10.6, 12.4]], 0.16, '#2a2622', { sides: 5 }));
  parts.push(paint(new THREE.TorusGeometry(1, 0.26, 6, 12, Math.PI).rotateZ(Math.PI).translate(7, 10.6, 12.4), '#2a2622'));
  return merge(parts).rotateY(-Math.PI / 2);
}
