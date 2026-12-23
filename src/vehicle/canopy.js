import { curve, loft } from './geometry.js';

export const CANOPY = { from: -0.86, to: 1.86 };
const STATIONS = 44;
const POINTS = 28;

const topAt = curve([
  [CANOPY.from, 0.63], [-0.5, 0.82], [-0.1, 1.0], [0.25, 1.08], [0.6, 1.085], [1.0, 1.03], [1.45, 0.94], [CANOPY.to, 0.85],
]);
const halfWidthAt = curve([
  [CANOPY.from, 0.42], [-0.5, 0.54], [0, 0.61], [0.4, 0.585], [0.9, 0.47], [1.4, 0.33], [CANOPY.to, 0.2],
]);
const baseAt = curve([[CANOPY.from, 0.58], [0, 0.62], [0.9, 0.7], [CANOPY.to, 0.76]]);

/** Point on the glasshouse; around runs 0 (right base) to 1 (left base), lift pushes it off the surface. */
export function onCanopy(z, around, lift = 0) {
  const angle = Math.PI * around;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const base = baseAt(z);
  return [
    (halfWidthAt(z) + lift) * Math.sign(cos) * Math.abs(cos) ** 0.8,
    base + (topAt(z) - base + lift) * sin ** 0.72,
    z,
  ];
}

/** uv: u from windscreen base to tail, v from 0 at the base to 1 at the roof centre; fullWrap runs v base to base. */
export function createCanopy({ lift = 0, fullWrap = false } = {}) {
  const rings = Array.from({ length: STATIONS + 1 }, (_, i) => {
    const z = CANOPY.from + ((CANOPY.to - CANOPY.from) * i) / STATIONS;
    return Array.from({ length: POINTS + 1 }, (_unused, j) => onCanopy(z, j / POINTS, lift));
  });
  return loft(rings, (i, j) => {
    const around = j / POINTS;
    return [i / STATIONS, fullWrap ? around : 1 - Math.abs(1 - around * 2)];
  });
}
