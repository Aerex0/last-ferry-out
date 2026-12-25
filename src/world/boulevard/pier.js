import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';
import { pipe } from '../organic.js';
import { lettering } from './lettering.js';
import { beam, board, bothSides, copiesOf, letterFrame, ready, repeat, turned } from './parts.js';

const DECK = 3.5;
const BED = -3;
/** The pier runs out to sea along -x: its gate, the hole where the deck has fallen, and the platform with the pavilion. */
const GATE = -20;
const HOLE = [-79, -63];
const HEAD = [-152, -112];
const HALF = { deck: 7, head: 19 };
const [WOOD, DARK_WOOD, PALE_WOOD] = ['#8d7a60', '#54483a', '#b5a486'].map((hex) => ({ hex, photo: 'planks' }));
const WHITE = { hex: '#e2d8c2', photo: 'plaster' };
const TRIM = { hex: '#f0e8d6', photo: 'plaster' };
const COPPER = { hex: '#5f9488', photo: 'metal' };
const RED = { hex: '#b2402c', photo: 'plaster' };
const CREAM = { hex: '#e6d9b8', photo: 'plaster' };
const IRON = '#3c4140';
const PANE = { hex: '#1a2022', gloss: 0.8 };
const LAMPLIGHT = { hex: '#ffcf87', glow: 1 };

const isOverHole = (x) => x > HOLE[0] && x < HOLE[1];
const arch = (width, height) => [[-width / 2, 0], [width / 2, 0], ...repeat(9, (i) => [[(Math.cos((i / 8) * Math.PI) * width) / 2, height - width / 2 + (Math.sin((i / 8) * Math.PI) * width) / 2]])];

/** Piles in rows across the pier with braces between them; over the hole they have snapped at different heights. */
function piles(random) {
  const row = (x, half, spacing) => {
    const parts = [];
    for (let z = -half; z <= half + 0.01; z += spacing) {
      const top = isOverHole(x) ? BED + 2.6 + random() * 3.4 : DECK - 0.3;
      const lean = isOverHole(x) ? (random() - 0.5) * 0.9 : 0;
      parts.push(beam([x, BED, z], [x + lean, top, z + lean * 0.6], 0.42, DARK_WOOD));
      if (z + spacing <= half + 0.01 && !isOverHole(x)) {
        parts.push(beam([x, -0.6, z], [x, DECK - 0.7, z + spacing], 0.16, DARK_WOOD), beam([x, DECK - 0.7, z], [x, -0.6, z + spacing], 0.16, DARK_WOOD));
      }
    }
    if (!isOverHole(x)) parts.push(box(0.34, 0.4, half * 2 + 0.8, x, DECK - 0.45, 0, DARK_WOOD));
    return parts;
  };
  return [
    ...repeat(13, (i) => row(-31 - i * 6.6, HALF.deck - 1, 6)),
    ...repeat(7, (i) => row(-114 - i * 6.2, HALF.head - 1, 6)),
  ];
}

const planking = (from, to, half) => [
  box(to - from, 0.22, half * 2, (from + to) / 2, DECK - 0.11, 0, WOOD),
  ...bothSides((side) => box(to - from, 0.42, 0.16, (from + to) / 2, DECK - 0.2, side * half, PALE_WOOD)),
];

function railing(from, to, z) {
  const count = Math.max(1, Math.round((to - from) / 2.2));
  const step = (to - from) / count;
  return [
    ...[0.55, 1.12].map((up) => box(to - from, 0.09, 0.09, (from + to) / 2, DECK + up, z, TRIM)),
    ...repeat(count + 1, (i) => box(0.12, 1.2, 0.12, from + i * step, DECK + 0.6, z, TRIM)),
    ...repeat(count, (i) => [beam([from + i * step, DECK + 0.08, z], [from + (i + 1) * step, DECK + 0.52, z], 0.05, TRIM), beam([from + i * step, DECK + 0.52, z], [from + (i + 1) * step, DECK + 0.08, z], 0.05, TRIM)]),
  ];
}

