import * as THREE from 'three';
import { createRandom } from '../core/math.js';
import { bar, boulder, box, girderBeam, heap, join, made, placed, rebar, roughen, stone, tornSlab } from './shapes.js';

const spikes = (seed, count, [halfWidth, y, halfDepth], length) => {
  const random = createRandom(seed);
  return Array.from({ length: count }, () => {
    const angle = random() * Math.PI * 2;
    const out = [Math.cos(angle), Math.sin(angle)];
    return rebar(random, [out[0] * halfWidth, y * (0.5 + random() * 0.6), out[1] * halfDepth], out, length * (0.4 + random() * 0.8));
  });
};

/** Floor slab lying on what is left of its own column. */
const leaningSlab = (seed, tilt) =>
  join(
    placed(tornSlab(seed, [2.9, 0.22, 2.3], { bars: 16 }), [0, 0.82, 0.05], [tilt, 0.12, 0.09]),
    placed(tornSlab(seed + 1, [1.7, 0.2, 1.3], { top: 'tile', bars: 8 }), [0.35, 0.3, -0.75], [-0.2, 0.7, 0.16]),
    placed(boulder('fracture', seed + 2, [0.95, 0.8, 0.8]), [-0.5, 0.36, -0.55]),
    heap(seed + 3, 42, [1.4, 0.35, 1.1], [0.05, 0.36]),
  );

/** Wall panel with its window opening, toppled on its back edge. */
function facadePanel(seed) {
  const wall = (size, at) => {
    const block = new THREE.BoxGeometry(...size, Math.ceil(size[0] / 0.2), Math.ceil(size[1] / 0.2), 2).translate(...at);
    return made(roughen(block.toNonIndexed(), 0.05, 0.22, seed), ([, , z]) => (z > 0.09 ? 'plaster' : 'fracture'));
  };
  const panel = join(
    wall([2.8, 0.75, 0.22], [0, 0.37, 0]),
    wall([0.62, 1.6, 0.2], [-1.07, 1.15, 0]),
    wall([0.5, 1.4, 0.2], [1.12, 1.05, 0]),
    wall([1.9, 0.42, 0.21], [-0.42, 1.98, 0]),
    [[-0.74, 1.3, 0.06, 1.1], [0.83, 1.2, 0.06, 0.9]].map(([x, y, width, height]) => box('steel', [width, height, 0.09], [x, y, 0.02])),
    box('steel', [1.55, 0.06, 0.09], [0.05, 0.78, 0.02]),
    placed(stone('crackedGlass', seed, [0.7, 0.55, 0.012], 9), [-0.42, 1, 0.02]),
    placed(stone('crackedGlass', seed + 1, [0.4, 0.4, 0.012], 8), [0.62, 0.95, 0.02]),
    spikes(seed, 9, [1.35, 1.9, 0.06], 0.6),
  );
  return join(
    placed(panel, [0, 0.12, 0.75], [-0.95, 0.06, 0.05]),
    placed(boulder('concrete', seed + 4, [0.9, 0.7, 0.8]), [0.4, 0.32, -0.55]),
    heap(seed + 5, 44, [1.4, 0.4, 1.1], [0.05, 0.34]),
  );
}

/** Ragged piece of a brick wall that still holds together. */
function brickwork(seed, rows, columns) {
  const random = createRandom(seed);
  const [length, height, depth] = [0.23, 0.076, 0.11];
  const bricks = [];
  for (let row = 0; row < rows; row++) {
    const cut = (0.5 - Math.abs(row / rows - 0.45)) * columns;
    for (let column = 0; column < columns; column++) {
      const off = Math.abs(column - columns / 2 + (row % 2) * 0.5);
      if (off > cut * (0.85 + random() * 0.35)) continue;
      const x = (column - columns / 2 + (row % 2) * 0.5) * length;
      bricks.push(box('brick', [length - 0.012, height - 0.012, depth], [x, row * height, (random() - 0.5) * 0.014], [0, (random() - 0.5) * 0.05, 0]));
    }
  }
  const mortar = made(new THREE.CylinderGeometry(0.5, 0.5, depth * 0.86, 9).rotateX(Math.PI / 2).scale(columns * length * 0.8, rows * height * 0.86, 1), 'concrete');
  return join(bricks, placed(mortar, [0, (rows * height) / 2, 0]));
}

