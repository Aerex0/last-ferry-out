import { lerp, smoothstep } from '../core/math.js';

const lattice = (x, z) => {
  const value = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Smooth noise over a plane from 0 to 1 with features about one unit wide. */
export function noise(x, z) {
  const [column, row] = [Math.floor(x), Math.floor(z)];
  const [u, v] = [smoothstep(0, 1, x - column), smoothstep(0, 1, z - row)];
  return lerp(lerp(lattice(column, row), lattice(column + 1, row), u), lerp(lattice(column, row + 1), lattice(column + 1, row + 1), u), v);
}
