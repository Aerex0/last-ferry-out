import { createRandom } from '../../core/math.js';

const QUARTER = Math.PI / 2;
const CHUNKS = ['chunkConcrete', 'chunkBricks', 'chunkWall', 'chunkPlaster', 'chunkStone', 'chunkBrick', 'chunkMortar'];

/** Loose pieces of masonry over an ellipse of halfX by halfZ metres, biggest in the middle. */
function scatter(seed, count, { halfX, halfZ, smallest, largest, coarser = 1 }) {
  const random = createRandom(seed);
  return Array.from({ length: count }, (_, i) => {
    const angle = random() * Math.PI * 2;
    const reach = Math.sqrt(random());
    const size = smallest + (largest - smallest) * random() ** 3 * (1.2 - reach);
    const place = {
      x: Math.cos(angle) * reach * halfX, z: Math.sin(angle) * reach * halfZ, y: size * 0.07,
      yaw: random() * 6.3, pitch: (random() - 0.5) * 0.7, roll: (random() - 0.5) * 0.7, size,
    };
    return [CHUNKS[i % CHUNKS.length], place, coarser];
  });
}

/**
 * What scanned props are made of: lists of [model, place, coarser], all from one texture kit. x points across the road,
 * z along it. `coarser` lets small parts skip levels of detail.
 */
export const RUBBLE_SHAPES = {
  moundA: [
    ['rubbleLarge', { yaw: QUARTER, size: 1.05 }],
    ['rubbleSmall', { x: 0.4, z: 3, yaw: 0.7, size: 1.1 }, 1],
    ['rubbleSmall', { x: -0.4, z: -3, yaw: 2.4, size: 0.95 }, 1],
    ['slabWide', { x: 0.7, y: 1.05, z: 1.1, yaw: 0.6, pitch: 0.25, roll: 0.5, size: 1.5 }, 1],
    ['slabSmall', { x: -0.9, y: 0.75, z: -1.3, yaw: 2.2, pitch: -0.45, roll: -0.35, size: 1.5 }, 1],
    ['slabSmall', { x: 0.6, y: 0.5, z: -2.6, yaw: 1, pitch: 0.6, roll: 0.3, size: 1.2 }, 1],
    ...scatter(3, 16, { halfX: 2.9, halfZ: 4.6, smallest: 0.6, largest: 2.2 }),
  ],
  moundB: [
    ['rubbleLarge', { yaw: -QUARTER, x: 0.3, z: -0.8, size: 0.95 }],
    ['rubbleSmall', { x: 0.2, z: 2.4, yaw: 1.9, size: 1.35 }, 1],
    ['slabWide', { x: -0.5, y: 0.95, z: 0.4, yaw: 1.7, pitch: -0.4, roll: 0.3, size: 1.7 }, 1],
    ['slabWide', { x: 0.9, y: 0.8, z: -2.2, yaw: 0.2, pitch: 0.35, roll: -0.55, size: 1.2 }, 1],
    ['slabSmall', { x: -0.7, y: 0.55, z: 3.2, yaw: 0.9, pitch: 0.3, roll: 0.75, size: 1.3 }, 1],
    ...scatter(8, 16, { halfX: 2.9, halfZ: 4.8, smallest: 0.6, largest: 2 }),
  ],
  heap: [
    ['rubbleLarge', { yaw: 0.4 }, 1],
    ['slabWide', { x: 0.8, y: 0.9, z: 0.6, yaw: 1.2, pitch: 0.3, roll: 0.45, size: 1.3 }, 1],
    ['slabSmall', { x: -1.4, y: 0.6, z: -0.5, yaw: 2.6, pitch: -0.5, roll: 0.2, size: 1.4 }, 1],
  ],
  pile: [['rubbleSmall', {}], ...scatter(5, 7, { halfX: 1.8, halfZ: 1.7, smallest: 0.6, largest: 1.5 })],
  chunks: scatter(17, 9, { halfX: 0.9, halfZ: 1.2, smallest: 0.6, largest: 1.9, coarser: 0 }),
  slab: [['slabWide', { y: 0.12 }], ...scatter(29, 5, { halfX: 1.5, halfZ: 1.3, smallest: 0.5, largest: 1.1 })],
  litter: [
    ...scatter(101, 34, { halfX: 7.2, halfZ: 13, smallest: 0.1, largest: 0.32, coarser: 2 }),
    ...scatter(103, 14, { halfX: 0.9, halfZ: 9, smallest: 0.12, largest: 0.4, coarser: 2 }).map(([name, place, coarser]) => [name, { ...place, x: place.x - 6.6 }, coarser]),
    ...scatter(107, 14, { halfX: 0.9, halfZ: 9, smallest: 0.12, largest: 0.4, coarser: 2 }).map(([name, place, coarser]) => [name, { ...place, x: place.x + 6.6 }, coarser]),
  ],
};

