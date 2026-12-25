import { lerp, smoothstep, valueNoise } from '../core/math.js';

const hill = (value, middle, width) => Math.exp(-(((value - middle) / width) ** 2));
/** A sharp ridge of height 1 with straight sides. */
const ridge = (value, middle, width) => Math.max(0, 1 - Math.abs(value - middle) / width);
/** Sharp folds one after the other, from -1 to 1. */
const folds = (value) => 1 - 4 * Math.abs(value - Math.floor(value) - 0.5);

/**
 * Hit at the right front corner and in the right doors. The metal ahead of the wheels, and over them, is squeezed
 * together evenly, so that nothing passes through what lies behind it.
 */
export function crashed([x, y, z]) {
  const right = smoothstep(-0.8, 0.75, x);
  const start = lerp(-1.77, -1.15, smoothstep(0.62, 0.74, y));
  const hit = Math.max(0, (start - z) / (start + 2.27)) * (0.4 + 0.6 * right);
  const bonnet = smoothstep(0.7, 0.8, y) * smoothstep(0.92, 0.7, Math.abs(x));
  const buckled = ridge(z, -1.52 + 0.16 * x, 0.42) * bonnet * (0.5 + 0.5 * right);
  const crease = Math.min(1, hit * 1.6) * folds(z * 3.4 + x * 1.3 + y * 1.1);
  const doors = x > 0 ? hill(z, 0.05, 0.4) * hill(y, 0.62, 0.24) : 0;
  return [
    x + Math.sign(x) * 0.05 * ridge(z, -1.9, 0.2) * smoothstep(0.35, 0.8, Math.abs(x)) * right - 0.12 * doors * (1 + 0.3 * folds(y * 3.1 + z)),
    y + 0.15 * buckled - 0.06 * hit + 0.03 * crease,
    z + 0.38 * hit + 0.016 * crease,
  ];
}

/** The roof pressed in by the weight of the whole car. */
export function crushed([x, y, z]) {
  const above = Math.max(0, y - 0.95);
  const uneven = 0.45 + 0.07 * valueNoise(z * 1.7, 3) - 0.06 * x;
  const roof = smoothstep(0.32, 0.46, above);
  const pillars = smoothstep(0.02, 0.2, above) * (1 - roof);
  return [
    x * (1 + 0.06 * pillars) + 0.12 * above,
    y - above * uneven - 0.05 * roof * ridge(z, 0.15 + 0.3 * x, 0.35) + 0.014 * roof * folds(z * 2.3 + x * 1.7),
    z + 0.08 * above,
  ];
}

/** Sheet metal that has been red hot sags between its frames. */
export function sagged([x, y, z]) {
  const middle = 1 - Math.min(1, (x / 0.7) ** 2);
  const roof = smoothstep(1.25, 1.42, y) * middle * hill(z, 0.4, 0.5);
  const bonnet = smoothstep(0.7, 0.84, y) * smoothstep(1.02, 0.95, y) * middle * hill(z, -1.5, 0.42);
  return [x, y - 0.075 * roof - 0.05 * bonnet + 0.006 * valueNoise(z * 4 + x * 3, 5), z];
}
