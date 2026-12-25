import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';
import { loft, pipe, refine, roundedRing } from '../organic.js';

const boards = (hex) => ({ hex, photo: 'planks' });
const GREY_WOOD = boards('#8b7d68');
const CREAM = boards('#cfc6b0');
const TEAL = boards('#6f9a9c');
const RED = boards('#a8402f');
const GLASS = { hex: '#131b20', gloss: 0.95 };
const STEEL = '#8a8f90';
const HOLLOW = '#070808';

/** A straight beam with a square section from one point to another. */
function beam(from, to, thickness, look) {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const solid = new THREE.BoxGeometry(thickness, thickness, a.distanceTo(b)).lookAt(b.clone().sub(a));
  return paint(solid.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), look);
}

const bothSides = (build) => [-1, 1].flatMap(build);
const mirrored = (side) => [...side, ...side.map(([x, y]) => [-x, y]).reverse()];

/** [along, half width, keel, chine, sheer] from the bow to the transom. */
const HULL = refine([
  [-4.9, 0.06, 1.5, 1.7, 2.05], [-4.5, 0.42, 0.9, 1.3, 1.95], [-3.6, 0.95, 0.42, 0.9, 1.76], [-2.2, 1.34, 0.14, 0.62, 1.56], [0, 1.5, 0.02, 0.5, 1.42], [2.3, 1.46, 0.05, 0.52, 1.42], [3.9, 1.28, 0.24, 0.66, 1.52], [4.2, 1.24, 0.34, 0.74, 1.54],
], 2);
const DECK_DEPTH = 0.4;

const belowChine = ([z, half, keel, chine]) => mirrored([[0.02, keel], [half * 0.5, keel + (chine - keel) * 0.45], [half * 0.88, chine]]).map(([x, y]) => [x, y, z]);
const aboveChine = ([z, half, , chine, sheer]) =>
  mirrored([[half * 0.88, chine], [half * 0.98, (chine + sheer) / 2], [half, sheer], [Math.max(0.03, half - 0.07), sheer], [Math.max(0.02, half - 0.1), sheer - DECK_DEPTH]]).map(([x, y]) => [x, y, z]);

const wheelhouse = () => [
  box(1.9, 0.8, 2.1, 0, 1.42, 1.9, CREAM),
  box(1.8, 0.62, 2, 0, 2.13, 1.9, GLASS),
  ...[[-0.92, 0.88], [0, 0.88], [0.92, 0.88], [-0.92, 1.9], [0.92, 1.9], [-0.92, 2.92], [0.92, 2.92]].map(([x, z]) => box(0.09, 0.64, 0.09, x, 2.13, z, CREAM)),
  box(2.16, 0.07, 2.6, 0, 2.48, 1.84, CREAM), box(2.22, 0.05, 2.66, 0, 2.43, 1.84, TEAL),
  box(0.7, 1.25, 0.03, 0.3, 1.66, 2.96, HOLLOW),
  paint(new THREE.CylinderGeometry(0.27, 0.3, 0.13, 14).translate(-0.4, 2.62, 2.3), '#c9c6bb'),
];

const rigging = () => [
  pipe([[0, 2.5, 1.1], [0.02, 3.8, 1.14], [0.06, 5.1, 1.2]], 0.05, GREY_WOOD, { steps: 4 }),
  pipe([[-0.55, 4.2, 1.16], [0.62, 4.24, 1.16]], 0.022, STEEL, { sides: 5, steps: 1 }),
  ...[[0, 1.98, -4.4], [-1.1, 1.5, 3.9], [1.1, 1.5, 3.9]].map((foot) => pipe([[0.06, 5, 1.2], foot], 0.008, '#2a2826', { sides: 3, steps: 1 })),
  pipe([[-1.1, 1.1, 3.6], [-1.02, 2.6, 3.8], [0, 2.82, 3.86], [1.02, 2.6, 3.8], [1.1, 1.1, 3.6]], 0.05, STEEL, { steps: 16 }),
  pipe([[-1.02, 2.16, -3.1], [-0.55, 2.4, -4.2], [0, 2.52, -4.9], [0.55, 2.4, -4.2], [1.02, 2.16, -3.1]], 0.02, STEEL, { sides: 5, steps: 16 }),
  ...bothSides((side) => [[1.02, 1.62, 2.16, -3.1], [0.55, 1.85, 2.4, -4.2]].map(([x, low, high, z]) => pipe([[side * x, low, z], [side * x, high, z]], 0.018, STEEL, { sides: 5, steps: 1 }))),
];

