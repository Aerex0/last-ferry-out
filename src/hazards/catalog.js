/** Half width across, half length along and height in metres, in the obstacle's own frame. No tonnes: it gives way. */
const type = (madeOf, halfWidth, halfLength, height, tonnes, angleJitter, lanes = 1) => ({
  madeOf,
  halfWidth,
  halfLength,
  height,
  tonnes,
  heavy: tonnes > 0,
  angleJitter,
  lanes,
});

export const OBSTACLES = {
  barricade: type('plastic', 1.2, 0.45, 1.4, 0, 0.2),
  cones: type('plastic', 1.3, 1.3, 0.75, 0, 0.3),
  sign: type('plastic', 0.7, 0.5, 1.9, 0, 0.3),
  crates: type('wood', 1.1, 1.1, 1.7, 0, 0.5),
  poles: type('metal', 1.4, 1.5, 0.5, 0, 0.4),
  rubble: type('stone', 1.3, 1.1, 0.4, 0, 0.6),
  glassPile: type('glass', 1.2, 1.1, 0.35, 0, 0.6),

  car: type('metal', 0.95, 2.25, 1.45, 1.4, 0.25),
  bus: { ...type('metal', 1.3, 6, 2.8, 11, 0.05, 2), angle: 0.3 },
  jersey: type('stone', 1.5, 0.35, 0.85, 1.8, 0.12),
  slab: type('stone', 1.45, 1.2, 1.5, 3, 0.2),
  scaffold: type('metal', 3.2, 1.2, 2, 0.9, 0.08, 2),
  palm: type('wood', 3.4, 0.6, 0.9, 1.2, 0.08, 2),
  rock: type('stone', 1.4, 1.3, 1.6, 6, 0.3),
  chunk: type('stone', 1.35, 1.2, 1.4, 4, 0.3),
  girder: type('metal', 1.55, 0.6, 0.8, 1, 0.2),

  ramp: type('stone', 1.45, 3.25, 0.55, 0, 0),
};

/** Soft obstacles whose parts fly off as rigid pieces, with the mass of one piece in kg. */
export const LOOSE_MASS = { barricade: 35, cones: 5, sign: 20, crates: 45, poles: 12, rubble: 25 };

export const ZONE_TYPES = {
  downtown: {
    light: ['barricade', 'cones', 'sign', 'crates', 'rubble'],
    heavy: ['car', 'bus', 'jersey', 'slab', 'scaffold'],
  },
  tunnel: {
    light: ['barricade', 'cones', 'sign', 'rubble'],
    heavy: ['car', 'jersey', 'rock'],
  },
  boulevard: {
    light: ['barricade', 'cones', 'sign', 'crates', 'rubble'],
    heavy: ['car', 'jersey', 'slab', 'palm'],
  },
  harbor: {
    light: ['barricade', 'cones', 'crates', 'poles'],
    heavy: ['car', 'bus', 'jersey', 'scaffold'],
  },
};

/** Half extents across (x) and along (s) the road of a footprint turned by angle. */
export function footprint(name, angle, target = {}) {
  const { halfWidth, halfLength } = OBSTACLES[name];
  const sin = Math.abs(Math.sin(angle));
  const cos = Math.abs(Math.cos(angle));
  target.halfX = halfWidth * cos + halfLength * sin;
  target.halfS = halfLength * cos + halfWidth * sin;
  return target;
}
