import * as THREE from 'three';
import { createRandom } from '../core/math.js';
import { createDebris } from './debrisModels.js';
import { createRoadwork } from './roadworkModels.js';
import { scanned } from './scans.js';
import { createWrecks } from './vehicleModels.js';

const PAINTS = { white: 0x7b7a74, red: 0x7a1510, silver: 0x5f6366, blue: 0x1c3558, teal: 0x1f4a48, sand: 0x7b6a4e };
const BUS_PAINTS = { red: 0x8a1f17, blue: 0x21406b, ochre: 0xb07a1c };
const CHUNKS = ['chunkConcrete', 'chunkMortar', 'chunkBricks', 'chunkPlaster', 'chunkWall', 'chunkStone', 'chunkBrick'];
/** How much brighter than photographed each scan is shown. */
const SCANS = {
  ...Object.fromEntries(CHUNKS.map((name) => [name, 1.15])),
  rubbleSmall: 1.15, slabWide: 0.75, slabSmall: 0.75, barrierJersey: 1.1, cone: 1.15, coneBroken: 1.15, coveredCar: 1.5,
  tyre: 1, wheelRim: 1, boulderA: 1, boulderB: 1, cardboardBox: 1,
};

const euler = new THREE.Euler();
const quaternion = new THREE.Quaternion();

/** One drawn piece of a model, placed in the model's frame (forward -Z, ground at y = 0). */
function part(mesh, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], tint = 0xffffff } = {}) {
  quaternion.setFromEuler(euler.set(...turn));
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...at), quaternion, new THREE.Vector3(...size));
  return { mesh, color: new THREE.Color(tint), matrix };
}

/** Pieces of masonry at their real size, thrown over a [halfWidth, halfLength] patch of road. */
function crumbs(seed, count, [halfWidth, halfLength], [smallest, largest] = [0.7, 1.2]) {
  const random = createRandom(seed);
  const between = (from, to) => from + random() * (to - from);
  return Array.from({ length: count }, (_, i) => {
    const reach = Math.sqrt(random());
    const angle = random() * Math.PI * 2;
    const scale = between(smallest, largest);
    return part(CHUNKS[i % CHUNKS.length], {
      at: [Math.cos(angle) * reach * halfWidth, 0.09 * scale, Math.sin(angle) * reach * halfLength],
      turn: [between(-0.35, 0.35), random() * 6.3, between(-0.35, 0.35)],
      size: [scale, scale, scale],
    });
  });
}

const heap = (size, turnY = 0, at = [0, 0, 0]) => part('rubbleSmall', { at, turn: [0, turnY, 0], size });

const rocks = () => [
  [
    part('boulderB', { size: [1.04, 0.85, 1], turn: [0, 0.4, 0] }),
    part('slabSmall', { at: [0.85, 0.42, 0.85], turn: [0.75, -0.5, 0.2], size: [0.7, 0.9, 0.7] }),
    ...crumbs(4, 9, [1.45, 1.35]),
  ],
  [
    part('boulderA', { size: [1.02, 1.1, 0.88], turn: [0, Math.PI / 2 + 0.2, 0] }),
    part('boulderB', { at: [0.95, 0, 0.75], size: [0.42, 0.4, 0.42], turn: [0, 2.2, 0] }),
    ...crumbs(13, 9, [1.45, 1.35]),
  ],
];

const slabs = () => [
  [
    heap([0.93, 0.85, 0.95]),
    part('slabWide', { at: [0.02, 0.88, 0.1], turn: [0.5, 0.12, 0.07], size: [1.14, 1.1, 1.14] }),
    part('slabSmall', { at: [0.4, 0.46, -0.85], turn: [-0.3, 0.7, 0.1] }),
  ],
  [
    heap([0.93, 0.7, 0.9], Math.PI),
    part('slabWide', { at: [-0.1, 0.72, 0.42], turn: [-0.85, 0.1, 0.12], size: [1.1, 1.2, 0.98] }),
    part('slabWide', { at: [0.3, 0.6, -0.5], turn: [0.6, Math.PI - 0.3, -0.08], size: [0.92, 1.1, 0.85] }),
    part('spikes', { at: [0.1, 0.1, 0.2], turn: [0, 1.2, 0], size: [0.9, 0.9, 0.9] }),
  ],
];

