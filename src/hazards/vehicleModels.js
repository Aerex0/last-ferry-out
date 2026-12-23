import * as THREE from 'three';
import { bar, box, join, loft, made, placed, roughen } from './shapes.js';

/** Closed ring around a car at z: heights of sill, belt and top; half widths at sill, belt and top. */
function carRing([z, sill, belt, top, atSill, atBelt, atTop]) {
  const right = [
    [atSill * 0.8, sill],
    [atSill, sill + 0.07],
    [atBelt, sill + (belt - sill) * 0.45],
    [atBelt * 0.995, belt - 0.07],
    [atBelt * 0.955, belt],
    [THREE.MathUtils.lerp(atTop, atBelt * 0.955, 0.12), belt + (top - belt) * 0.82],
    [atTop * 0.86, top - 0.012],
  ];
  const mirrored = [...right].reverse().map(([x, y]) => [-x, y]);
  return [[0, sill], ...right, [0, top], ...mirrored].map(([x, y]) => [x, y, z]);
}

const CAR_STATIONS = [
  [-2.24, 0.36, 0.56, 0.6, 0.72, 0.76, 0.6],
  [-2.17, 0.24, 0.62, 0.68, 0.8, 0.84, 0.64],
  [-1.9, 0.19, 0.7, 0.77, 0.84, 0.89, 0.68],
  [-1.4, 0.19, 0.8, 0.88, 0.85, 0.9, 0.7],
  [-0.98, 0.18, 0.87, 0.95, 0.85, 0.9, 0.7],
  [-0.9, 0.18, 0.88, 0.97, 0.85, 0.9, 0.69],
  [-0.28, 0.18, 0.9, 1.37, 0.85, 0.9, 0.58],
  [-0.2, 0.18, 0.9, 1.4, 0.85, 0.9, 0.57],
  [0.22, 0.18, 0.91, 1.45, 0.85, 0.9, 0.57],
  [0.32, 0.18, 0.91, 1.45, 0.85, 0.9, 0.57],
  [0.92, 0.19, 0.92, 1.41, 0.85, 0.9, 0.56],
  [1.02, 0.19, 0.92, 1.38, 0.85, 0.9, 0.56],
  [1.62, 0.2, 0.93, 1.06, 0.84, 0.89, 0.64],
  [1.7, 0.2, 0.93, 1.03, 0.84, 0.89, 0.66],
  [2.12, 0.24, 0.9, 0.99, 0.81, 0.86, 0.68],
  [2.24, 0.38, 0.84, 0.92, 0.74, 0.8, 0.64],
];

function carSurface([x, y, z]) {
  const cabin = z > -0.9 && z < 1.62 && y > 0.95;
  const across = Math.abs(x);
  const pillar = (z > -0.28 && z < -0.2) || (z > 0.22 && z < 0.32) || (z > 0.92 && z < 1.02);
  if (y < 0.24) return 'underbody';
  if (cabin && !pillar && y < 1.36 && (across > 0.5 || z < -0.28 || z > 1.02)) return 'glass';
  return y < 0.34 ? 'blackPaint' : 'bodywork';
}

/** Alloy wheel lying across x: tyre, rim and five spokes. */
const wheel = (x, y, z, radius, width) => {
  const across = (geometry) => geometry.rotateZ(Math.PI / 2).translate(x, y, z);
  const spokes = Array.from({ length: 5 }, (_, i) =>
    made(across(new THREE.BoxGeometry(radius * 1.1, width * 1.02, 0.05).translate(radius * 0.05, 0, 0).rotateY((i / 5) * Math.PI * 2)), 'steel'),
  );
  return [
    made(across(new THREE.CylinderGeometry(radius, radius, width, 18)), 'rubber'),
    made(across(new THREE.CylinderGeometry(radius * 0.66, radius * 0.66, width * 1.01, 14)), 'cavity'),
    spokes,
  ];
};

const arch = (x, z, radius) => made(new THREE.CylinderGeometry(radius, radius, 0.05, 18).rotateZ(Math.PI / 2).translate(x, 0.36, z), 'cavity');

