import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';
import { loft, pipe, refine } from '../organic.js';
import { lettering } from './lettering.js';
import { beam, bothSides, ready, repeat, turned } from './parts.js';

const WHITE = { hex: '#e8e2d4', photo: 'panels' };
const TEAK = { hex: '#a5845c', photo: 'planks' };
const STEEL = { hex: '#a5a39c', photo: 'metal' };
const RUST = { hex: '#8a5638', photo: 'rust' };
const PANE = { hex: '#161d21', gloss: 0.9 };
const HOLLOW = '#120e0c';

/**
 * The skin of a hull with its deck: `frames` are [along, half width, keel, sheer] from one end to the other, `full` is 2 for round
 * sections and more for boxy ones. `lookAt(rise, isDeck)` gives each part its look, by how far up it lies between keel (0) and sheer (1).
 */
function hull(frames, full, lookAt) {
  const sides = 14;
  const rings = frames.map(([x, half, keel, sheer]) => repeat(sides, (i) => {
    const angle = (i / (sides - 1)) * Math.PI;
    const across = Math.sign(Math.cos(angle)) * Math.abs(Math.cos(angle)) ** (2 / full);
    return [[x, sheer - (sheer - keel) * Math.sin(angle) ** (2 / full), across * half]];
  }));
  const nearestTo = (x) => frames.reduce((nearest, frame) => (Math.abs(frame[0] - x) < Math.abs(nearest[0] - x) ? frame : nearest));
  return loft(rings, ([x, y, z]) => {
    const [, , keel, sheer] = nearestTo(x);
    const rise = (y - keel) / (sheer - keel);
    return lookAt(rise, rise > 0.9 && Math.abs(z) < 0.2);
  });
}

const YACHT = refine([[-11.4, 0.9, 1.5, 2.9], [-9, 2.1, 0.6, 2.75], [-4, 2.75, 0.05, 2.7], [1, 2.6, 0, 2.8], [6, 1.8, 0.35, 3], [9.5, 0.75, 1.3, 3.25], [11.4, 0.05, 2.9, 3.4]], 2);

/** The pale line between the red bottom and the blue sides. */
const waterline = (side) => pipe(YACHT.map(([x, half, keel, sheer]) => [x, sheer - (sheer - keel) * 0.53, side * (half * 0.9 + 0.02)]), 0.055, '#e6dfcf', { sides: 5, steps: 26 });

/** What the wind has left of a sail: cloth from `foot` to `head` with a ragged edge, `width` metres deep at the foot, and gaps where it has split. */
function sail(foot, head, width, strips, random) {
  const lerp3 = (t) => foot.map((from, i) => from + (head[i] - from) * t);
  const edge = repeat(strips + 1, (i) => width * (1 - (i / strips) * 0.95) * (0.62 + 0.3 * Math.sin(i * 1.9) + random() * 0.2));
  const at = (level, share, reach) => {
    const [x, y, z] = lerp3(level / strips);
    return [x - reach * share, y + 0.5 * share * Math.sin(level), z + Math.sin(share * 2.6) * 0.9];
  };
  return repeat(strips, (i) => {
    const isSplit = i % 5 === 3;
    const points = repeat(5, (k) => {
      const [from, to] = [(k / 5) * (isSplit ? 0.45 : 1), ((k + 1) / 5) * (isSplit ? 0.45 : 1)];
      const [a, b, c, d] = [at(i, from, edge[i]), at(i, to, edge[i]), at(i + 1, from, edge[i + 1]), at(i + 1, to, edge[i + 1])];
      return [a, b, c, c, b, d, a, c, b, c, d, b].flat();
    });
    const cloth = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    cloth.computeVertexNormals();
    return paint(cloth, i % 4 === 2 ? '#8a3c22' : '#a34a2a');
  });
}