const chunks = () => [
  [
    heap([0.9, 1.35, 0.95], 0.2),
    part('slabSmall', { at: [-0.35, 0.95, 0.35], turn: [0.95, 0.5, 0.25], size: [0.95, 1.1, 0.95] }),
    part('spikes'),
  ],
  [
    heap([0.9, 0.95, 0.95], Math.PI + 0.3),
    part('column', { at: [0, 0.92, -0.05], turn: [0.06, 0.3, 0.16] }),
    part('slabSmall', { at: [0.35, 0.5, 0.7], turn: [0.6, -0.4, 0.05], size: [0.9, 1, 0.9] }),
  ],
];

const girders = () => [
  [part('girder', { at: [0, 0.36, 0], turn: [0.12, 0.06, 0.05] }), ...crumbs(42, 9, [1.45, 0.6])],
];

const ramps = () => [
  [part('ramp'), heap([0.93, 0.4, 0.4], 0, [0, 0, -2.9]), ...moved(crumbs(63, 6, [1.35, 0.5]), [0, 0, -3.1])],
];

const BARRIER = [0.97, 1, 1];

const jerseys = () => [
  [
    part('barrierJersey', { at: [-0.755, 0, 0], size: BARRIER }),
    part('barrierJersey', { at: [0.755, 0, 0], size: BARRIER }),
    part('beacon', { at: [0, 0.83, 0] }),
  ],
  [
    part('barrierJersey', { at: [-0.76, 0, 0.06], turn: [0, 0.14, 0.03], size: BARRIER }),
    part('barrierJersey', { at: [0.76, 0.02, -0.04], turn: [-0.1, -0.16, -0.02], size: BARRIER }),
    part('beacon', { at: [-1, 0.83, 0.1] }),
    part('beacon', { at: [1, 0.82, 0.05] }),
    ...crumbs(53, 6, [0.8, 0.5], [0.5, 0.9]),
  ],
];

const CONE = [1.05, 1.05, 1.05];

const cones = () => [
  ...[[-0.95, 0.5], [-0.1, -0.2], [0.9, 0.35], [0.45, -0.9]].map(([x, z], i) => part('cone', { at: [x, 0, z], turn: [0, i * 1.3, 0], size: CONE })),
  part('cone', { at: [-0.75, 0.2, -0.8], turn: [0.1, 0.8, Math.PI / 2 - 0.28], size: CONE }),
  part('coneBroken', { at: [0.1, 0, 0.8], turn: [0, 1.1, 0], size: CONE }),
];

const CRATES = [
  { at: [-0.55, 0, 0], turn: [0, 0.12, 0] },
  { at: [0.55, 0, 0.12], turn: [0, -0.2, 0], size: [0.95, 0.9, 0.95] },
  { at: [-0.08, 0.99, 0.05], turn: [0, 0.5, 0], size: [0.75, 0.7, 0.75] },
];
const cardboard = () => [
  part('cardboardBox', { at: [0.72, 0, -0.75], turn: [0, 0.9, 0], size: [1.3, 1.3, 1.3] }),
  part('cardboardBox', { at: [0.1, 0, -0.82], turn: [0, 0.2, 0], size: [1.1, 1.1, 1.1] }),
];

const crates = () => [...CRATES.map((pose) => part('crate', pose)), ...cardboard()];

/** The four sides and the lid of a crate, each in two halves. */
const cratePanels = () => [
  ...[0, 1, 2, 3].flatMap((side) => moved([-0.24, 0.24].map((x) => part('cratePanel', { at: [x, 0, 0.47], turn: [0, x > 0 ? Math.PI : 0, 0] })), [0, 0, 0], [0, (side * Math.PI) / 2, 0])),
  ...[-0.24, 0.24].map((x) => part('cratePanel', { at: [x, 0.98, 0.48], turn: [-Math.PI / 2, 0, 0] })),
];

