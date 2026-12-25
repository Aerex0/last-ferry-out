import * as THREE from 'three';
import { createRandom } from '../core/math.js';
import { bar, boulder, box, girderBeam, join, made, placed, rebar, roughen, stone, tornSlab } from './shapes.js';

const spikes = (seed, count, [halfWidth, y, halfDepth], length) => {
  const random = createRandom(seed);
  return Array.from({ length: count }, () => {
    const angle = random() * Math.PI * 2;
    const out = [Math.cos(angle), Math.sin(angle)];
    return rebar(random, [out[0] * halfWidth, y * (0.5 + random() * 0.6), out[1] * halfDepth], out, length * (0.4 + random() * 0.8));
  });
};

/** Reinforced column snapped off at both ends, lying along x. */
function column(seed) {
  const shaft = roughen(new THREE.BoxGeometry(2.3, 0.54, 0.54, 14, 4, 4), 0.022, 0.16, seed);
  const { position } = shaft.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    if (Math.abs(x) > 1.05) position.setX(i, x + Math.sign(x) * (0.16 * Math.sin(y * 13 + x) * Math.cos(z * 11) - 0.08));
  }
  shaft.computeVertexNormals();
  return join(
    made(shaft, ([x]) => (Math.abs(x) > 1.02 ? 'fracture' : 'concrete')),
    [-1, 1].map((side) =>
      Array.from({ length: 6 }, (_, i) => {
        const random = createRandom(seed + i * 7 + side);
        const around = (i / 6) * Math.PI * 2;
        const at = [side * 1.05, Math.cos(around) * 0.2, Math.sin(around) * 0.2];
        return rebar(random, at, [side, (random() - 0.5) * 0.5], 0.3 + random() * 0.5);
      })),
  );
}

const RAMP = { length: 6.5, rise: 0.5, width: 2.85 };

/** Fallen deck slab wedged on rubble, with the chevrons it carried as a road. */
function ramp() {
  const pitch = Math.atan(RAMP.rise / RAMP.length);
  const deck = placed(tornSlab(61, [RAMP.width, 0.24, RAMP.length * 1.06], { bars: 0, ragged: 0.35 }), [0, -0.12, 0]);
  const paint = [-2.2, -0.9, 0.4, 1.7].flatMap((z) =>
    [-1, 1].map((side) => box('roadPaint', [1.15, 0.006, 0.26], [side * 0.42, 0.004, z], [0, side * 0.62, 0])),
  );
  const random = createRandom(62);
  const steel = Array.from({ length: 11 }, (_, i) => rebar(random, [-1.2 + i * 0.24, -0.1, -RAMP.length / 2 + 0.15], [0, -1], 0.25 + random() * 0.6));
  return placed(join(deck, paint, steel), [0, RAMP.rise / 2, 0], [pitch, 0, 0]);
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
    placed(join([-0.5, 0.5].map((side) => [box('sheetMetal', [0.05, 0.05, 1.4], [side, 0, 0]), box('sheetMetal', [1, 0.05, 0.05], [0, 0, side * 1.35])])), [x, 0.16, z], [0.12, turn, 0.1]),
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
  return join(placed(trunk, [-3.2, 0.42, 0.05], [0, 0.02, -Math.PI / 2 - 0.03]), crown, placed(boulder('bark', 33, [0.9, 1.15, 1.2]), [-3.2, 0.48, 0]));
}

export const createDebris = () => ({
  column: column(21),
  spikes: join(spikes(3, 14, [0.95, 0.9, 0.8], 0.75)),
  girder: girderBeam(5, 3.05, 0.5, 0.3),
  ramp: ramp(),
  glassPile: glassPile(),
  palm: fallenPalm(),
  shard: stone('crackedGlass', 74, [1, 0.03, 0.8], 8),
  splinter: stone('wood', 76, [1, 0.05, 0.12], 8),
  scar: stone('cavity', 75, [1, 0.05, 0.8], 11),
});