export const STREET_SHAPES = {
  barrier: [['barrier', { yaw: QUARTER, z: -0.8 }], ['barrier', { yaw: QUARTER + 0.05, z: 0.82, x: 0.04 }]],
  hydrant: [['hydrant']],
  bench: [['bench', { yaw: QUARTER }]],
  cabinet: [['distributionBox', { yaw: QUARTER }]],
  utilityBox: [['utilityBox', { yaw: QUARTER }]],
  coveredCar: [['coveredCar']],
  cone: [['cone'], ['cone', { x: 0.5, z: 1.7, yaw: 2 }], ['cone', { x: 0.3, y: 0.16, z: 3.1, yaw: 1, roll: 1.45 }]],
  streetBollard: [['bollard', { z: -1.6 }], ['bollard'], ['bollard', { z: 1.6, roll: 0.35 }]],
  bins: [
    ['trashCan'], ['trashCan', { x: 0.1, z: 0.85, yaw: 1 }], ['trashCanLid', { y: 0.92, roll: QUARTER }],
    ['trashCan', { x: -0.5, y: 0.28, z: 1.6, yaw: 0.6, pitch: QUARTER }], ['trashCanLid', { x: -0.9, y: 0.1, z: 0.6, roll: QUARTER - 0.2 }],
  ],
  bags: [
    ['trashBag', { size: 1.1 }], ['trashBag', { x: 0.35, z: 0.5, yaw: 1.4, size: 1.2 }], ['trashBag', { x: -0.3, z: 0.6, yaw: 2.6 }],
    ['trashBag', { x: 0.2, z: -0.5, yaw: 4, size: 0.9 }], ['trashBag', { x: 0.1, y: 0.42, z: 0.2, yaw: 5, size: 0.95 }],
  ],
  cartons: [
    ['cardboardBox'], ['cardboardBox', { x: 0.2, z: 0.7, yaw: 0.6 }], ['cardboardBox', { x: 0.1, y: 0.3, z: 0.25, yaw: 1.2, size: 0.9 }],
    ['cardboardBox', { x: -0.6, z: 0.4, yaw: 2.4, pitch: 0.2 }],
  ],
};

export const WALL_SHAPES = {
  airConditioner: [['airConditioner', {}, 1]],
  fireEscape: [['fireEscape', {}, 1]],
};

/** Lies along the road at the height of its lower edge. */
const lyingPipe = (z, x = 0, y = 0, yaw = 0) => ['pipeStraight', { x, y, z, yaw, pitch: QUARTER }];