/** Boards torn off at the hole: some hang down into the water, some stick out over it. */
const tornBoards = (random) => repeat(26, (i) => {
  const isLandward = i % 2 === 0;
  const length = 2.4 + random() * 3.4;
  const droop = 0.25 + random() * 1.15;
  const plank = new THREE.BoxGeometry(length, 0.1, 0.42).translate(isLandward ? -length / 2 : length / 2, 0, 0).rotateZ(isLandward ? droop : -droop);
  return paint(plank.translate(HOLE[isLandward ? 1 : 0], DECK - 0.1, (random() - 0.5) * HALF.deck * 1.9), i % 3 ? WOOD : PALE_WOOD);
});

/** Two small towers with onion domes and an arch between them that carries the name, facing the road. */
function gate() {
  const tower = (z) => [
    box(2.6, 6.2, 2.6, GATE, 3.1, z, WHITE), box(3, 0.4, 3, GATE, 6.3, z, TRIM), box(3, 0.3, 3, GATE, 3.5, z, TRIM), box(2.9, 0.6, 2.9, GATE, 0.3, z, TRIM),
    board(arch(1.2, 2), 0.06, PANE).rotateY(Math.PI / 2).translate(GATE + 1.34, 3.8, z), board(arch(1.2, 2), 0.06, PANE).translate(GATE, 3.8, z + 1.34),
    turned([[1.3, 0], [1.3, 0.8], [1.55, 0.85], [1.75, 1.5], [1.45, 2.3], [0.7, 3], [0.22, 3.5], [0.05, 4.7]], 14, COPPER).translate(GATE, 6.5, z),
  ];
  const span = repeat(13, (i) => {
    const [from, to] = [i, i + 1].map((step) => (step / 13) * Math.PI);
    return beam([GATE, 6 + Math.sin(from) * 2.6, Math.cos(from) * 5.4], [GATE, 6 + Math.sin(to) * 2.6, Math.cos(to) * 5.4], 0.34, COPPER);
  });
  const name = lettering('HALCYON PIER', 1.05, { hex: '#ffb45e', glow: 0.5 }, { weight: 0.16, gap: 0.24, depth: 0.12 }).map((letter) => letter.rotateY(Math.PI / 2).translate(GATE + 0.42, 6.15, 0));
  return [...tower(-6.6), ...tower(6.6), ...span, box(0.3, 1.9, 9.8, GATE, 6.6, 0, { hex: '#25424a', photo: 'metal' }), ...name];
}

/** The way up from the promenade. */
const ramp = () => [
  beam([GATE - 1, 0.1, 0], [-30, DECK - 0.1, 0], 0.2, WOOD).scale(1, 1, 50),
  ...bothSides((side) => beam([GATE - 1, 1.2, side * 5.2], [-30, DECK + 1, side * 5.2], 0.1, TRIM)),
];

/** The name once more, in letters taller than a man, for those who come along the road. */
function bigName() {
  const letters = lettering('HALCYON', 2.7, { hex: '#6d2119', photo: 'metal' }, { weight: 0.2, gap: 0.3, depth: 0.14 });
  const fallen = 5;
  return [
    ...letters.map((letter, i) => (i === fallen ? letter.rotateZ(-0.5).translate(0.4, 0.75, 0) : letter.translate(0, 1.5, 0))),
    ...letterFrame(24, 4.4, IRON),
  ].map((part) => part.translate(-47, DECK, HALF.deck - 0.4));
}