const carUnderside = () => [
  bar('rust', [[0.25, 0.2, -1.3], [0.3, 0.16, -0.4], [0.28, 0.16, 0.9], [0.45, 0.2, 1.4], [0.5, 0.24, 2.2]], 0.032),
  box('rust', [0.5, 0.14, 0.32], [0.3, 0.16, 1.85]),
  box('underbody', [0.9, 0.12, 0.55], [0, 0.17, -1.35]),
  box('underbody', [1.05, 0.13, 0.55], [-0.1, 0.16, 0.95]),
  bar('steel', [[-0.75, 0.3, 1.38], [0.75, 0.3, 1.38]], 0.035),
  bar('steel', [[-0.75, 0.3, -1.38], [0.75, 0.3, -1.38]], 0.025),
];

/** Mid-size car, 4.5 m long. `crush` flattens the cabin, `dents` crumples the sheet metal. */
function car({ crush = 0, dents = 0.03, seed = 1, lights = true } = {}) {
  const rings = CAR_STATIONS.map((station) => {
    const [z, sill, belt, top, ...widths] = station;
    return carRing([z, sill, belt, top - Math.max(0, top - 0.98) * crush, ...widths]);
  });
  const body = loft(rings, carSurface, { dents, seed });
  const gaps = [-0.95, 0.27, 1.25].flatMap((z) => [-1, 1].map((side) => box('cavity', [0.012, 0.6, 0.012], [side * 0.9, 0.55, z])));
  const lamps = [-1, 1].flatMap((side) => [
    box(lights ? 'headlight' : 'crackedGlass', [0.36, 0.1, 0.05], [side * 0.58, 0.6, -2.2], [0.2, side * -0.25, 0]),
    box('taillight', [0.34, 0.11, 0.04], [side * 0.58, 0.78, 2.22], [0, side * 0.2, 0]),
    box('beacon', [0.1, 0.1, 0.045], [side * 0.8, 0.76, 2.16], [0, side * 0.5, 0]),
    box('beacon', [0.09, 0.08, 0.045], [side * 0.8, 0.58, -2.09], [0, side * -0.6, 0]),
    box('blackPaint', [0.16, 0.12, 0.09], [side * 0.99, 0.98, -0.72]),
  ]);
  return join(
    body,
    gaps,
    lamps,
    [-1.38, 1.38].flatMap((z) => [-0.872, 0.872].map((x) => arch(x, z, 0.38))),
    [-1.38, 1.38].flatMap((z) => [-0.82, 0.82].map((x) => wheel(x, 0.32, z, 0.32, 0.21))),
    box('blackPaint', [1.5, 0.12, 0.05], [0, 0.4, -2.23]),
    box('blackPaint', [1.5, 0.14, 0.05], [0, 0.46, 2.24]),
    box('white', [0.5, 0.11, 0.02], [0, 0.62, 2.26]),
    carUnderside(),
  );
}

const BUS = { half: 1.27, floor: 0.42, height: 3, front: -6, rear: 6 };

function busRing(z, inset = 0) {
  const [half, low, high] = [BUS.half - inset, BUS.floor, BUS.height - inset];
  const right = [[half * 0.9, low], [half, low + 0.12], [half, 1.12], [half, 1.2], [half, 2.2], [half, 2.28], [half * 0.985, high - 0.3], [half * 0.88, high - 0.05]];
  const mirrored = [...right].reverse().map(([x, y]) => [-x, y]);
  return [[0, low], ...right, [0, high + 0.02], ...mirrored].map(([x, y]) => [x, y, z]);
}

const PANE = 1.42;
const POST = 0.1;

function busSurface([x, y, z]) {
  const along = z - (BUS.front + 0.7);
  const post = along < 0 || z > BUS.rear - 0.8 || along % (PANE + POST) > PANE;
  if (y < 0.5) return 'underbody';
  if (Math.abs(x) > BUS.half * 0.97 && y > 1.2 && y < 2.2 && !post) return 'glass';
  return y > 0.95 && y < 1.2 ? 'white' : 'bodywork';
}

