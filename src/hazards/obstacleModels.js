import { createRandom } from '../core/math.js';
import { blinking, part, tube } from './modelBuilder.js';
import { COLORS } from './palette.js';
import { busModels, carModels } from './vehicleModels.js';

const {
  concrete,
  darkConcrete,
  dust,
  black,
  steel,
  rust,
  white,
  orange,
  yellow,
  red,
  wood,
  darkWood,
  bark,
  leaf,
  dryLeaf,
  shard,
  amberGlow,
  paleGlow,
} = COLORS;

const between = (random, from, to) => from + random() * (to - from);

const rubblePieces = (random, count, spreadX, spreadZ, size, color = concrete) =>
  Array.from({ length: count }, () => {
    const scale = size * between(random, 0.5, 1.2);
    return part(
      'rock',
      color,
      [between(random, -spreadX, spreadX), scale * 0.28, between(random, -spreadZ, spreadZ)],
      [scale * between(random, 0.8, 1.4), scale * 0.75, scale],
      [random() * 0.6, random() * 6.3, random() * 0.6],
    );
  });

const rebar = (random, x, y, z) =>
  tube(
    rust,
    [x, y, z],
    [x + between(random, -0.5, 0.5), y + between(random, 0.2, 0.6), z + between(random, -0.4, 0.4)],
    0.025,
  );

const barricade = () => {
  const parts = [];
  for (const x of [-1.1, 1.1]) {
    parts.push(tube(white, [x, 0, 0.3], [x, 1.05, 0], 0.05), tube(white, [x, 0, -0.3], [x, 1.05, 0], 0.05));
  }
  for (const y of [0.55, 0.92]) {
    for (let i = 0; i < 7; i++) {
      parts.push(part('matte', i % 2 ? white : orange, [-1.2 + i * 0.4, y, 0.08], [0.4, 0.24, 0.09]));
    }
  }
  parts.push(blinking(part('glow', amberGlow, [-1.1, 1.15, 0], [0.2, 0.2, 0.14])));
  parts.push(blinking(part('glow', amberGlow, [1.1, 1.15, 0], [0.2, 0.2, 0.14])));
  return parts;
};

const cones = () =>
  [
    [-0.95, 0.5],
    [-0.1, -0.2],
    [0.9, 0.35],
    [0.45, -0.9],
    [-0.7, -0.85],
  ].map(([x, z]) => part('cone', [1, 1, 1], [x, 0, z], [0.8, 0.85, 0.8]));

const sign = () => [
  tube(steel, [0, 0, 0], [0, 1.6, 0], 0.05),
  part('matte', black, [0, 1.55, 0], [0.98, 0.98, 0.05], [0, 0, Math.PI / 4]),
  part('matte', yellow, [0, 1.55, 0.02], [0.88, 0.88, 0.05], [0, 0, Math.PI / 4]),
  part('matte', black, [0, 1.48, 0.06], [0.11, 0.42, 0.03]),
  part('matte', black, [-0.12, 1.7, 0.06], [0.11, 0.34, 0.03], [0, 0, -0.75]),
  part('matte', black, [0.12, 1.7, 0.06], [0.11, 0.34, 0.03], [0, 0, 0.75]),
  part('matte', black, [0, 0.06, 0], [0.7, 0.12, 0.5]),
];

const crate = (x, y, z, size, turn) => [
  part('matte', wood, [x, y, z], [size, size, size], [0, turn, 0]),
  part('matte', darkWood, [x, y, z], [size * 1.03, size * 0.14, size * 1.03], [0, turn, 0]),
  part('matte', darkWood, [x, y, z], [size * 0.14, size * 1.03, size * 1.03], [0, turn, 0]),
];

const crates = () => [
  ...crate(-0.55, 0.45, 0, 0.9, 0.2),
  ...crate(0.5, 0.45, 0.2, 0.9, -0.3),
  ...crate(0, 1.25, 0.05, 0.7, 0.55),
  ...crate(0.65, 0.3, -0.75, 0.6, 0.9),
];

const poles = () => {
  const random = createRandom(11);
  const parts = Array.from({ length: 9 }, () => {
    const x = between(random, -0.5, 0.5);
    const z = between(random, -0.9, 0.9);
    const turn = between(random, -0.6, 0.6);
    const reach = [Math.cos(turn) * 1.2, Math.sin(turn) * 1.2];
    const y = between(random, 0.08, 0.3);
    return tube(
      steel,
      [x - reach[0], y, z - reach[1]],
      [x + reach[0], y + random() * 0.4, z + reach[1]],
      0.07,
    );
  });
  parts.push(
    tube(yellow, [-1.1, 0, 0.3], [-0.6, 0.9, 0], 0.07),
    tube(yellow, [1.1, 0, -0.2], [0.5, 0.85, 0.2], 0.07),
  );
  return parts;
};

