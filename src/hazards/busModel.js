import { bar, box, face, join, roughen, sheet } from './shapes.js';

const flip = (row) => [...row].reverse().map(([x, y, z]) => [-x, y, z]);
/** Rows that end in the middle of the bus, carried on over its other side. */
const across = (rows) => rows.map((row) => [...row, ...flip(row).slice(1)]);

const BUS = { half: 1.27, floor: 0.42, height: 3, front: -6, rear: 6 };
const PANE = 1.42;
const POST = 0.1;
const BUS_LAMPS = [
  ['headlight', [0.34, 0.16, 0.05], 0.85, 0.78, BUS.front - 0.02],
  ['taillight', [0.16, 0.36, 0.05], 1.05, 1, BUS.rear + 0.02],
  ['beacon', [0.16, 0.14, 0.06], 1.05, 1.32, BUS.rear + 0.02],
  ['beacon', [0.16, 0.14, 0.06], 1.02, 2.66, BUS.front - 0.01],
  ['beacon', [0.16, 0.14, 0.06], 1.02, 2.66, BUS.rear + 0.01],
];

function busRing(z, inset = 0) {
  const [half, low, high] = [BUS.half - inset, BUS.floor, BUS.height - inset];
  return [[0, low], [half * 0.9, low], [half, low + 0.12], [half, 1.12], [half, 1.2], [half, 2.2], [half, 2.28], [half * 0.985, high - 0.3], [half * 0.88, high - 0.05], [0, high + 0.02]].map(([x, y]) => [x, y, z]);
}

function busSurface([x, y, z]) {
  const along = z - (BUS.front + 0.7);
  const post = along < 0 || z > BUS.rear - 0.8 || along % (PANE + POST) > PANE;
  if (y < 0.5) return 'underbody';
  if (Math.abs(x) > BUS.half * 0.97 && y > 1.2 && y < 2.2 && !post) return 'glass';
  return y > 0.95 && y < 1.2 ? 'white' : 'bodywork';
}

/** City bus, 12 m long. */
export function buildBus({ dents = 0.05, seed = 1 } = {}) {
  const places = [BUS.front + 0.12];
  for (let z = BUS.front + 0.7; z < BUS.rear - 0.8; z += PANE + POST) places.push(z, z + PANE / 2, z + PANE);
  places.push(BUS.rear - 0.7, BUS.rear - 0.1);
  const rows = across([busRing(BUS.front, 0.12), ...places.map((z) => busRing(z)), busRing(BUS.rear, 0.1)]);
  return join(
    sheet(busSurface, rows, { dents, seed }),
    face('bodywork', [...rows[0]].reverse()),
    face('bodywork', rows.at(-1)),
    roughen(box('glass', [2.2, 1.25, 0.05], [0, 1.8, BUS.front - 0.01]), 0.03, 0.5, seed),
    box('glass', [1.9, 0.8, 0.04], [0, 2.05, BUS.rear + 0.02]),
    box('blackPaint', [2.4, 0.3, 0.06], [0, 0.55, BUS.front - 0.02]),
    box('blackPaint', [2.4, 0.34, 0.06], [0, 0.55, BUS.rear + 0.03]),
    BUS_LAMPS.flatMap(([surface, size, x, y, z]) => [-1, 1].map((side) => box(surface, size, [side * x, y, z]))),
    box('blackPaint', [1.1, 0.24, 1.9], [0, 3.1, -2.6]),
    box('white', [1.7, 0.26, 2.3], [0, 3.1, 2]),
    [-0.6, 4.6].map((z) => box('underbody', [0.75, 0.07, 0.75], [0, 3.05, z])),
    [-0.45, 0.45].map((x) => box('underbody', [0.1, 0.16, 11], [x, 0.36, 0])),
    [-3.6, 2.9].map((z) => box('rust', [2, 0.16, 0.18], [0, 0.42, z])),
    box('underbody', [1.6, 0.4, 1.6], [0, 0.34, 4.7]),
    box('rust', [0.55, 0.42, 1.4], [0.85, 0.32, -0.8]),
    bar('rust', [[-0.8, 0.3, 4.4], [-0.85, 0.24, 3.9], [-0.8, 0.28, 1.4]], 0.05),
  );
}
