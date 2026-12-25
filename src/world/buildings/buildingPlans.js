import { FLOOR } from './surface.js';

const at = (floor) => floor * FLOOR;

/**
 * Every building shape in the city. Lengths are metres, heights use floors through `at`.
 * -x faces the street, -z is the end the player meets first on the right-hand side.
 */
export const STREET_BUILDINGS = {
  /** Narrow old houses of the market street: a shop, flats above it and a tiled roof. */
  house: {
    style: 'stone', seed: 131, shops: true, balconies: 4, attached: true,
    tiers: [{ plan: 'block', depth: 11, width: 9.6, floors: 4, roof: [{ kind: 'eavesRoof', at: [0, 0], depth: 11, width: 9.6, rise: 3.8 }] }],
    wounds: [{ at: [-6, at(4), 5.4], size: [3.6, 3.4, 2.8] }],
  },
  gableHouse: {
    style: 'brick', seed: 149, shops: true, attached: true,
    tiers: [{ plan: 'block', depth: 12, width: 9.6, floors: 3, roof: [{ kind: 'gableRoof', at: [0, 0], depth: 12, width: 9.6, rise: 5 }] }],
    wounds: [],
  },
  cornerOffice: {
    style: 'glass', seed: 11, shops: true,
    tiers: [
      { plan: 'block', depth: 15, width: 21, radius: 5, steps: 4, floors: 12, roof: [{ kind: 'plant', at: [4, -6] }] },
      { plan: 'round', depth: 9, width: 9, floors: 3, x: 1, z: 4, roof: [{ kind: 'antenna', at: [1, 4] }] },
    ],
    wounds: [{ at: [-7, at(7.5), -9], size: [7, 9, 7.5] }, { at: [-8, at(3), 6], size: [3.4, 4, 4.2] }],
  },
  steppedStone: {
    style: 'stone', seed: 23, shops: true,
    tiers: [
      { plan: 'block', depth: 15, width: 20, radius: 2.6, steps: 1, floors: 8, roof: [{ kind: 'plant', at: [5, -7] }] },
      { plan: 'block', depth: 11.5, width: 14, radius: 2, steps: 1, floors: 4, x: 0.8 },
      { plan: 'octagon', depth: 8, width: 9, floors: 3, x: 0.8, roof: [{ kind: 'dome', at: [0.8, 0] }] },
    ],
    wounds: [{ at: [-8, at(9.5), 8], size: [8, 10, 7] }, { at: [-8, at(2.6), -7], size: [3, 4, 4] }],
  },
  balconySlab: {
    style: 'ribbon', seed: 37, shops: true, balconies: 3,
    tiers: [{ plan: 'ell', depth: 17, width: 22, radius: 1.4, steps: 1, floors: 10, roof: [{ kind: 'waterTank', at: [4, 7] }, { kind: 'antenna', at: [-4, 4] }] }],
    wounds: [{ at: [-9, at(5.5), 1], size: [5.5, 6.5, 6] }],
    shears: [{ at: [-8, at(8.6), -9], normal: [-0.35, 1, -0.75] }],
  },
  brickCourt: {
    style: 'brick', seed: 41, shops: true, fireEscape: 1, balconies: 5,
    tiers: [{ plan: 'court', depth: 16, width: 23, floors: 7, roof: [{ kind: 'waterTank', at: [3, -7] }, { kind: 'plant', at: [4, 6] }] }],
    wounds: [{ at: [-9, at(6), 9], size: [8, 8.5, 6.5] }],
  },
  bowFront: {
    style: 'stone', seed: 53, shops: true, balconies: 4,
    tiers: [
      { plan: 'bow', depth: 13, width: 19, floors: 8, roof: [{ kind: 'plant', at: [3, 4] }] },
      { plan: 'block', depth: 8, width: 13, radius: 2, steps: 3, floors: 2, x: 1.5, roof: [{ kind: 'waterTank', at: [2, -2] }] },
    ],
    wounds: [{ at: [-9, at(5), -2], size: [6, 7.5, 5.5] }, { at: [-6, at(10), 7], size: [6, 6, 5] }],
  },
  shearedTower: {
    style: 'glass', seed: 67, shops: true,
    tiers: [
      { plan: 'block', depth: 17, width: 19, radius: 3, steps: 1, floors: 4 },
      { plan: 'octagon', depth: 14, width: 15, floors: 17, x: 0.6 },
    ],
    wounds: [{ at: [-7, at(9), 6], size: [4.5, 7, 4.5] }],
    shears: [{ at: [0, at(17.5), 0], normal: [-0.75, 1, -0.55] }],
  },
  notchedFlats: {
    style: 'brick', seed: 71, shops: true, fireEscape: 10, balconies: 2,
    tiers: [
      { plan: 'notched', depth: 14, width: 24, radius: 0.5, steps: 1, floors: 9, roof: [{ kind: 'plant', at: [3, 6] }, { kind: 'antenna', at: [3, -6] }] },
      { plan: 'round', depth: 5.5, width: 5.5, floors: 2, x: 2, roof: [{ kind: 'dome', at: [2, 0] }] },
    ],
    wounds: [{ at: [-8, at(3.6), -9], size: [5.5, 6.5, 6.5] }, { at: [-5, at(9.4), 8], size: [7, 5, 6] }],
  },
  villa: {
    style: 'stone', seed: 83, shops: false, balconies: 3,
    tiers: [
      { plan: 'ell', depth: 14, width: 16, radius: 1.6, steps: 3, floors: 3 },
      { plan: 'round', depth: 6, width: 6, floors: 1, x: 2.8, z: 4, roof: [{ kind: 'dome', at: [2.8, 4] }] },
    ],
    wounds: [{ at: [-7, at(3), -1], size: [6.5, 5, 5] }],
  },
  seafrontHotel: {
    style: 'ribbon', seed: 97, shops: true, balconies: 1,
    tiers: [{ plan: 'bow', depth: 13, width: 24, floors: 6, roof: [{ kind: 'plant', at: [3, 7] }, { kind: 'waterTank', at: [2, -8] }] }],
    wounds: [{ at: [-10, at(4.6), 8], size: [7.5, 7, 7.5] }, { at: [-8, at(1.4), -6], size: [3, 3, 4] }],
  },
  warehouse: {
    style: 'warehouse', seed: 101, shops: false,
    tiers: [
      { plan: 'notched', depth: 18, width: 24, radius: 1, steps: 1, floors: 3, roof: [{ kind: 'waterTank', at: [-3, 8] }] },
      { plan: 'block', depth: 10, width: 11, radius: 3, steps: 3, floors: 1, x: 2, z: -5, roof: [{ kind: 'plant', at: [2, -5] }] },
    ],
    wounds: [{ at: [-10, at(2.6), 1], size: [8, 6.5, 6.5] }],
  },
  factory: {
    style: 'warehouse', seed: 107, shops: false, fireEscape: 4,
    tiers: [
      { plan: 'block', depth: 19, width: 23, radius: 1.2, steps: 1, floors: 5, roof: [{ kind: 'skylights', at: [0, 3] }, { kind: 'chimney', at: [-4, -7] }] },
      { plan: 'block', depth: 7, width: 7, radius: 0.8, steps: 1, floors: 2, x: -4, z: 7, roof: [{ kind: 'waterTank', at: [-4, 7] }] },
    ],
    wounds: [{ at: [-10, at(4.4), -8], size: [7.5, 8, 6.5] }, { at: [-9, at(1.2), 6], size: [3.4, 3.6, 3.6] }],
  },
};