/** City bus, 12 m long. */
function bus({ dents = 0.05, seed = 1 } = {}) {
  const stations = [BUS.front + 0.12];
  for (let z = BUS.front + 0.7; z < BUS.rear - 0.8; z += PANE + POST) stations.push(z, z + PANE / 2, z + PANE);
  stations.push(BUS.rear - 0.7, BUS.rear - 0.1);
  const rings = [busRing(BUS.front, 0.12), ...stations.map((z) => busRing(z)), busRing(BUS.rear, 0.1)];
  const lamps = [-1, 1].flatMap((side) => [
    box('headlight', [0.34, 0.16, 0.05], [side * 0.85, 0.78, BUS.front - 0.02]),
    box('taillight', [0.16, 0.36, 0.05], [side * 1.05, 1, BUS.rear + 0.02]),
    box('beacon', [0.16, 0.14, 0.06], [side * 1.05, 1.32, BUS.rear + 0.02]),
    box('beacon', [0.16, 0.14, 0.06], [side * 1.02, 2.66, BUS.front - 0.01]),
    box('beacon', [0.16, 0.14, 0.06], [side * 1.02, 2.66, BUS.rear + 0.01]),
  ]);
  return join(
    loft(rings, busSurface, { dents, seed }),
    roughen(box('glass', [2.2, 1.25, 0.05], [0, 1.8, BUS.front - 0.01]), 0.03, 0.5, seed),
    box('glass', [1.9, 0.8, 0.04], [0, 2.05, BUS.rear + 0.02]),
    box('blackPaint', [2.4, 0.3, 0.06], [0, 0.55, BUS.front - 0.02]),
    box('blackPaint', [2.4, 0.34, 0.06], [0, 0.55, BUS.rear + 0.03]),
    lamps,
    box('blackPaint', [1.1, 0.24, 1.9], [0, 3.1, -2.6]),
    box('white', [1.7, 0.26, 2.3], [0, 3.1, 2]),
    [-0.6, 4.6].map((z) => box('underbody', [0.75, 0.07, 0.75], [0, 3.05, z])),
    [-3.6, 2.9].flatMap((z) => [-1.16, 1.16].map((x) => wheel(x, 0.48, z, 0.48, 0.3))),
    [-3.6, 2.9].flatMap((z) => [-1.26, 1.26].map((x) => placed(arch(0, 0, 0.58), [x, 0.12, z]))),
    [-0.45, 0.45].map((x) => box('underbody', [0.1, 0.16, 11], [x, 0.36, 0])),
    [-3.6, 2.9].map((z) => box('rust', [2, 0.16, 0.18], [0, 0.42, z])),
    box('underbody', [1.6, 0.4, 1.6], [0, 0.34, 4.7]),
    box('rust', [0.55, 0.42, 1.4], [0.85, 0.32, -0.8]),
    bar('rust', [[-0.8, 0.3, 4.4], [-0.85, 0.24, 3.9], [-0.8, 0.28, 1.4]], 0.05),
  );
}

const rolled = (geometry, turn, x, y, pitch = 0) => placed(geometry, [x, y, 0], [pitch, 0, turn]);

export const createWrecks = () => ({
  carStalled: rolled(car({ dents: 0.045, seed: 3 }), 0.03, 0, 0),
  carOnRoof: rolled(car({ crush: 0.55, dents: 0.07, seed: 5 }), Math.PI, 0, 1.22, 0.05),
  carOnSide: rolled(car({ crush: 0.12, dents: 0.055, seed: 8 }), Math.PI / 2, 0.62, 0.88),
  carTipped: rolled(car({ crush: 0.4, dents: 0.07, seed: 12, lights: false }), Math.PI - 0.32, -0.16, 1.36, -0.04),
  busStanding: rolled(bus({ seed: 4 }), 0.035, 0, 0),
  busOnSide: rolled(bus({ dents: 0.07, seed: 9 }), Math.PI / 2, 1.55, 1.27),
});
