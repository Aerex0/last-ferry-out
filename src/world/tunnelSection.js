import * as THREE from 'three';
import { ROAD } from '../config.js';

const WALL = ROAD.tunnelWall;
const VAULT = [[WALL, 4.2], [8.95, 5.05], [8.25, 5.85], [7.1, 6.5], [5.5, 6.98], [3.7, 7.24], [1.9, 7.37], [0, 7.4]];
const VAULT_STEPS = 28;

const mirrored = ([x, y]) => [-x, y];
const vault = new THREE.SplineCurve(
  [...VAULT.map(mirrored), ...VAULT.slice(0, -1).reverse()].map(([x, y]) => new THREE.Vector2(x, y)),
).getPoints(VAULT_STEPS).map(({ x, y }) => [x, y]);

/** Tunnel outline [x, y]: up the left wall, over the vault and down the right wall. */
export const SECTION = [[-WALL, 0], ...vault, [WALL, 0]];

const reach = vault.reduce((sums, [x, y], i) => [...sums, i ? sums[i - 1] + Math.hypot(x - vault[i - 1][0], y - vault[i - 1][1]) : 0], []);
/** Metres from the top of the left wall over the vault to the top of the right one. */
export const VAULT_LENGTH = reach.at(-1);

/** The place so many metres along the vault, and which way leads out of the tunnel there. */
export function alongVault(metres) {
  const at = Math.min(VAULT_LENGTH, Math.max(0, metres));
  const next = Math.max(1, reach.findIndex((sum) => sum >= at));
  const [[x0, y0], [x1, y1]] = [vault[next - 1], vault[next]];
  const length = reach[next] - reach[next - 1];
  const share = (at - reach[next - 1]) / length;
  return { x: x0 + (x1 - x0) * share, y: y0 + (y1 - y0) * share, outward: [(y0 - y1) / length, (x1 - x0) / length] };
}

/** Height of the vault at x and how it leans there, in radians. */
export function vaultAt(x) {
  const next = Math.max(1, vault.findIndex(([along]) => along >= x));
  const [[x0, y0], [x1, y1]] = [vault[next - 1], vault[next]];
  return { y: y0 + ((y1 - y0) * (x - x0)) / (x1 - x0), lean: Math.atan2(y1 - y0, x1 - x0) };
}

/** Two rows of fluorescent tubes under the vault, in metres; the shaders light the tunnel from them. */
export const TUBES = { x: 5.4, y: 6.82, length: 3.6, spacing: 8 };
export const TUBE_LIGHT = [0.89, 1, 0.91];
/** The red emergency lamps on the walls, above the road. */
export const LAMP_HEIGHT = 2.75;