const { house, gableHouse } = STREET_BUILDINGS;
const variant = (plan, style, floors) => ({ ...plan, style, seed: plan.seed + floors, tiers: [{ ...plan.tiers[0], floors }] });
/** Old houses for the rows behind the street: the same roofs over other walls. */
export const BACK_HOUSES = { house, gableHouse, brickHouse: variant(house, 'brick', 3), stoneGable: variant(gableHouse, 'stone', 4), ribbonHouse: variant(house, 'ribbon', 5) };

export const TOWERS = {
  decoTower: {
    style: 'stone', seed: 113,
    tiers: [
      { plan: 'block', depth: 24, width: 26, radius: 4, steps: 1, floors: 12 },
      { plan: 'block', depth: 19, width: 20, radius: 4, steps: 1, floors: 10 },
      { plan: 'octagon', depth: 14, width: 15, floors: 8 },
      { plan: 'octagon', depth: 9, width: 9, floors: 3, roof: [{ kind: 'spire', at: [0, 0] }] },
    ],
    wounds: [{ at: [-10, at(18), 9], size: [9, 13, 8] }],
  },
  roundTower: {
    style: 'glass', seed: 127,
    tiers: [{ plan: 'round', depth: 21, width: 21, floors: 30, roof: [] }],
    wounds: [{ at: [-10, at(15), -4], size: [6, 10, 7] }],
    shears: [{ at: [0, at(27), 0], normal: [-0.9, 1, 0.5] }],
  },
  splitSlab: {
    style: 'ribbon', seed: 131,
    tiers: [
      { plan: 'notched', depth: 18, width: 30, radius: 2, steps: 2, floors: 19 },
      { plan: 'block', depth: 14, width: 12, radius: 3, steps: 3, floors: 6, z: 7, roof: [{ kind: 'antenna', at: [0, 7] }] },
    ],
    wounds: [{ at: [-8, at(20), -9], size: [14, 15, 9] }],
  },
};

export const footprintOf = ({ tiers }) => ({
  depth: tiers[0].depth,
  width: tiers[0].width,
  height: tiers.reduce((sum, tier) => sum + tier.floors, 0) * FLOOR,
});