/** A round booth under a striped tent roof. */
function booth() {
  const stripes = repeat(16, (i) => paint(new THREE.CylinderGeometry(0.12, 2.3, 1.5, 1, 1, true, (i / 16) * Math.PI * 2, Math.PI / 8), i % 2 ? RED : CREAM).translate(0, 3.4, 0));
  return merge([
    turned([[1.7, 0], [1.7, 1.05], [1.85, 1.08], [1.85, 1.2]], 8, WHITE), turned([[1.5, 1.2], [1.5, 2.6]], 8, PANE),
    ...repeat(8, (i) => box(0.12, 1.5, 0.12, Math.sin((i / 8) * Math.PI * 2) * 1.62, 1.9, Math.cos((i / 8) * Math.PI * 2) * 1.62, TRIM)),
    turned([[2.3, 2.42], [2.3, 2.7]], 16, CREAM), ...stripes, turned([[0.05, 4.1], [0.04, 4.9]], 5, IRON),
  ]);
}

const lampPost = () => merge([
  turned([[0.16, 0], [0.12, 0.3], [0.07, 0.5], [0.06, 4.2]], 7, IRON),
  ...bothSides((side) => [pipe([[0, 3.9, 0], [side * 0.4, 4.3, 0], [side * 0.7, 4.1, 0]], 0.035, IRON, { sides: 5, steps: 5 }), paint(new THREE.SphereGeometry(0.2, 8, 6).translate(side * 0.7, 3.88, 0), LAMPLIGHT)]),
]);

/** A string of lamps that sags from post to post. */
function garland(from, to, z) {
  const at = (t) => [from + (to - from) * t, DECK + 4 - Math.sin(t * Math.PI) * 0.9, z];
  const lamps = repeat(6, (i) => {
    const [x, y] = at((i + 1) / 7);
    return box(0.13, 0.16, 0.13, x, y - 0.1, z, LAMPLIGHT);
  });
  return [pipe([0, 0.25, 0.5, 0.75, 1].map(at), 0.02, IRON, { sides: 3, steps: 8 }), ...lamps];
}

/** A striped tower with a slide winding down around it. */
function helterSkelter() {
  const [height, foot, top] = [13.5, 3.1, 1.9];
  const radiusAt = (y) => foot + ((top - foot) * y) / height;
  const bands = repeat(9, (i) => {
    const [low, high] = [(i / 9) * height, ((i + 1) / 9) * height];
    return turned([[radiusAt(low), low], [radiusAt(high), high]], 18, i % 2 ? RED : CREAM);
  });
  const [turns, steps] = [3.2, 58];
  const at = (i, out, lift) => {
    const [angle, y] = [(i / steps) * turns * Math.PI * 2, 0.6 + (i / steps) * (height - 1.6)];
    const radius = radiusAt(y) + out;
    return [Math.cos(angle) * radius, y + lift, Math.sin(angle) * radius];
  };
  const sheet = ([inner, low], [outer, high], look) => {
    const points = repeat(steps, (i) => {
      const [a, b, c, d] = [at(i, inner, low), at(i, outer, high), at(i + 1, inner, low), at(i + 1, outer, high)];
      return [a, c, b, b, c, d, a, b, c, b, d, c].flat();
    });
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.computeVertexNormals();
    return paint(geometry, look);
  };
  return merge([
    ...bands, sheet([0.05, 0], [1, 0], PALE_WOOD), sheet([1, 0], [1.1, 0.55], COPPER),
    turned([[top + 0.5, height], [top + 0.5, height + 0.25], [0, height + 0.25]], 18, TRIM), turned([[top - 0.4, height + 0.2], [top - 0.4, height + 1.8]], 12, PANE),
    ...repeat(8, (i) => box(0.12, 1.7, 0.12, Math.cos((i / 8) * Math.PI * 2) * (top + 0.2), height + 1, Math.sin((i / 8) * Math.PI * 2) * (top + 0.2), TRIM)),
    turned([[top + 0.7, height + 1.8], [top * 0.55, height + 3], [0.1, height + 4.6], [0.06, height + 6.4]], 16, RED),
  ]);
}