const ceilingFall = (seed) =>
  join(
    placed(boulder('fracture', seed, [2.2, 1.5, 1.8], { relief: 0.1, points: 26 }), [-0.15, 0.66, 0], [0.15, seed, 0.1]),
    placed(boulder('concrete', seed + 1, [1.1, 0.8, 0.95]), [0.95, 0.34, 0.6], [0.3, 1, 0]),
    placed(tornSlab(seed + 2, [1.2, 0.12, 0.9], { top: 'tile', bars: 6 }), [-0.75, 0.42, 0.95], [0.55, 0.4, 0.2]),
    spikes(seed + 3, 14, [0.95, 1.15, 0.8], 0.75),
    heap(seed + 4, 46, [1.4, 0.3, 1.3], [0.05, 0.34], ['fracture', 'concrete', 'tile']),
  );

const brickFall = (seed) =>
  join(
    placed(brickwork(seed, 15, 9), [-0.25, 0.28, 0.45], [-0.85, 0.2, 0.12]),
    placed(boulder('fracture', seed + 1, [1.3, 1.1, 1.1]), [0.55, 0.48, -0.35], [0.1, 0.4, 0.1]),
    placed(tornSlab(seed + 2, [1.5, 0.2, 1.2], { bars: 9 }), [0.2, 0.95, -0.2], [0.35, 0.5, -0.3]),
    heap(seed + 3, 52, [1.35, 0.35, 1.2], [0.05, 0.3], ['brick', 'fracture', 'brick', 'concrete']),
  );

const columnFall = (seed) =>
  join(
    placed(boulder('concrete', seed, [2.4, 0.75, 0.78], { relief: 0.045, points: 34 }), [0, 0.62, -0.1], [0.06, 0.25, 0.2]),
    placed(tornSlab(seed + 1, [1.6, 0.2, 1.4], { bars: 12 }), [0.1, 0.42, 0.45], [0.42, -0.3, 0.05]),
    spikes(seed + 2, 12, [1.15, 0.75, 0.3], 0.8),
    heap(seed + 3, 40, [1.35, 0.35, 1.2], [0.05, 0.34]),
  );

const girder = () =>
  join(
    placed(girderBeam(5, 3.05, 0.5, 0.3), [0, 0.34, 0], [0.12, 0.06, 0.05]),
    placed(boulder('fracture', 41, [0.8, 0.75, 0.75]), [-1.05, 0.36, 0.05], [0, 0.4, 0]),
    spikes(43, 6, [1.2, 0.5, 0.3], 0.5),
    heap(42, 28, [1.45, 0.25, 0.55], [0.04, 0.25]),
  );

const RAMP = { length: 6.5, rise: 0.5, width: 2.85 };

/** Fallen deck slab wedged on rubble, with the chevrons it carried as a road. */
function ramp() {
  const pitch = Math.atan(RAMP.rise / RAMP.length);
  const middle = RAMP.rise / 2;
  const deck = placed(tornSlab(61, [RAMP.width, 0.24, RAMP.length * 1.06], { top: 'concrete', bars: 0, ragged: 0.35 }), [0, -0.12, 0]);
  const paint = [-2.2, -0.9, 0.4, 1.7].flatMap((z) =>
    [-1, 1].map((side) => box('roadPaint', [1.15, 0.006, 0.26], [side * 0.42, 0.004, z], [0, side * 0.62, 0])),
  );
  const random = createRandom(62);
  const steel = Array.from({ length: 11 }, (_, i) => rebar(random, [-1.2 + i * 0.24, -0.1, -RAMP.length / 2 + 0.15], [0, -1], 0.25 + random() * 0.6));
  return join(
    placed(join(deck, paint, steel), [0, middle, 0], [pitch, 0, 0]),
    heap(63, 40, [1.5, 0.3, 0.7], [0.06, 0.36]).translate(0, 0, -2.9),
  );
}

/** Heap of broken window frames and glass. */
function glassPile() {
  const random = createRandom(17);
  const between = (from, to) => from + random() * (to - from);
  const shards = Array.from({ length: 70 }, (_, i) => {
    const size = between(0.06, 0.42) * (i % 4 ? 0.6 : 1);
    return placed(stone(i % 5 ? 'crackedGlass' : 'glass', 100 + i, [size, 0.008, size * between(0.4, 1)], 7), [between(-1.1, 1.1), between(0.01, 0.2), between(-1, 1)], [between(-0.4, 0.4), random() * 6.3, between(-0.4, 0.4)]);
  });
  const frames = [[-0.4, 0.2, 0.3], [0.5, 0.12, -0.8]].map(([x, z, turn]) =>
    placed(join([-0.5, 0.5].map((side) => [box('steel', [0.05, 0.05, 1.4], [side, 0, 0]), box('steel', [1, 0.05, 0.05], [0, 0, side * 1.35])])), [x, 0.16, z], [0.12, turn, 0.1]),
  );
  return join(shards, frames);
}

