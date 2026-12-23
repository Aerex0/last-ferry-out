import { LAP_LENGTH } from '../route.js';

/**
 * Unique structures seen from far away. s is the lap position, x metres right of the road,
 * roll tips toward +x when negative. `reach` is how far ahead it starts to be drawn.
 */
export const LANDMARKS = [
  { name: 'crownTower', s: 1080, x: -74, yaw: 0.25, roll: -0.15, scale: 1.25, reach: 860 },
  { name: 'bentCrane', s: 1480, x: 40, yaw: 0.5, scale: 1, reach: 700 },
  { name: 'bridgeTower', s: 4020, x: -175, yaw: 0.35, roll: 0.05, scale: 1, reach: 860 },
  { name: 'ferrisWheel', s: 5560, x: -120, yaw: 0.75, roll: 0.17, scale: 1, reach: 860 },
];

/** Stretches of building line kept free, by lap position: [from, to, side]. */
const CLEARINGS = [
  [660, 712, 1],
  [1462, 1500, 1],
  [6020, 6120, -1],
];

const lapPosition = (s) => ((s % LAP_LENGTH) + LAP_LENGTH) % LAP_LENGTH;

/** End of the clearing that overlaps [from, to] on this side, in the caller's s, or null. */
export function clearingEnd(from, to, side) {
  const start = lapPosition(from);
  for (const [clearFrom, clearTo, clearSide] of CLEARINGS) {
    if (clearSide === side && start < clearTo && start + (to - from) > clearFrom) return from + clearTo - start;
  }
  return null;
}

/** The occurrence of a lap position that is closest to s. */
export const nearestOccurrence = (lapS, s) => Math.max(0, Math.round((s - lapS) / LAP_LENGTH)) * LAP_LENGTH + lapS;