const brokenCrates = () => [...CRATES.flatMap(({ at, turn, size }) => moved(cratePanels(), at, turn, size)), ...cardboard()];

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

/** Stretches, turns, then moves a group of parts as one. */
function moved(parts, at, turn, size) {
  const { matrix } = part('', { at, turn, size });
  for (const piece of parts) piece.matrix.premultiply(matrix);
  return parts;
}

const TYRE = [1.07, 1.07, 1.2];

/** Scanned wheels at [x, y, z] places of a vehicle. */
const wheels = (places, scale) =>
  places.flatMap(([x, y, z], i) => {
    const pose = { at: [x, y, z], turn: [0, (Math.sign(x) * Math.PI) / 2, i], size: TYRE.map((size) => size * scale) };
    return [part('tyre', pose), part('wheelRim', pose)];
  });

const BUS_WHEELS = [-3.6, 2.9].flatMap((z) => [-1.12, 1.12].map((x) => [x, 0.48, z]));

const car = (mesh, tint) => [part(mesh, { tint })];
const burntCar = () => moved([part('carBurnt')], [0, -0.1, 0], [0.01, 0, 0.02]);
const coveredCar = () => [part('coveredCar', { size: [1.05, 1.02, 1.02] })];

/** Every fifth one is burning, see BURNING_SHARE. */
function cars() {
  const paints = Object.values(PAINTS);
  return paints.flatMap((paint, i) => {
    const other = (step) => paints[(i + step) % paints.length];
    return [
      burntCar(),
      moved(car(['car', 'hatchback', 'van'][i % 3], paint), [0, 0, 0], [0, 0, 0.02]),
      moved(car('carCrushed', other(2)), [0, 1.21, 0], [0.04, 0, Math.PI - 0.06]),
      i % 2 ? coveredCar() : car(i % 4 ? 'hatchbackCrashed' : 'carCrashed', other(4)),
      moved(car(i % 2 ? 'hatchbackCrashed' : 'carCrashed', other(3)), [0.68, 0.93, 0], [0, 0, Math.PI / 2 + 0.03]),
    ];
  });
}

const bus = (tint) => [part('bus', { tint }), ...wheels(BUS_WHEELS, 1.5)];
const buses = () =>
  Object.values(BUS_PAINTS).flatMap((paint) => [moved(bus(paint), [1.55, 1.27, 0], [0, 0, Math.PI / 2]), moved(bus(paint), [0, 0, 0], [0, 0, 0.035])]);

const single = (mesh) => [[part(mesh)]];

/**
 * Meshes at true size, and for every obstacle type its variants, each a list of placed meshes. `wreckage` is what flies off
 * when an obstacle does not simply come apart into the parts of its model.
 */
export function createModels({ assets }) {
  const scans = Object.fromEntries(Object.entries(SCANS).map(([name, tint]) => [name, scanned(assets, name, { tint })]));
  const meshes = { ...createRoadwork(), ...createDebris(), ...createWrecks(), ...scans };
  const models = {
    barricade: single('barricade'),
    cones: [cones()],
    sign: single('sign'),
    crates: [crates()],
    poles: [poles()],
    rubble: [crumbs(3, 18, [1.15, 0.95], [0.9, 1.35])],
    glassPile: single('glassPile'),
    car: cars(),
    bus: buses(),
    jersey: jerseys(),
    slab: slabs(),
    scaffold: [[part('scaffold'), ...crumbs(54, 8, [3, 0.9])]],
    palm: single('palm'),
    rock: rocks(),
    chunk: chunks(),
    girder: girders(),
    ramp: ramps(),
  };
  return { meshes, models, wreckage: { crates: [brokenCrates()] } };
}
