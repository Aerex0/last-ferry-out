/** Obstacle footprints in their own frame: half width across, half length along, height in metres. */
const type = (halfWidth, halfLength, height, heavy, angleJitter, lanes = 1) => ({
  halfWidth,
  halfLength,
  height,
  heavy,
  angleJitter,
  lanes,
});

export const OBSTACLES = {
  barricade: type(1.4, 0.4, 1.1, false, 0.2),
  cones: type(1.3, 1.3, 0.8, false, 0.3),
  sign: type(0.7, 0.4, 2, false, 0.3),
  crates: type(1.1, 1.1, 1.5, false, 0.5),
  poles: type(1.4, 1.5, 0.8, false, 0.4),
  rubble: type(1.3, 1.1, 0.5, false, 0.6),
  glassPile: type(1.2, 1.1, 0.4, false, 0.6),

  car: type(1, 2.3, 1.5, true, 0.25),
  bus: { ...type(1.45, 4.75, 2.6, true, 0.06, 2), angle: 0.5 },
  jersey: type(1.5, 0.45, 1.05, true, 0.12),
  slab: type(1.45, 1.1, 1.7, true, 0.2),
  scaffold: type(3.2, 1.2, 2.2, true, 0.08, 2),
  palm: type(3.4, 0.7, 1, true, 0.08, 2),
  rock: type(1.45, 1.3, 1.7, true, 0.3),
  chunk: type(1.3, 1.3, 1.6, true, 0.3),
  girder: type(1.55, 0.6, 0.9, true, 0.2),

  ramp: type(1.4, 3, 1.1, false, 0),
};

/** Soft obstacles that break into rigid pieces: how many model parts make one piece, and its mass in kg. */
export const LOOSE_PIECES = {
  barricade: { partsPerPiece: Infinity, mass: 35 },
  cones: { partsPerPiece: 1, mass: 4 },
  sign: { partsPerPiece: Infinity, mass: 20 },
  crates: { partsPerPiece: 3, mass: 30 },
  poles: { partsPerPiece: 1, mass: 12 },
  rubble: { partsPerPiece: 1, mass: 15 },
};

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
  const cos = Math.cos(angle);
  target.halfX = halfWidth * cos + halfLength * sin;
  target.halfS = halfLength * cos + halfWidth * sin;
  return target;
}