/** An inshore fishing boat, 9 m long. The hull takes the colour of its place. */
export function boat() {
  const railing = (side) => pipe(HULL.map(([z, half, , , sheer]) => [side * (half + 0.015), sheer - 0.05, z]), 0.045, boards('#4b3b2b'), { sides: 6, steps: 24 });
  const fender = (side, z) => paint(new THREE.TorusGeometry(0.2, 0.075, 6, 12).rotateY(Math.PI / 2).translate(side * 1.55, 1, z), '#141414');
  return merge([
    loft(HULL.map(belowChine), () => boards('#6d2a1f')),
    loft(HULL.map(aboveChine), ([x, y]) => (Math.abs(x) < 0.3 && y > 0.9 ? GREY_WOOD : boards('#ffffff'))),
    ...bothSides((side) => [railing(side), fender(side, -1), fender(side, 1.2)]),
    ...wheelhouse(),
    ...rigging(),
    box(0.9, 0.16, 1, 0, 1.12, -0.7, GREY_WOOD),
    paint(new THREE.CylinderGeometry(0.15, 0.15, 0.8, 10).rotateZ(Math.PI / 2).translate(0, 1.32, -2.2), STEEL),
    box(0.05, 0.85, 0.42, 0, 0.42, 4.5, '#3a3f42'),
    ...[0, 2.1, 4.2].map((turn) => box(0.12, 0.34, 0.03, 0, 0.2, 0, '#8a6a34').rotateZ(turn).translate(0, 0.42, 4.26)),
  ]);
}

const PLATFORM = 1.5;

/** Four walls of painted boards around a lookout with open shutters, under a tin roof. */
function lookout() {
  const [low, high] = [PLATFORM + 0.05, PLATFORM + 2.1];
  const gable = (x) => {
    const shape = new THREE.Shape([[-0.95, 0], [0.95, 0], [0, 0.55]].map(([z, y]) => new THREE.Vector2(-z, y)));
    return paint(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x, high, 0), TEAL);
  };
  const roof = (side) => {
    const sheet = new THREE.BoxGeometry(3.1, 0.04, 1.5).rotateX(side * 0.52).translate(0, high + 0.27, side * 0.62);
    return paint(sheet, { hex: '#8c5a48', photo: 'corrugated' });
  };
  const shutter = new THREE.BoxGeometry(1.3, 0.75, 0.04).translate(0, 0.37, 0).rotateX(-2.2).translate(0, high - 0.1, 0.98);
  return [
    ...bothSides((side) => [
      box(2.4, 1.05, 0.06, 0, low + 0.52, side * 0.93, CREAM), box(0.06, 1.05, 1.86, side * 1.18, low + 0.52, 0, CREAM),
      box(2.4, 0.2, 0.06, 0, high - 0.1, side * 0.93, TEAL), box(0.06, 0.2, 1.86, side * 1.18, high - 0.1, 0, TEAL),
      ...[-1.16, -0.4, 0.4, 1.16].map((x) => box(0.09, 2.05, 0.09, x, (low + high) / 2, side * 0.94, CREAM)),
      gable(side * 1.2 - 0.025), roof(side),
    ]),
    box(2.3, 0.75, 1.78, 0, high - 0.6, 0, HOLLOW),
    paint(shutter, TEAL),
    paint(new THREE.TorusGeometry(0.27, 0.07, 8, 16).translate(-0.78, low + 0.6, 1), '#c8541c'),
  ];
}

