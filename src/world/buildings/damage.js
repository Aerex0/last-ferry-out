/** Smooth 3D wobble in metres, so breaks never follow the floor grid. */
const wobble = (x, y, z, seed) =>
  0.9 * Math.sin(x * 0.83 + seed) * Math.cos(z * 0.71 + y * 0.29 + seed * 1.7) +
  0.55 * Math.sin(y * 1.35 + z * 1.1 + seed * 2.3) * Math.cos(x * 1.7 - y * 0.6) +
  0.32 * Math.sin(x * 3.1 + y * 2.7 + seed) * Math.sin(z * 3.3 - y * 1.9 + seed * 0.7);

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
    return distance > 12 ? distance : distance + wobble(x, y, z, seed);
  };
}