const rubble = () => rubblePieces(createRandom(3), 12, 1, 0.8, 0.55);

const glassPile = () => {
  const random = createRandom(17);
  return Array.from({ length: 26 }, (_, i) =>
    part(
      i % 9 === 0 ? 'glow' : 'glass',
      i % 9 === 0 ? [0.7, 1.3, 1.7] : shard,
      [between(random, -1.1, 1.1), between(random, 0.03, 0.25), between(random, -1, 1)],
      [between(random, 0.15, 0.55), 0.03, between(random, 0.08, 0.3)],
      [between(random, -0.6, 0.6), random() * 6.3, between(random, -0.6, 0.6)],
    ),
  );
};

const jerseyBarriers = () => {
  const parts = [];
  for (const [x, turn] of [
    [-0.76, 0.07],
    [0.76, -0.1],
  ]) {
    parts.push(
      part('jersey', concrete, [x, 0, 0], [1.46, 1, 1], [0, turn, 0]),
      part('matte', orange, [x, 0.8, 0.14], [1.2, 0.2, 0.03], [0, turn, 0]),
      part('glow', amberGlow, [x, 0.8, 0.165], [0.18, 0.1, 0.02], [0, turn, 0]),
    );
  }
  parts.push(blinking(part('glow', amberGlow, [0, 1.15, 0], [0.22, 0.2, 0.18])));
  return parts;
};

const slab = (seed) => {
  const random = createRandom(seed);
  const parts = [
    part('slab', concrete, [0, 0.85, 0], [2.8, 0.34, 2.3], [0.62, 0.1, between(random, -0.18, 0.18)]),
    part('slab', darkConcrete, [0.5, 0.3, -0.6], [1.6, 0.5, 1.1], [0, 0.5, 0.1]),
    ...rubblePieces(random, 7, 1.3, 1, 0.6),
  ];
  for (let i = 0; i < 6; i++) parts.push(rebar(random, -1.2 + i * 0.48, 1.4, -0.85));
  return parts;
};

const scaffold = () => {
  const parts = [];
  const xs = [-3.1, -1.05, 1.05, 3.1];
  xs.forEach((x, i) => {
    const lean = i % 2 ? 0.35 : -0.15;
    const top = 2.15 - i * 0.22;
    parts.push(
      tube(steel, [x, 0, 0.7], [x + lean, top, 0.3], 0.08),
      tube(steel, [x, 0, -0.7], [x + lean, top, -0.3], 0.08),
      tube(steel, [x + lean, top, 0.3], [x + lean, top, -0.3], 0.06),
    );
    if (i > 0) {
      parts.push(
        tube(steel, [xs[i - 1], 0.2, 0.7], [x + lean, top, 0.35], 0.055),
        tube(yellow, [xs[i - 1], 1.1, 0.55], [x, 0.9, 0.55], 0.08),
      );
    }
  });
  for (let i = 0; i < 4; i++) {
    parts.push(
      part(
        'matte',
        wood,
        [-2.3 + i * 1.55, 1.35 - i * 0.16, 0.1 * i],
        [1.8, 0.1, 0.8],
        [0.25, 0.1 * i, -0.2],
      ),
    );
    parts.push(
      part('matte', i % 2 ? white : orange, [-2.3 + i * 1.55, 0.55, 0.72], [1.5, 0.3, 0.05], [0, 0, -0.08]),
    );
  }
  parts.push(blinking(part('glow', amberGlow, [-3.1, 2.25, 0.3], [0.25, 0.22, 0.18])));
  parts.push(blinking(part('glow', amberGlow, [1.4, 1.8, 0.4], [0.25, 0.22, 0.18])));
  parts.push(...rubblePieces(createRandom(23), 8, 3, 0.8, 0.4));
  return parts;
};