const horse = () => merge([
  paint(new THREE.CapsuleGeometry(0.24, 0.8, 3, 7).rotateZ(Math.PI / 2), CREAM), paint(new THREE.CapsuleGeometry(0.13, 0.5, 2, 6).rotateZ(-0.7).translate(0.68, 0.42, 0), CREAM),
  box(0.42, 0.2, 0.18, 0.98, 0.62, 0, CREAM), box(0.5, 0.12, 0.44, -0.05, 0.26, 0, RED),
  box(0.12, 0.75, 0.3, -0.3, -0.5, 0, CREAM), box(0.12, 0.75, 0.3, 0.26, -0.5, 0, CREAM), box(0.05, 4.2, 0.05, 0, 0.9, 0, '#c79a3c'),
]);

/** A roundabout whose canvas roof has lost a few panels; the horses still hang on their poles. */
function carousel() {
  const panels = repeat(20, (i) => ([3, 4, 5, 11].includes(i) ? [] : [i]));
  const panel = (upper, lower, height, i) => new THREE.CylinderGeometry(upper, lower, height, 1, 1, true, (i / 20) * Math.PI * 2, Math.PI / 10);
  const around = (i) => (i / 9) * Math.PI * 2;
  return merge([
    turned([[5.8, 0], [5.8, 0.5], [0, 0.5]], 24, PALE_WOOD), turned([[1.3, 0.5], [1.1, 1.4], [1.3, 4.4], [1.1, 6.6]], 12, WHITE),
    ...panels.map((i) => paint(panel(0.7, 6, 2.1, i).translate(0, 5.4, 0), i % 2 ? RED : CREAM)),
    ...panels.map((i) => paint(panel(5.95, 0.7, 2.1, i).rotateX(Math.PI).translate(0, 5.36, 0), '#6d5a40')),
    ...repeat(20, (i) => ([4, 5].includes(i) ? [] : [paint(panel(6.05, 6.05, 0.62, i).translate(0, 4.15, 0), i % 2 ? COPPER : CREAM)])),
    turned([[0.5, 6.4], [0.6, 6.9], [0.2, 7.4], [0.04, 8.6]], 8, COPPER),
    copiesOf(horse(), repeat(9, (i) => ({ x: Math.cos(around(i)) * 4.6, y: 1.7 + (i % 3) * 0.3, z: Math.sin(around(i)) * 4.6, yaw: -around(i) - Math.PI / 2 }))),
  ]);
}

/** The dance hall at the end of the pier: a ribbed dome between four small towers, one of which is going down. */
function pavilion() {
  const [half, high] = [{ x: 14, z: 11 }, 7];
  const window = merge([board(arch(2.4, 4.4), 0.08, TRIM), board(arch(2, 4), 0.02, PANE).translate(0, 0.2, 0.04), box(0.1, 3.9, 0.1, 0, 2.1, 0.06, TRIM), box(2, 0.1, 0.1, 0, 2.6, 0.06, TRIM)]);
  const windows = copiesOf(window, bothSides((side) => [
    ...repeat(7, (i) => ({ x: (i - 3) * 3.6, y: 1.1, z: side * (half.z + 0.06), yaw: side > 0 ? 0 : Math.PI })),
    ...repeat(5, (i) => ({ x: side * (half.x + 0.06), y: 1.1, z: (i - 2) * 3.6, yaw: (side * Math.PI) / 2 })),
  ]));
  const walls = [
    box(half.x * 2, high, half.z * 2, 0, high / 2, 0, WHITE), box(half.x * 2 + 0.9, 0.5, half.z * 2 + 0.9, 0, high + 0.1, 0, TRIM),
    box(half.x * 2 + 0.5, 0.8, half.z * 2 + 0.5, 0, 0.4, 0, TRIM), windows,
  ];
  const drum = [
    turned([[8.6, high], [8.6, high + 2.6], [9.1, high + 2.7], [9.1, high + 3.1]], 24, WHITE),
    ...repeat(12, (i) => box(1.3, 1.5, 0.2, 0, high + 1.4, 8.55, PANE).rotateY(((i + 0.5) / 12) * Math.PI * 2)),
  ];
  const profile = repeat(9, (i) => [[Math.cos((i / 8) * Math.PI * 0.47) * 8.7, high + 3 + Math.sin((i / 8) * Math.PI * 0.47) * 7.6]]);
  const lathe = profile.map(([radius, height]) => new THREE.Vector2(radius, height));
  const shell = repeat(16, (i) => ([5, 6, 12].includes(i) ? [] : [paint(new THREE.LatheGeometry(lathe, 2, (i / 16) * Math.PI * 2, Math.PI / 8), COPPER)]));
  const rib = pipe(profile.map(([radius, height]) => [0, height, radius + 0.05]), 0.13, TRIM, { sides: 4, steps: 8 });
  const lantern = turned([[1.5, high + 10.4], [1.5, high + 12.4], [1.8, high + 12.5], [1.2, high + 13.4], [0.2, high + 14.4], [0.06, high + 17]], 10, TRIM);
  const turret = merge([
    turned([[1.9, 0], [1.9, 9.2], [2.3, 9.3], [2.3, 9.7]], 10, WHITE), turned([[1.5, 9.7], [1.5, 11.3], [1.9, 11.4], [2.1, 12.2], [1.6, 13.2], [0.7, 14], [0.15, 14.8], [0.05, 16.4]], 12, COPPER),
    ...repeat(5, (i) => box(1, 1.1, 0.12, 0, 10.5, 1.5, PANE).rotateY((i / 5) * Math.PI * 2)),
  ]);
  const [x, z] = [half.x + 0.4, half.z + 0.4];
  return merge([
    ...walls, ...drum, ...shell, lantern, copiesOf(rib, repeat(16, (i) => ({ yaw: (i / 16) * Math.PI * 2 }))),
    copiesOf(turret, [{ x, z }, { x, z: -z }, { x: -x, z: -z }, { x: -x - 1, y: -1.8, z, pitch: 0.05, roll: 0.34 }]),
  ]);
}