/** A sailing yacht of 23 m; the bow points along +x. It has run up the beach and leans over towards +z. */
export function yacht() {
  const random = createRandom(17);
  const rail = (side) => [
    ...[0.45, 0.8].map((up) => pipe(YACHT.filter((_, i) => i % 2 === 0).map(([x, half, , sheer]) => [x, sheer + up, side * Math.max(0.05, half - 0.1)]), 0.025, STEEL, { sides: 4, steps: 18 })),
    ...YACHT.filter((_, i) => i % 2 === 0).map(([x, half, , sheer]) => box(0.04, 0.85, 0.04, x, sheer + 0.4, side * Math.max(0.05, half - 0.1), STEEL)),
  ];
  const cabin = [
    box(7.6, 0.75, 2.9, -0.2, 3.05, 0, WHITE), box(4.2, 0.65, 2.3, -1.6, 3.7, 0, WHITE), box(4.26, 0.36, 2.36, -1.55, 3.72, 0, PANE), box(4.5, 0.08, 2.6, -1.6, 4.05, 0, WHITE),
    ...bothSides((side) => repeat(4, (i) => box(0.95, 0.24, 0.05, -3 + i * 1.7, 3.12, side * 1.46, PANE))),
    box(3.6, 0.5, 2.6, -7, 2.75, 0, TEAK), paint(new THREE.TorusGeometry(0.62, 0.05, 6, 20).rotateY(Math.PI / 2).translate(-7.6, 3.8, 0), STEEL), box(0.12, 1.1, 0.12, -7.5, 3.3, 0, STEEL),
  ];
  const [mast, boom] = [[1.6, 2.8, 0], [-8.2, 4.9, 1.3]];
  const top = [1.2, 28, 0];
  const rig = [
    pipe([mast, [1.5, 14, 0], top], 0.13, STEEL, { sides: 7, steps: 6 }), pipe([[1.55, 4.6, 0], boom], 0.1, STEEL, { sides: 6, steps: 1 }), ...[11, 19].map((y) => box(0.07, 0.07, 3.4 - y * 0.06, 1.45, y, 0, STEEL)),
    ...[[11.3, 3.4, 0], [-11.2, 2.9, 0], [1.5, 2.8, 2.5], [1.5, 2.8, -2.5]].map((foot) => pipe([foot, top], 0.018, '#3a3a38', { sides: 3, steps: 1 })),
  ];
  const boat = [
    hull(YACHT, 2.4, (rise, isDeck) => (isDeck ? TEAK : { hex: rise < 0.48 ? '#7a2a22' : '#1d3a50', photo: 'metal' })),
    box(3.4, 1.9, 0.35, -0.4, -0.8, 0, { hex: '#5a231c', photo: 'metal' }), box(1.1, 1.8, 0.2, -10, 0.4, 0, { hex: '#7a2a22', photo: 'metal' }),
    ...bothSides(rail), ...bothSides(waterline), ...cabin, ...rig, ...sail([1.35, 5, 0.1], [1.2, 24, 0.1], 8.6, 13, random), ...sail([10.4, 4.2, 0], [2.2, 22, 0], 3.4, 9, random),
    ...bothSides((side) => lettering('ELISE', 0.42, '#e6dfcf', { weight: 0.18 }).map((letter) => (side > 0 ? letter : letter.rotateY(Math.PI)).translate(-8.6, 2, side * 2.24))),
  ];
  return ready(merge(boat.map((part) => part.rotateX(0.34).rotateZ(0.09).translate(0, 0.1, 0))));
}

/** One half of the coaster: the skin between two distances from the bow, open and torn where it broke. */
const FORE = refine([[34, 0.3, 5.5, 11.6], [30, 2.6, 1.6, 10.8], [24, 4.9, 0.2, 9.8], [15, 5.6, 0, 9], [6, 5.7, 0, 8.8]], 2);
const AFT = refine([[1, 5.7, 0, 8.8], [-10, 5.7, 0, 8.8], [-20, 5.3, 0.4, 9], [-27, 4.2, 2.2, 9.6], [-31, 2.9, 4.6, 10]], 2);
const plates = (rise, isDeck) => (isDeck ? { hex: '#6e4c38', photo: 'rust' } : rise < 0.45 ? { hex: '#5e2a1f', photo: 'rust' } : { hex: '#18262f', photo: 'metal' });

/** Plates, frames and pipes that stick out of the break at `x`; `out` is the way they point. */
const tear = (x, out, random) => [
  box(0.3, 8.2, 10.6, x - out * 0.25, 4.5, 0, HOLLOW), ...[2.9, 5.8].map((y) => box(2.4, 0.18, 10.4, x + out * 0.7, y, 0, RUST)),
  ...repeat(9, (i) => box(0.35, 8, 0.2, x + out * 0.15, 4.4, (i - 4) * 1.25, RUST)),
  ...repeat(26, () => {
    const [y, z] = [0.4 + random() * 8.4, random() < 0.5 ? (random() < 0.5 ? -5.5 : 5.5) : (random() - 0.5) * 10];
    const plate = new THREE.BoxGeometry(1.2 + random() * 2, 0.8 + random() * 1.2, 0.1).rotateY((random() - 0.5) * 1.1).rotateZ((random() - 0.5) * 0.9);
    return paint(plate.translate(x + out * (0.4 + random() * 0.7), y, z), random() < 0.5 ? RUST : { hex: '#2c4150', photo: 'metal' });
  }),
  ...repeat(8, () => {
    const [y, z] = [1 + random() * 7, (random() - 0.5) * 9];
    return pipe([[x, y, z], [x + out * 1.4, y + 0.1, z], [x + out * (2.2 + random()), y - 0.6 - random() * 1.4, z + random() - 0.5]], 0.09, RUST, { sides: 5, steps: 5 });
  }),
];