const palm = () => {
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const thickness = 0.82 - i * 0.07;
    parts.push(
      part(
        'trunk',
        bark,
        [-2.6 + i * 1.05, 0.42 + i * 0.03, Math.sin(i) * 0.08],
        [1.1, thickness, thickness],
        [0, Math.sin(i * 2) * 0.07, 0.03],
      ),
    );
  }
  parts.push(part('rock', dust, [-3.15, 0.4, 0], [0.8, 0.9, 1]));
  const random = createRandom(31);
  for (let i = 0; i < 16; i++) {
    const spin = (i / 16) * Math.PI * 2;
    parts.push(
      part(
        'frond',
        i % 4 === 0 ? dryLeaf : leaf,
        [2.35, between(random, 0.35, 0.9), 0],
        [between(random, 1.1, 1.5), 1, 0.65],
        [0, spin, between(random, -0.15, 0.45)],
      ),
    );
  }
  return parts;
};

const rock = (seed) => {
  const random = createRandom(seed);
  return [
    part('rock', concrete, [0, 0.75, 0], [2.4, 1.9, 2], [0.3, random() * 6, 0.2]),
    part('rock', darkConcrete, [0.85, 0.4, 0.5], [1.2, 1, 1.1], [0.5, random() * 6, 0]),
    part('rock', darkConcrete, [-0.9, 0.3, -0.4], [1, 0.8, 1.3], [0, random() * 6, 0.4]),
    ...rubblePieces(random, 8, 1.3, 1.2, 0.45),
    rebar(random, 0.2, 1.5, 0),
    rebar(random, -0.4, 1.4, 0.3),
  ];
};

const chunk = (seed) => {
  const random = createRandom(seed);
  return [
    part('rock', concrete, [-0.25, 0.7, 0], [1.9, 1.7, 1.7], [0.2, random() * 6, 0.3]),
    part('slab', concrete, [0.45, 0.65, 0.2], [1.6, 0.35, 1.8], [0.25, 0.4, 0.75]),
    part('glass', shard, [0.75, 0.95, 0.4], [0.7, 0.55, 0.05], [0.3, 0.4, 0.75]),
    ...rubblePieces(random, 6, 1.1, 1.1, 0.45),
    rebar(random, -0.3, 1.3, 0.2),
    rebar(random, 0.6, 1, -0.3),
    rebar(random, -0.8, 1, 0),
  ];
};

const girder = () => [
  part('paint', rust, [0, 0.72, 0], [3.1, 0.12, 0.55], [0, 0.06, 0.09]),
  part('paint', rust, [0, 0.46, 0], [3.1, 0.46, 0.14], [0, 0.06, 0.09]),
  part('paint', rust, [0, 0.2, 0], [3.1, 0.12, 0.55], [0, 0.06, 0.09]),
  part('slab', concrete, [-1.1, 0.35, 0.1], [0.9, 0.7, 0.9], [0.1, 0.4, 0.2]),
  ...rubblePieces(createRandom(41), 6, 1.3, 0.5, 0.35),
];

const ramp = () => {
  const pitch = Math.atan(1.1 / 6);
  const parts = [part('concrete', concrete, [0, 0.47, 0], [2.8, 0.18, 6.1], [pitch, 0, 0])];
  for (const z of [1.7, 0.2, -1.3]) {
    const y = 0.58 - z * (1.1 / 6);
    for (const side of [-1, 1]) {
      parts.push(part('glow', paleGlow, [side * 0.45, y, z], [1.15, 0.03, 0.28], [pitch, side * -0.6, 0]));
    }
  }
  for (const x of [-1.38, 1.38])
    parts.push(part('glow', paleGlow, [x, 0.57, 0], [0.08, 0.04, 6], [pitch, 0, 0]));
  parts.push(
    part('rock', darkConcrete, [-0.8, 0.3, -2.3], [1.1, 0.8, 1]),
    part('rock', darkConcrete, [0.8, 0.3, -2.4], [1.2, 0.85, 1]),
    part('matte', red, [0, 0.08, 3.05], [2.8, 0.06, 0.15]),
  );
  return parts;
};

/** type name -> list of variants, each a list of parts. */
export const createModels = () => ({
  barricade: [barricade()],
  cones: [cones()],
  sign: [sign()],
  crates: [crates()],
  poles: [poles()],
  rubble: [rubble()],
  glassPile: [glassPile()],
  car: carModels(),
  bus: busModels(),
  jersey: [jerseyBarriers()],
  slab: [slab(2), slab(9)],
  scaffold: [scaffold()],
  palm: [palm()],
  rock: [rock(4), rock(13)],
  chunk: [chunk(6), chunk(21)],
  girder: [girder()],
  ramp: [ramp()],
});
