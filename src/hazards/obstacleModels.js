import * as THREE from 'three';
import { createRandom } from '../core/math.js';
import { createDebris, createTornBits } from './debrisModels.js';
import { createRoadwork } from './roadworkModels.js';
import { createWrecks } from './vehicleModels.js';

const PAINTS = { white: 0xb9bab5, red: 0x7d1410, silver: 0x7c8084, blue: 0x1c3558, teal: 0x1f4a48, graphite: 0x2b2d31 };
const BUS_PAINTS = { red: 0x8a1f17, blue: 0x21406b, ochre: 0xb07a1c };

const euler = new THREE.Euler();
const quaternion = new THREE.Quaternion();

/** One drawn piece of a model, placed in the model's frame (forward -Z, ground at y = 0). */
function part(mesh, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], tint = 0xffffff } = {}) {
  quaternion.setFromEuler(euler.set(...turn));
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...at), quaternion, new THREE.Vector3(...size));
  return { mesh, color: new THREE.Color(tint), matrix };
}

const cones = () =>
  [[-0.95, 0.5], [-0.1, -0.2], [0.9, 0.35], [0.45, -0.9]]
    .map(([x, z], i) => part('cone', { at: [x, 0, z], turn: [0, i * 1.3, 0] }))
    .concat(part('cone', { at: [-0.75, 0.16, -0.8], turn: [0.15, 0.8, Math.PI / 2 - 0.2] }));

const crates = () => [
  part('crate', { at: [-0.55, 0, 0], turn: [0, 0.12, 0] }),
  part('crate', { at: [0.55, 0, 0.12], turn: [0, -0.2, 0], size: [0.95, 0.9, 0.95] }),
  part('crate', { at: [-0.08, 0.99, 0.05], turn: [0, 0.5, 0], size: [0.75, 0.7, 0.75] }),
  part('crate', { at: [0.7, 0, -0.8], turn: [0, 0.9, 0], size: [0.6, 0.55, 0.6] }),
];

function poles() {
  const random = createRandom(11);
  const between = (from, to) => from + random() * (to - from);
  return Array.from({ length: 12 }, () =>
    part('tube', {
      at: [between(-0.4, 0.4), between(0.05, 0.32), between(-0.9, 0.9)],
      turn: [0, between(-0.6, 0.6), between(-0.12, 0.12)],
      size: [between(1.9, 2.7), 0.0242, 0.0242],
    }),
  );
}

function rubble() {
  const random = createRandom(3);
  const between = (from, to) => from + random() * (to - from);
  return Array.from({ length: 18 }, (_, i) => {
    const reach = Math.sqrt(random());
    const angle = random() * Math.PI * 2;
    const size = between(0.16, 0.34) * (i < 6 ? 1.5 : 1);
    return part(`stone${i % 3}`, {
      at: [Math.cos(angle) * reach * 1.15, size * 0.3, Math.sin(angle) * reach * 0.95],
      turn: [between(-0.4, 0.4), random() * 6.3, between(-0.4, 0.4)],
      size: [size, size, size],
    });
  });
}

const painted = (mesh, paints) => Object.values(paints).map((tint) => [part(mesh, { tint })]);

/** Meshes at true size, and for every obstacle type its variants, each a list of placed meshes. */
export function createModels() {
  const meshes = { ...createRoadwork(createTornBits()), ...createDebris(), ...createWrecks() };
  const single = (...names) => names.map((name) => [part(name)]);
  const cars = ['carStalled', 'carOnRoof', 'carOnSide', 'carTipped'].map((name) => painted(name, PAINTS));
  const models = {
    barricade: single('barricade'),
    cones: [cones()],
    sign: single('sign'),
    crates: [crates()],
    poles: [poles()],
    rubble: [rubble()],
    glassPile: single('glassPile'),
    car: cars[0].flatMap((_, paint) => cars.map((variants) => variants[paint])),
    bus: [...painted('busOnSide', BUS_PAINTS), ...painted('busStanding', BUS_PAINTS)],
    jersey: single('jersey0', 'jersey1'),
    slab: single('slab0', 'slab1'),
    scaffold: single('scaffold'),
    palm: single('palm'),
    rock: single('rock0', 'rock1'),
    chunk: single('chunk0', 'chunk1'),
    girder: single('girder'),
    ramp: single('ramp'),
  };
  return { meshes, models };
}