function platform() {
  const half = 1.62;
  const rail = (from, to) => [0.5, 0.98].map((up) => beam([from[0], PLATFORM + up, from[1]], [to[0], PLATFORM + up, to[1]], 0.06, GREY_WOOD));
  const post = (x, z) => beam([x, PLATFORM, z], [x, PLATFORM + 1, z], 0.08, GREY_WOOD);
  return [
    box(3.4, 0.07, 3.4, 0, PLATFORM, 0, GREY_WOOD),
    ...bothSides((side) => [box(3.3, 0.18, 0.1, 0, PLATFORM - 0.12, side * 1.4, GREY_WOOD), box(0.1, 0.18, 3.3, side * 1.4, PLATFORM - 0.12, 0, GREY_WOOD)]),
    ...bothSides((x) => bothSides((z) => beam([x * 1.55, -1.1, z * 1.55], [x * 1.4, PLATFORM, z * 1.4], 0.17, GREY_WOOD))),
    ...bothSides((side) => [beam([-1.5, 0.1, side * 1.5], [1.42, 1.35, side * 1.42], 0.07, GREY_WOOD), beam([side * 1.5, 1.35, -1.42], [side * 1.48, 0.1, 1.5], 0.07, GREY_WOOD)]),
    ...rail([-half, -half], [half, -half]), ...rail([-half, -half], [-half, half]), ...rail([half, -half], [half, 0.3]), ...rail([-half, half], [0.4, half]),
    ...[[-half, -half], [0, -half], [half, -half], [-half, 0], [half, 0.3], [-half, half], [0.4, half]].map(([x, z]) => post(x, z)),
  ];
}

/** A lifeguard's lookout on stilts, with a ramp down to the sand and a flag. */
export function beachHut() {
  const ramp = [1, 0].map((side) => beam([1.05 + side * 0.45, PLATFORM - 0.05, 1.7], [1.05 + side * 0.45, -0.3, 5], 0.1, GREY_WOOD));
  const steps = Array.from({ length: 9 }, (_, i) => box(1, 0.04, 0.24, 1.05, PLATFORM - 0.02 - i * 0.2, 1.85 + i * 0.36, GREY_WOOD));
  const flag = new THREE.PlaneGeometry(0.9, 0.6, 8, 4).toNonIndexed();
  const { position } = flag.attributes;
  for (let i = 0; i < position.count; i++) position.setZ(i, Math.sin(position.getX(i) * 7 + position.getY(i) * 3) * 0.08);
  flag.computeVertexNormals();
  return merge([
    ...platform(), ...lookout(), ...ramp, ...steps,
    pipe([[-1.62, PLATFORM, -1.62], [-1.6, PLATFORM + 3.6, -1.62]], 0.03, STEEL, { sides: 6, steps: 1 }),
    paint(flag.clone().translate(-1.14, PLATFORM + 3.25, -1.62), RED),
    paint(flag.rotateY(Math.PI).translate(-1.14, PLATFORM + 3.25, -1.63), RED),
  ]);
}

const swingSet = () => [
  pipe([[-1.9, 2.3, 3], [1.9, 2.3, 3]], 0.05, STEEL, { steps: 1 }),
  ...bothSides((side) => bothSides((lean) => pipe([[side * 1.85, 2.3, 3], [side * 2.05, -0.6, 3 + lean * 1.15]], 0.045, '#a5452f', { steps: 1 }))),
  ...[[-1.15, 0.5], [-0.65, 0.5], [0.6, 0.15]].map(([x, foot]) => pipe([[x, 2.3, 3], [x + 0.03, 1.4, 3.1], [x, foot, 3.25]], 0.014, '#6a6f70', { sides: 4, steps: 6 })),
  pipe([[-1.15, 0.5, 3.25], [-0.9, 0.42, 3.27], [-0.65, 0.5, 3.25]], 0.05, '#1d1d1d', { sides: 6, steps: 6 }),
];

