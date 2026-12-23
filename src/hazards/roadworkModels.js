import * as THREE from 'three';
import { createRandom } from '../core/math.js';
import { bar, box, join, made, placed, profile } from './shapes.js';

/** Slanted orange and white stripes on both sides of a board lying along x. */
function stripedBoard(length, height, y, z, dark = 'orange') {
  const count = Math.round(length / 0.2);
  const step = length / count;
  const slant = height / 2;
  return Array.from({ length: count }, (_, i) => {
    const left = -length / 2 + i * step;
    const edge = (x) => Math.max(-length / 2, Math.min(length / 2, x));
    const outline = [[edge(left - slant), y], [edge(left + step - slant), y], [edge(left + step + slant), y + height], [edge(left + slant), y + height]];
    const shape = new THREE.Shape(outline.map(([x, up]) => new THREE.Vector2(x, up)));
    const board = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: false }).translate(0, 0, z - 0.011);
    return made(board, i % 2 ? 'white' : dark);
  });
}

const beacon = (x, y, z) => [
  box('blackPaint', [0.13, 0.1, 0.09], [x, y + 0.05, z]),
  placed(made(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 14), 'beacon'), [x, y + 0.17, z], [Math.PI / 2]),
];

const sandbag = (x, z, turn) => {
  const bag = new THREE.SphereGeometry(0.5, 9, 6).scale(0.55, 0.2, 0.32);
  return placed(made(bag, 'plaster'), [x, 0.09, z], [0, turn, 0.05]);
};

const barricade = () =>
  join(
    [-0.95, 0.95].map((x) => [
      box('steel', [0.045, 1.4, 0.045], [x, 0.72, 0]),
      box('steel', [0.05, 0.05, 0.85], [x, 0.03, 0]),
      sandbag(x, 0.27, x),
      sandbag(x + 0.02, -0.26, -x),
      beacon(x, 1.4, 0),
    ]),
    [0.42, 0.78, 1.14].map((y) => stripedBoard(2.4, 0.22, y, 0.04)),
  );

const CONE_HEIGHT = 0.72;

function cone() {
  const points = [[0.15, 0.03], [0.138, 0.1], [0.115, 0.24], [0.1, 0.33], [0.078, 0.46], [0.067, 0.53], [0.05, 0.63], [0.03, CONE_HEIGHT], [0.001, CONE_HEIGHT]];
  const body = new THREE.LatheGeometry(points.map(([radius, y]) => new THREE.Vector2(radius, y)), 14);
  const collar = ([, y]) => (y > 0.24 && y < 0.33) || (y > 0.46 && y < 0.53);
  return join(made(body, (centre) => (collar(centre) ? 'white' : 'orange')), box('rubber', [0.36, 0.035, 0.36], [0, 0.0175, 0]));
}

const flat = (surface, outline, y, z) =>
  made(new THREE.ShapeGeometry(new THREE.Shape(outline.map(([x, up]) => new THREE.Vector2(x, up)))).translate(0, y, z), surface);

function warningSign() {
  const diamond = (half) => [[0, -half], [half, 0], [0, half], [-half, 0]];
  const arrow = [[-0.06, -0.3], [0.06, -0.3], [0.06, 0.05], [0.19, 0.05], [0, 0.3], [-0.19, 0.05], [-0.06, 0.05]];
  const centre = 1.2;
  return join(
    placed(profile('steel', diamond(0.68), 0.006), [0, centre, 0], [0, Math.PI / 2, 0]),
    flat('blackPaint', diamond(0.67), centre, 0.006),
    flat('yellow', diamond(0.63), centre, 0.009),
    flat('blackPaint', arrow, centre, 0.012),
    bar('steel', [[0, 0.32, -0.03], [0, 1.8, -0.03]], 0.018),
    [[-0.55, 0.4], [0.55, 0.4], [-0.55, -0.45], [0.55, -0.45]].map(([x, z]) => bar('steel', [[0, 0.36, -0.03], [x, 0.02, z]], 0.014)),
  );
}

/** Slatted shipping crate, one metre on each side. */
function crate() {
  const boards = [];
  const board = (size, at, i) => boards.push(box(i % 3 ? 'wood' : 'agedWood', size, at));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const across = -0.42 + i * 0.168;
      board([0.155, 0.96, 0.02], [across, 0.5, side * 0.47], i);
      board([0.02, 0.96, 0.155], [side * 0.47, 0.5, across], i + 1);
    }
    for (const y of [0.1, 0.9]) {
      board([1, 0.11, 0.025], [0, y, side * 0.492], 1);
      board([0.025, 0.11, 1], [side * 0.492, y, 0], 2);
    }
    boards.push(box('agedWood', [0.1, 1.1, 0.024], [0, 0.5, side * 0.49], [0, 0, side * 0.78]));
  }
  for (let i = 0; i < 6; i++) board([0.96, 0.02, 0.155], [0, 0.985, -0.42 + i * 0.168], i);
  return join(boards, box('cavity', [0.9, 0.9, 0.9], [0, 0.47, 0]));
}