export const TUNNEL_SHAPES = {
  pipes: [...Array.from({ length: 8 }, (_, i) => lyingPipe(-7.82 + i * 1.955, 0, 0.1)), ...Array.from({ length: 8 }, (_, i) => lyingPipe(-7.82 + i * 1.955, 0.02, 0.42))],
  brokenPipes: [lyingPipe(-1.4, 0, 0.1, 0.12), lyingPipe(0.7, -0.25, 0.1, -0.2), lyingPipe(-0.5, 0.1, 0.3, 0.5), ['pipeBend', { x: 0.1, y: 0.1, z: 2.9, yaw: 0.8, pitch: QUARTER }]],
  fallenPipes: [lyingPipe(6.5, 0, 0), lyingPipe(4.6, -0.02, -0.03, 0.03), ...[0, 1, 2].map((i) => ['pipeStraight', { x: -0.12 - i * 0.24, y: -0.55 - i * 0.98, z: 2.6 - i * 1.7, yaw: 0.14, pitch: QUARTER + 0.52 }]), lyingPipe(-5.4, 0, 0)],
  valve: [['pipeValve', { yaw: QUARTER, size: 1.4 }]],
  barrels: [['barrelRed'], ['barrelRed', { x: 0.08, z: 0.68, yaw: 2 }], ['barrelRed', { x: -0.05, y: 0.29, z: 1.55, yaw: 1.2, pitch: QUARTER }]],
  jersey: [['barrierJersey', { yaw: QUARTER, z: -0.8 }], ['barrierJersey', { yaw: QUARTER + 0.12, z: 0.84, x: 0.07 }]],
  tyres: [
    ['tyreJunked', { y: 0.14 }], ['tyreJunked', { y: 0.4, x: 0.06, yaw: 1 }], ['tyreJunked', { y: 0.14, z: 0.85, x: 0.05, yaw: 2 }],
    ['tyreJunked', { y: 0.36, z: 1.5, x: 0.1, yaw: 0.4, roll: 1.2 }],
  ],
};

export const SEASIDE_SHAPES = {
  palmTall: [['palmTall']],
  palmShort: [['palmShort']],
  stallRed: [['stallRed', { yaw: QUARTER }]],
  stallBlue: [['stallBlue', { yaw: QUARTER }]],
  crates: [['crate', { yaw: 0.2 }], ['crate', { x: 0.1, z: 0.6, yaw: 1.7 }], ['crate', { x: 0.05, y: 0.35, z: 0.2, yaw: 0.6 }], ['crate', { x: -0.7, z: 0.5, yaw: 2.6, roll: 0.3 }]],
  fruit: [['crateFruit'], ['crateFruit', { x: 0.1, z: 0.6, yaw: 0.3 }], ['crateFruit', { x: 0.5, z: 0.25, yaw: 1.5 }], ['crateFruit', { x: -0.45, y: 0.1, z: 0.4, yaw: 2.2, roll: 1.1 }]],
  table: [['table', { yaw: QUARTER }]],
  tableFallen: [['tableSmall', { y: 0.35, yaw: 0.5, roll: 1.5 }]],
  boulders: [['boulderA', { y: -0.35, size: 0.8 }], ['boulderA', { x: 1.5, y: -0.3, z: 1.6, yaw: 2, size: 0.45 }], ['boulderA', { x: -1.2, y: -0.25, z: 1.9, yaw: 4, size: 0.35 }]],
  rock: [['boulderB', { y: -0.4 }]],
};

export const HARBOR_SHAPES = {
  container: [['container', { yaw: QUARTER }]],
  buoys: [['buoy', { yaw: 0.4, roll: 0.05 }], ['buoy', { x: 0.4, y: 0.5, z: 1.6, yaw: 0.3, pitch: QUARTER }]],
  drums: [
    ['barrelBlue'], ['barrelBlue', { x: 0.1, z: 0.7, yaw: 1 }], ['barrelBlue', { x: 0.7, z: 0.3, yaw: 2 }], ['barrelBlue', { x: 0.78, z: 1.02, yaw: 4 }],
    ['barrelBlue', { x: -0.3, y: 0.32, z: 1.7, yaw: 1.1, pitch: QUARTER }],
  ],
  mooring: [['bollard', { size: 1.5 }]],
};