function slide() {
  const path = [[1.95, -0.5], [1.85, -0.9], [1.3, -1.6], [0.7, -2.4], [0.3, -3.1], [0.24, -3.7]];
  const chute = path.map(([y, z]) => [[-0.3, 0.2], [-0.27, 0], [0.27, 0], [0.3, 0.2], [0.33, 0.2], [0.3, -0.04], [-0.3, -0.04], [-0.33, 0.2]].map(([x, up]) => [x, y + up, z]));
  return [
    loft(chute, ([, y]) => (y > 1.5 ? '#b9bdb8' : { hex: '#a9aeac', gloss: 0.45 })),
    box(0.8, 0.05, 0.8, 0, 1.93, -0.1, '#b98a2a'),
    ...bothSides((side) => [
      pipe([[side * 0.36, -0.5, 1.2], [side * 0.36, 1.9, 0.3], [side * 0.36, 2.8, 0.2], [side * 0.36, 2.7, -0.4], [side * 0.36, 1.95, -0.5]], 0.028, '#a5452f', { sides: 6, steps: 16 }),
      pipe([[side * 0.33, 1.9, -0.45], [side * 0.45, -0.5, -0.6]], 0.035, '#a5452f', { sides: 6, steps: 1 }),
    ]),
    ...Array.from({ length: 6 }, (_, i) => pipe([[-0.36, 0.1 + i * 0.32, 0.98 - i * 0.12], [0.36, 0.1 + i * 0.32, 0.98 - i * 0.12]], 0.018, STEEL, { sides: 5, steps: 1 })),
  ];
}

/** Climbing dome of bent tubes, half sunk into the ground. */
function dome() {
  const radius = 1.7;
  const at = (around, up) => [3.6 + Math.cos(around) * Math.cos(up) * radius, Math.sin(up) * radius - 0.3, 0.2 + Math.sin(around) * Math.cos(up) * radius];
  const sides = 8;
  const levels = [0, 0.5, 1, 1.5];
  return levels.flatMap((up, level) => Array.from({ length: sides }, (_, i) => {
    const [from, to] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
    const paintwork = (level + i) % 2 ? '#2f6f94' : '#b98a2a';
    const ring = pipe([at(from, up), at((from + to) / 2, up), at(to, up)], 0.024, paintwork, { sides: 5, steps: 3 });
    return level ? [ring, pipe([at(from, levels[level - 1]), at(from, (levels[level - 1] + up) / 2), at(from, up)], 0.024, paintwork, { sides: 5, steps: 2 })] : [ring];
  })).flat();
}

export const playground = () => merge([...swingSet(), ...slide(), ...dome()]);

/** [radius, height] of a turned stone post. */
const BALUSTER = [[0.075, 0], [0.075, 0.07], [0.04, 0.11], [0.085, 0.27], [0.08, 0.33], [0.04, 0.5], [0.065, 0.55], [0.065, 0.62]];
const BALUSTRADE_LENGTH = 6;

/** A stretch of the promenade's stone railing, as three levels of detail. */
export function balustrade() {
  const stone = { hex: '#b3ab9b', photo: 'concrete' };
  const frame = () => [
    box(0.36, 0.2, BALUSTRADE_LENGTH - 0.4, 0, 0.1, 0, stone), box(0.34, 0.12, BALUSTRADE_LENGTH - 0.4, 0, 0.88, 0, stone),
    ...bothSides((side) => [box(0.44, 1.02, 0.42, 0, 0.51, (side * BALUSTRADE_LENGTH) / 2, stone), box(0.54, 0.09, 0.52, 0, 1.06, (side * BALUSTRADE_LENGTH) / 2, stone)]),
  ];
  const turned = (sides) => paint(new THREE.LatheGeometry(BALUSTER.map(([radius, height]) => new THREE.Vector2(radius, height)), sides), stone);
  const row = (post) => Array.from({ length: 17 }, (_, i) => post().translate(0, 0.2, -2.56 + i * 0.32));
  return [() => turned(9), () => turned(5), () => box(0.11, 0.62, 0.11, 0, 0.31, 0, stone)].map((post) => merge([...frame(), ...row(post)]));
}

