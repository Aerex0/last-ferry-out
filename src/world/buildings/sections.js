import { FLOOR } from './surface.js';

const SECTION_COUNT = 3;

/** The same number from 0 to 1 for the same input, in every level of detail. */
export const chance = (a, b = 0) => {
  const value = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return value - Math.floor(value);
};

/** A building topples in three pieces: `sectionAt(floor)` gives the piece's index from the ground and the height of its foot. */
export function createSections({ tiers }) {
  const floors = Math.ceil(tiers.reduce((sum, tier) => sum + tier.floors, 0) / SECTION_COUNT);
  return (floor) => {
    const index = Math.min(SECTION_COUNT - 1, Math.floor(floor / floors));
    return { index, foot: index * floors * FLOOR, isFirst: floor % floors === 0 };
  };
}