function bridge() {
  const deck = (y, from, to, half) => box(to - from, 0.18, half * 2, (from + to) / 2, y, 0, WHITE);
  const windows = (y, x, half) => repeat(6, (i) => box(0.06, 0.8, half / 4, x, y, (i - 2.5) * (half / 3), PANE));
  return [
    ...[[8.9, -29, -14.5, 4.4], [11.7, -27.5, -15, 4], [14.5, -26, -15.5, 3.6]].flatMap(([y, from, to, half]) => [box(to - from, 2.7, half * 2, (from + to) / 2, y + 1.35, 0, WHITE), deck(y + 2.75, from - 0.9, to + 0.9, half + 0.7), ...windows(y + 1.6, to + 0.02, half)]),
    ...bothSides((side) => repeat(8, (i) => box(0.7, 0.7, 0.06, -27 + i * 1.5, 10.6, side * 4.42, PANE))),
    turned([[1.7, 0], [1.5, 5.4], [1.6, 5.5], [1.6, 6.4]], 14, { hex: '#a8482c', photo: 'metal' }).translate(-24, 17, 0), turned([[1.56, 0], [1.54, 1.1]], 14, '#e8e0cc').translate(-24, 19.4, 0),
    pipe([[-17, 17.2, 0], [-17, 24, 0]], 0.14, STEEL, { steps: 1 }), box(0.1, 0.1, 5, -17, 21, 0, STEEL), box(1.6, 0.2, 0.3, -17, 23, 0, STEEL),
    ...bothSides((side) => box(0.2, 0.9, 0.2, -13, 9.3, side * 5, STEEL)),
  ];
}

const deckGear = () => [
  ...[21, 12].map((x) => [box(7, 1.3, 7.4, x, 9.8, 0, RUST), box(7.3, 0.25, 7.7, x, 10.5, 0, { hex: '#93785c', photo: 'metal' })]).flat(),
  ...[16.6, -11].map((x) => [turned([[0.5, 0], [0.32, 1], [0.26, 13]], 8, { hex: '#c2a765', photo: 'metal' }).translate(x, 8.8, 0), beam([x, 10.4, 0], [x + 9, 19, 2.6], 0.28, { hex: '#c2a765', photo: 'metal' }), pipe([[x, 21.6, 0], [x + 9, 19, 2.6]], 0.04, HOLLOW, { sides: 3, steps: 1 })]).flat(),
];

const railings = (frames) => bothSides((side) => frames.filter((_, i) => i % 2 === 0).map(([x, half, , sheer]) => box(0.1, 1.1, 0.1, x, sheer + 0.5, side * (half - 0.15), STEEL)));

/** A coaster of 65 m that broke in two in the surf. The bow points along +x and has climbed onto a bank, the stern lies deeper and has rolled over a little. */
export function wreck() {
  const random = createRandom(61);
  const [frontGear, rearGear] = [deckGear().slice(0, 7), deckGear().slice(7)];
  const name = bothSides((side) => lettering('MARENA', 1.5, '#d8cdb4', { weight: 0.19 }).map((letter) => (side > 0 ? letter : letter.rotateY(Math.PI)).rotateY(side * 0.22).translate(26.2, 7.2, side * 4.62)));
  const fore = [hull(FORE, 5, plates), ...tear(6, -1, random), ...frontGear, ...railings(FORE), ...name, box(0.5, 1.4, 0.4, 29, 7.4, 2.9, RUST)];
  const aft = [hull(AFT, 5, plates), ...tear(1, 1, random), ...bridge(), ...rearGear, ...railings(AFT)];
  return ready(merge([
    ...fore.map((part) => part.rotateX(-0.12).rotateZ(0.13).translate(7, -2.6, 0)),
    ...aft.map((part) => part.rotateX(0.2).rotateZ(0.05).rotateY(-0.2).translate(-1.5, -4.1, -1)),
  ]));
}