/** Feather-shaped palm leaf reaching out along x, 2.6 m long. */
function frond(surface, seed) {
  const random = createRandom(seed);
  const at = (t) => [t * 2.5, Math.sin(t * 2.2) * 0.42 - t * t * 0.55, 0];
  const points = [];
  for (let i = 1; i < 20; i++) {
    const t = 0.08 + (i / 20) * 0.92;
    const [x, y] = at(t);
    const reach = 0.62 * Math.sin(Math.PI * (0.12 + t * 0.8)) * (0.75 + random() * 0.4);
    for (const side of [-1, 1]) {
      points.push(x, y, 0, x + 0.07, y - 0.01, 0, x + 0.32, y - 0.16 - random() * 0.16, side * reach);
    }
  }
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  leaves.computeVertexNormals();
  return join(made(leaves, surface), bar('dryLeaf', [at(0), at(0.35), at(0.7), at(1)], 0.018, 4));
}

function fallenPalm() {
  const random = createRandom(31);
  const rings = Array.from({ length: 22 }, (_, i) => {
    const t = i / 21;
    const radius = 0.27 - t * 0.08 + (i % 2) * 0.014;
    return new THREE.Vector2(radius, t * 4.9);
  });
  const trunk = made(new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), ...rings], 11), 'bark');
  const crown = Array.from({ length: 15 }, (_, i) =>
    placed(frond(i % 4 ? 'leaf' : 'dryLeaf', 200 + i).scale(0.8, 0.8, 0.8), [1.6, 0.42, 0.05], [0, (i / 15) * Math.PI * 2, 0.35 * random() - 0.08]),
  );
  return join(
    placed(trunk, [-3.2, 0.42, 0.05], [0, 0.02, -Math.PI / 2 - 0.03]),
    crown,
    placed(boulder('bark', 33, [0.9, 1.15, 1.2]), [-3.2, 0.48, 0]),
    heap(34, 24, [0.7, 0.2, 0.6], [0.04, 0.2], ['bark', 'plaster']).translate(-2.9, 0, 0),
  );
}

export const createDebris = () => ({
  slab0: leaningSlab(2, 0.42),
  slab1: facadePanel(9),
  rock0: ceilingFall(4),
  rock1: ceilingFall(13),
  chunk0: brickFall(6),
  chunk1: columnFall(21),
  girder: girder(),
  ramp: ramp(),
  glassPile: glassPile(),
  palm: fallenPalm(),
  stone0: stone('fracture', 71, [1, 0.8, 0.9]),
  stone1: stone('concrete', 72, [1, 0.7, 0.8], 12),
  stone2: stone('brick', 73, [1, 0.6, 0.6], 10),
  shard: stone('crackedGlass', 74, [1, 0.03, 0.8], 8),
});

/** Pieces of the falling city, about two metres across, centred so they can tumble. */
export const createWaveBlocks = () => ({
  block0: join(boulder('concrete', 81, [2.3, 1.6, 1.8], { relief: 0.09, points: 24 }), spikes(82, 12, [0.95, 0.3, 0.75], 0.9)),
  block1: join(boulder('fracture', 83, [2, 1.3, 1.5], { relief: 0.1, points: 20 }), spikes(84, 8, [0.85, 0.25, 0.6], 0.7)),
  floor: tornSlab(85, [2.9, 0.26, 2.2], { bars: 18 }),
  masonry: placed(brickwork(86, 16, 9), [0, -0.6, 0]),
  beam: girderBeam(87, 3.4, 0.45, 0.26),
  block2: boulder('concrete', 88, [1.7, 1.2, 1.5], { relief: 0.09, points: 18 }),
});

/** Broken concrete added to roadwork models: a smashed corner, crumbs around a crack, a spill under a scaffold. */
export const createTornBits = () => ({
  corner: [
    placed(boulder('fracture', 51, [0.34, 0.3, 0.3], { edge: 0.12, relief: 0.03 }), [1.36, 0.72, 0.02]),
    heap(52, 14, [0.5, 0.08, 0.4], [0.03, 0.14]).translate(1.2, 0, 0.35),
  ],
  crumbs: heap(53, 30, [0.55, 0.2, 0.55], [0.03, 0.22]),
  spill: heap(54, 40, [3.1, 0.2, 0.9], [0.04, 0.26]),
});