/** Precast barrier: 3 m long, 0.61 m wide and 0.81 m high. */
const BARRIER = [[-0.305, 0], [0.305, 0], [0.305, 0.075], [0.125, 0.33], [0.075, 0.81], [-0.075, 0.81], [-0.125, 0.33], [-0.305, 0.075]];

const barrierLength = (length, x = 0, turn = [0, 0, 0]) => placed(profile('concrete', BARRIER, length, 0.012), [x, 0, 0], turn);

const barrierFittings = () => [
  [-0.8, 0.8].map((x) => box('cavity', [0.42, 0.075, 0.625], [x, 0.0375, 0])),
  [-1.05, 0, 1.05].map((x) => box('reflector', [0.1, 0.06, 0.02], [x, 0.7, 0.095], [-0.1, 0, 0])),
  [-1, 1].map((side) => bar('rust', [[side * 1.48, 0.2, 0], [side * 1.6, 0.25, 0], [side * 1.6, 0.42, 0], [side * 1.48, 0.47, 0]], 0.011)),
];

function wholeBarrier(torn) {
  return join(barrierLength(2.96), barrierFittings(), beacon(0, 0.81, 0), torn);
}

function snappedBarrier(torn) {
  return join(
    barrierLength(1.4, -0.78, [0.05, 0.12, 0.05]),
    barrierLength(1.35, 0.8, [-0.04, -0.2, -0.03]),
    [-0.12, 0, 0.1].map((z) => bar('rust', [[-0.2, 0.5 + z, z], [0.02, 0.62, z * 1.5], [0.24, 0.45 - z, z]], 0.012)),
    beacon(-1, 0.84, -0.12),
    beacon(1, 0.8, 0.2),
    torn,
  );
}

const TUBE = 0.0242;

/** Collapsed scaffolding across two lanes: 48 mm tube, 225 mm boards, a striped board still lit. */
function scaffold(torn) {
  const random = createRandom(23);
  const between = (from, to) => from + random() * (to - from);
  const frames = [-3, -1.5, 0.1, 1.6, 3].map((x, i) => {
    const lean = between(-0.5, 0.5);
    const top = 1.95 - i * 0.18;
    return [
      bar('steel', [[x, 0, 0.75], [x + lean * 0.4, top * 0.5, 0.7], [x + lean, top, 0.45]], TUBE),
      bar('steel', [[x + 0.1, 0, -0.75], [x + lean * 0.5, top * 0.5, -0.7], [x + lean, top, -0.55]], TUBE),
      [0.25, 0.6, 0.95].map((level) => bar('steel', [[x + lean * level, top * level, 0.75 - 0.3 * level], [x + lean * level, top * level, -0.75 + 0.2 * level]], TUBE)),
      i > 0 && bar('steel', [[x - 1.5, 0.15, 0.78], [x + lean, top, 0.5]], TUBE),
      i > 0 && bar(i % 2 ? 'yellow' : 'steel', [[x - 1.6, 1.15 - i * 0.1, 0.62], [x + 0.2, 1 - i * 0.12, 0.66]], TUBE),
      i > 0 && bar('steel', [[x - 1.5, 1.5 - i * 0.15, -0.6], [x, 1.3 - i * 0.12, -0.6]], TUBE),
    ].filter(Boolean);
  });
  const boards = Array.from({ length: 9 }, (_, i) =>
    box(i % 3 ? 'wood' : 'agedWood', [between(1.6, 2.4), 0.038, 0.225], [between(-2.4, 2.4), between(0.1, 1.25), between(-0.5, 0.6)], [between(-0.3, 0.3), between(-0.3, 0.3), between(-0.45, 0.45)]),
  );
  return join(
    frames,
    boards,
    box('agedWood', [2.4, 0.018, 1.2], [-1.4, 0.55, 0.35], [1.05, 0.1, 0.12]),
    placed(join(stripedBoard(2.4, 0.22, 0, 0)), [-1.6, 0.62, 0.95], [-0.12, 0.05, -0.06]),
    placed(join(stripedBoard(2.4, 0.22, 0, 0)), [1.5, 0.45, 0.98], [-0.1, -0.06, 0.1]),
    beacon(-2.7, 0.95, 0.92),
    beacon(2.6, 0.78, 0.94),
    torn,
  );
}

export const createRoadwork = (torn) => ({
  barricade: barricade(),
  cone: cone(),
  sign: warningSign(),
  crate: crate(),
  tube: bar('steel', [[-0.5, 0, 0], [0.5, 0, 0]], 1, 8),
  jersey0: wholeBarrier(torn.corner),
  jersey1: snappedBarrier(torn.crumbs),
  scaffold: scaffold(torn.spill),
});