/** Parasol of eight cloth panels on a wooden pole; its rim droops between the ribs. */
function parasol() {
  const [top, rim, reach] = [2.35, 1.98, 1.4];
  const at = (angle, share) => {
    const rib = Math.abs(Math.cos(angle * 4));
    return [Math.cos(angle) * reach * share * (0.93 + 0.07 * rib), top + (rim - top) * share ** 1.5 - 0.05 * share * (1 - rib), Math.sin(angle) * reach * share];
  };
  const panels = Array.from({ length: 16 }, (_, i) => {
    const [from, to] = [(i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2];
    const [a, b, c, d] = [at(from, 0.5), at(to, 0.5), at(from, 1), at(to, 1)];
    const lower = ([x, y, z]) => [x * 1.01, y - 0.16, z * 1.01];
    const triangles = [[0, top, 0], b, a, a, b, c, b, d, c, c, d, lower(c), d, lower(d), lower(c)];
    const position = [...triangles, ...triangles.map((_, k) => triangles[k - (k % 3) + 2 - (k % 3)])].flat();
    const cloth = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    cloth.computeVertexNormals();
    return paint(cloth, { hex: i % 4 < 2 ? '#d2cab6' : '#b0503a', photo: 'plaster' });
  });
  return merge([...panels, pipe([[0, -0.4, 0], [0, 2.42, 0]], 0.028, GREY_WOOD, { sides: 6, steps: 1 })]);
}

/** Wooden sunbed with its back up. */
function lounger() {
  const seat = Array.from({ length: 11 }, (_, i) => box(0.6, 0.025, 0.085, 0, 0.33, -0.35 + i * 0.115, CREAM));
  const back = Array.from({ length: 6 }, (_, i) => box(0.6, 0.025, 0.085, 0, 0, i * -0.115, CREAM).rotateX(0.65).translate(0, 0.35, -0.42));
  return merge([
    ...seat,
    ...back,
    ...bothSides((side) => [box(0.05, 0.06, 1.35, side * 0.31, 0.3, 0.22, GREY_WOOD), box(0.05, 0.3, 0.05, side * 0.31, 0.15, -0.35, GREY_WOOD), box(0.05, 0.3, 0.05, side * 0.31, 0.15, 0.8, GREY_WOOD)]),
  ]);
}

/** Two sunbeds left under a leaning parasol, one of them knocked over, and a cool box. */
export const sunbeds = () => merge([
  parasol().rotateZ(0.13).rotateX(-0.08),
  lounger().rotateY(0.12).translate(-0.8, 0, 0.5),
  lounger().rotateZ(1.75).rotateY(-0.5).translate(1.15, 0.3, 0.6),
  box(0.5, 0.32, 0.34, 0.1, 0.16, 1.35, '#3f7d92'), box(0.53, 0.07, 0.37, 0.1, 0.35, 1.35, '#c9c6bb'),
]);

/** Slatted fence that holds back the dunes: leaning, wired together, with slats missing. */
export function duneFence() {
  const random = createRandom(31);
  const wood = ['#94866f', '#7d705c', '#a39680'].map(boards);
  const parts = [];
  for (let i = 0; i < 44; i++) {
    if (random() < 0.16) continue;
    const slat = new THREE.BoxGeometry(0.02, 1.25, 0.055).rotateX((random() - 0.5) * 0.2).rotateZ((random() - 0.5) * 0.14);
    parts.push(paint(slat.translate(0, 0.45 + random() * 0.1, -3 + i * 0.137), wood[i % 3]));
  }
  for (const [z, lean] of [[-2.9, 0.1], [-0.1, -0.06], [2.9, 0.16]]) parts.push(pipe([[0.05, -0.4, z], [0.05 - lean, 1.3, z + lean]], 0.04, wood[1], { sides: 6, steps: 1 }));
  for (const y of [0.3, 0.82]) parts.push(pipe(Array.from({ length: 9 }, (_, i) => [0.02 + 0.03 * Math.sin(i * 2), y + 0.03 * Math.sin(i * 1.3), -3 + i * 0.75]), 0.007, '#3a3530', { sides: 3, steps: 16 }));
  return merge(parts);
}

function surfboard(colour, stripe) {
  const outline = [[-1.05, 0.02], [-0.95, 0.13], [-0.7, 0.21], [-0.2, 0.27], [0.4, 0.26], [0.85, 0.17], [1.02, 0.08], [1.06, 0.02]];
  return loft(refine(outline, 2).map(([z, half]) => roundedRing(z, half, -0.03 + z ** 4 * 0.07, 0.03 + z ** 4 * 0.09, 2.6, 12)), ([x, , z]) => {
    if (Math.abs(z - 0.45) < 0.12) return stripe;
    return Math.abs(x) < 0.05 ? '#5d4a36' : { hex: colour, gloss: 0.35 };
  }).rotateX(Math.PI / 2 - 0.16);
}

/** Boards for hire leaning on a rack. */
export const surfRack = () => merge([
  ...bothSides((side) => [beam([side * 1.2, -0.4, 0], [side * 1.2, 1.5, 0], 0.09, GREY_WOOD), beam([side * 1.2, 0.05, 0.7], [side * 1.2, 1.2, 0], 0.07, GREY_WOOD)]),
  beam([-1.35, 1.3, 0.05], [1.35, 1.3, 0.05], 0.08, GREY_WOOD), beam([-1.35, 0.35, 0.05], [1.35, 0.35, 0.05], 0.08, GREY_WOOD),
  ...[['#d8cfb4', '#a8402f', -0.85], ['#4f8a96', '#d8cfb4', -0.22], ['#c98f35', '#3a5a66', 0.42]].map(([colour, stripe, x]) => surfboard(colour, stripe).translate(x, 1.06, 0.3)),
  surfboard('#b9b4a4', '#4a6a4a').rotateX(-1.32).rotateY(0.7).translate(1.9, 0.1, 1.3),
]);

/** A bleached tree trunk with the stumps of its branches. */
export function driftwood() {
  const wood = { hex: '#94897a', photo: 'planks' };
  const path = [[-1.7, 0.14, 0.16], [-1, 0.2, 0.2], [0, 0.18, 0.18], [0.9, 0.24, 0.14], [1.6, 0.4, 0.09], [2, 0.52, 0.03]];
  const trunk = refine(path, 2).map(([z, y, radius], i) => Array.from({ length: 8 }, (_, k) => {
    const angle = (k / 8) * Math.PI * 2;
    const knot = radius * (1 + 0.14 * Math.sin(k * 2.7 + i * 1.9));
    return [Math.cos(angle) * knot + 0.12 * Math.sin(z * 1.4), y + Math.sin(angle) * knot, z];
  }));
  return merge([
    loft(trunk, () => wood),
    pipe([[0.05, 0.3, -0.6], [0.3, 0.7, -0.75], [0.35, 0.95, -1]], 0.05, wood, { sides: 6, steps: 5 }),
    pipe([[0.1, 0.3, 0.5], [-0.3, 0.55, 0.7], [-0.6, 0.62, 1.05]], 0.045, wood, { sides: 6, steps: 5 }),
    pipe([[-0.05, 0.2, -1.3], [-0.45, 0.4, -1.6], [-0.6, 0.45, -2]], 0.06, wood, { sides: 6, steps: 5 }),
  ]);
}

/** A tuft of beach grass, blades bent over by the wind from the sea. */
export function duneGrass() {
  const random = createRandom(71);
  const blade = () => {
    const [turn, height, bend] = [random() * Math.PI * 2, 0.45 + random() * 0.5, 0.25 + random() * 0.35];
    const [x, z] = [Math.cos(turn) * random() * 0.3, Math.sin(turn) * random() * 0.3];
    const [wideX, wideZ] = [Math.sin(turn) * 0.022, Math.cos(turn) * 0.022];
    const at = (share, side) => [x + bend * share * share + Math.cos(turn) * share * 0.2 + side * wideX * (1 - share), height * (share - share * share * 0.25), z + Math.sin(turn) * share * 0.2 + side * wideZ * (1 - share)];
    const points = [0, 0.5].flatMap((from) => {
      const [a, b, c, d] = [at(from, -1), at(from, 1), at(from + 0.5, -1), at(from + 0.5, 1)];
      return [a, b, c, b, d, c, a, c, b, b, c, d].flat();
    });
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    // Lit like the ground it grows on, so that it does not flicker between light and dark.
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    return paint(geometry, ['#8a8450', '#a3955c', '#75733f'][Math.floor(random() * 3)]);
  };
  return merge(Array.from({ length: 34 }, blade));
}
