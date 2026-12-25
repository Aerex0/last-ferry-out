import { LAP_LENGTH } from '../route.js';

/**
 * Fronts that come down while the player approaches, by the lap position where the building begins. The torn corner is the near one.
 * They leave quiet stretches between them and keep clear of the great moments, see momentPlan.js.
 * `s` lies just past the middle of a 60 m chunk: room for a neighbour, a side street and the building itself.
 */
export const BURSTS = [
  { s: 331, side: -1, building: 'notchedFlats' },
  { s: 511, side: 1, building: 'brickCourt' },
  { s: 811, side: -1, building: 'cornerOffice' },
  { s: 991, side: 1, building: 'seafrontHotel' },
  { s: 1171, side: -1, building: 'notchedFlats' },
  { s: 3151, side: 1, building: 'seafrontHotel' },
  { s: 3391, side: 1, building: 'brickCourt' },
  { s: 3931, side: 1, building: 'seafrontHotel' },
  { s: 4231, side: 1, building: 'bowFront' },
  { s: 4591, side: 1, building: 'seafrontHotel' },
  { s: 5071, side: 1, building: 'warehouse' },
  { s: 5311, side: 1, building: 'brickCourt' },
  { s: 5671, side: 1, building: 'factory' },
];

/** The planned burst on this side of the road that begins between two distances, in the caller's s, or null. */
export function burstBetween(from, to, side) {
  const lap = Math.floor(from / LAP_LENGTH) * LAP_LENGTH;
  const planned = BURSTS.find((burst) => burst.side === side && lap + burst.s >= from && lap + burst.s < to);
  return planned ? { ...planned, s: lap + planned.s } : null;
}