/** What fell into the sea at the hole. */
const wreckage = (random) => [
  ...repeat(16, () => {
    const plank = new THREE.BoxGeometry(1.6 + random() * 3, 0.1, 0.4).rotateY(random() * 6).rotateZ((random() - 0.5) * 0.5);
    return paint(plank.translate(HOLE[0] + random() * 17, -0.62 + random() * 0.2, (random() - 0.4) * 22), WOOD);
  }),
  booth().rotateZ(1.2).rotateY(0.6).translate(-71, -0.9, 8),
];

/** An old pleasure pier, 130 m long, that the sea has begun to take. It leaves the beach beside x -20 and runs out along -x. */
export function pier() {
  const random = createRandom(83);
  const posts = [-34, -44.5, -55, -86, -99, -110];
  const spans = [[-55, -44.5], [-44.5, -34], [-99, -86], [-110, -99]];
  const edge = HALF.deck - 0.5;
  return ready(merge([
    ...gate(), ...ramp(), ...piles(random),
    ...planking(HOLE[1], -30, HALF.deck), ...planking(HEAD[1], HOLE[0], HALF.deck), ...planking(HEAD[0], HEAD[1], HALF.head),
    ...bothSides((side) => [...railing(HOLE[1] + 1.5, -30, side * HALF.deck), ...railing(HEAD[1], HOLE[0] - 2, side * HALF.deck), ...railing(HEAD[0], HEAD[1], side * HALF.head)]),
    ...tornBoards(random), ...wreckage(random), ...bigName(),
    copiesOf(booth(), [{ x: -37, y: DECK, z: -3.6 }, { x: -50, y: DECK, z: -3.4 }, { x: -59, y: DECK, z: -3.8, roll: 0.07 }]),
    copiesOf(lampPost(), posts.flatMap((x) => bothSides((side) => [{ x, y: DECK, z: side * edge }]))),
    ...bothSides((side) => spans.flatMap(([from, to]) => garland(from, to, side * edge))),
    helterSkelter().translate(-90, DECK, -1.5), carousel().translate(-104, DECK, 0), pavilion().translate((HEAD[0] + HEAD[1]) / 2, DECK, 0),
  ]));
}
