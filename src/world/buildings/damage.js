/** Smooth 3D wobble in metres, so breaks never follow the floor grid. */
const wobble = (x, y, z, seed) =>
  0.9 * Math.sin(x * 0.83 + seed) * Math.cos(z * 0.71 + y * 0.29 + seed * 1.7) +
  0.55 * Math.sin(y * 1.35 + z * 1.1 + seed * 2.3) * Math.cos(x * 1.7 - y * 0.6) +
  0.32 * Math.sin(x * 3.1 + y * 2.7 + seed) * Math.sin(z * 3.3 - y * 1.9 + seed * 0.7);

/** Lowest value of `field` over the wall panel from a to b [x, z] between two heights, sampled coarsely. */
export function lowestOver(field, [ax, az], [bx, bz], y0, y1) {
  let least = Infinity;
  for (const t of [0, 0.5, 1]) for (const v of [0, 0.5, 1]) least = Math.min(least, field(ax + (bx - ax) * t, y0 + (y1 - y0) * v, az + (bz - az) * t));
  return least;
}

const BLOCK = 0.61;
/** Up to half a metre more or less per block, because masonry breaks along its joints. */
const joints = (x, y, z) => {
  const [a, b, c] = [x, y, z].map((value) => Math.floor(value / BLOCK));
  const chance = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return chance - Math.floor(chance) - 0.5;
};

/**
 * Signed distance to the damage: negative where the building is gone.
 * wounds: { at: [x, y, z], size: [x, y, z] } ellipsoids in metres.
 * shears: { at: [x, y, z], normal: [x, y, z] } planes; everything past them is sheared off.
 */
export function createDamageField({ wounds = [], shears = [], seed }) {
  return (x, y, z) => {
    let distance = Infinity;
    for (const { at, size } of wounds) {
      const reach = Math.hypot((x - at[0]) / size[0], (y - at[1]) / size[1], (z - at[2]) / size[2]);
      distance = Math.min(distance, (reach - 1) * Math.min(...size));
    }
    for (const { at, normal } of shears) {
      const length = Math.hypot(...normal);
      distance = Math.min(distance, -((x - at[0]) * normal[0] + (y - at[1]) * normal[1] + (z - at[2]) * normal[2]) / length);
    }
    return distance > 12 ? distance : distance + wobble(x, y, z, seed) * 0.8 + joints(x, y, z);
  };
}
