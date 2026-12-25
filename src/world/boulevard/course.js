import * as THREE from 'three';

const colours = (...hexes) => hexes.map((hex) => new THREE.Color(hex));
const SANDSTONE = colours('#ecd2ac', '#dcb890', '#f0dcc0', '#c8a888');
const PASTELS = colours('#f3dcc2', '#e9bda6', '#cbd8cc', '#eed9a4', '#d3dadd', '#d99f86');
export const RUBBLE = '#d8b48c';

const SEAFRONT = { front: 19, tints: SANDSTONE, signs: 0, litShops: 0.35, rubble: RUBBLE, early: 0.08, fires: 0.05, gap: 9 };
const OLD_TOWN = { ...SEAFRONT, front: 17, buildings: ['house', 'gableHouse', 'house', 'gableHouse', 'villa'], tints: PASTELS, litShops: 0.6, early: 0.02, fires: 0, gap: 3 };
const VILLAS = { ...SEAFRONT, front: 23, buildings: ['villa', 'gableHouse', 'villa'], tints: PASTELS, fires: 0, gap: 8 };
const MARKET = { ...OLD_TOWN, front: 16, buildings: ['house', 'gableHouse', 'house', 'brickCourt', 'gableHouse', 'steppedStone'], signs: 0.4, litShops: 0.8 };
/** A single building that stays whole, because the traffic comes towards the painted wall on its side. */
const LONE_HOUSE = { ...OLD_TOWN, buildings: ['house'], kept: 1, lean: 0, early: 0 };
const CANNERY = { ...LONE_HOUSE, buildings: ['factory'], tints: SANDSTONE };
const FLATS = { ...SEAFRONT, front: 20, buildings: ['balconySlab', 'notchedFlats', 'bowFront'], gap: 6 };
const HOTELS = { ...SEAFRONT, buildings: ['seafrontHotel', 'villa', 'bowFront', 'seafrontHotel', 'steppedStone'] };
const HARBOUR = { ...SEAFRONT, front: 18, buildings: ['warehouse', 'gableHouse', 'house', 'factory', 'brickCourt'], gap: 5 };

/**
 * The land side up to each distance into the leg. `row`: what lines the road, see addBuildingRow; without one the ground stays open.
 * `palms`: metres between the palms on the pavement, 0 for none. `back`: how far away the streets behind it begin.
 * `advert`: what is painted on the side of the building here, which must stand alone inside a single chunk; see paintedWalls.js.
 */
export const LAND = [
  { until: 144, row: OLD_TOWN, palms: 21, back: 34 },
  { until: 180, row: HOTELS, palms: 0, back: 38 },
  { until: 236, row: VILLAS, palms: 13, back: 42 },
  { until: 290, row: null, palms: 0, back: 46 },
  { until: 300, row: LONE_HOUSE, palms: 0, back: 0, advert: 'hotel' },
  { until: 384, row: OLD_TOWN, palms: 21, back: 38 },
  { until: 420, row: HOTELS, palms: 0, back: 40 },
  { until: 470, row: MARKET, palms: 30, back: 36 },
  { until: 516, row: null, palms: 0, back: 40 },
  { until: 526, row: LONE_HOUSE, palms: 0, back: 0, advert: 'pier' },
  { until: 540, row: null, palms: 0, back: 40 },
  { until: 660, row: FLATS, palms: 17, back: 44 },
  { until: 760, row: { ...OLD_TOWN, front: 26 }, palms: 0, back: 44 },
  { until: 960, row: HOTELS, palms: 17, back: 42 },
  { until: 1060, row: OLD_TOWN, palms: 26, back: 36 },
  { until: 1116, row: null, palms: 0, back: 44 },
  { until: 1140, row: CANNERY, palms: 0, back: 0, advert: 'sardines' },
  { until: 1260, row: MARKET, palms: 21, back: 38 },
  { until: 1384, row: null, palms: 0, back: 50 },
  { until: 1484, row: null, palms: 0, back: 68 },
  { until: 1590, row: HOTELS, palms: 13, back: 42 },
  { until: 1900, row: HARBOUR, palms: 34, back: 40 },
];

/**
 * The beach up to each distance into the leg. `palms`: metres between the palms on the promenade, `grove`: between those on the sand, 0 for none.
 * `railing`: how much of the stone railing still stands. `dunes`: how high the sand has piled up. `isWild`: rows of palings hold it, and grass grows on it.
 */
export const BEACH = [
  { until: 40, palms: 12, grove: 24, railing: 0.9, dunes: 0.6 },
  { until: 115, palms: 12, grove: 0, railing: 0.9, dunes: 0.5 },
  { until: 235, palms: 16, grove: 30, railing: 0.7, dunes: 0.8 },
  { until: 440, palms: 34, grove: 40, railing: 0, dunes: 1.7, isWild: true },
  { until: 530, palms: 12, grove: 24, railing: 0.8, dunes: 0.7 },
  { until: 660, palms: 0, grove: 0, railing: 0.3, dunes: 0.6 },
  { until: 800, palms: 26, grove: 0, railing: 0.4, dunes: 0.6 },
  { until: 870, palms: 0, grove: 0, railing: 0.6, dunes: 0.3 },
  { until: 960, palms: 20, grove: 0, railing: 0.7, dunes: 0.6 },
  { until: 1110, palms: 40, grove: 17, railing: 0, dunes: 1.2, isWild: true },
  { until: 1250, palms: 24, grove: 30, railing: 0.3, dunes: 0.8 },
  { until: 1500, palms: 10, grove: 20, railing: 0.95, dunes: 0.5 },
  { until: 1650, palms: 24, grove: 0, railing: 0.4, dunes: 1 },
  { until: 1900, palms: 48, grove: 0, railing: 0, dunes: 1.3, isWild: true },
];

/** Fires and the smoke that rises from them: metres into the leg, metres right of the road, size of the flames (0: only smoke), width and height of the smoke. */
export const FIRES = [
  { at: 78, x: 48, flames: 0, smoke: 6, rise: 55 },
  { at: 280, x: 25, flames: 2, smoke: 4, rise: 75 },
  { at: 610, x: 46, flames: 0, smoke: 7, rise: 60 },
  { at: 1016, x: 24, flames: 1.2, smoke: 2, rise: 24 },
  { at: 1205, x: 52, flames: 0, smoke: 8, rise: 70 },
  { at: 1660, x: 40, flames: 0, smoke: 7, rise: 65 },
  { at: 1748, x: 17, flames: 1.4, smoke: 2, rise: 26 },
  { at: 1819, x: -101, flames: 0, smoke: 5, rise: 48 },
];

/** Every stretch that a chunk touches, each with the part of the chunk that lies in it. */
export function stretchesIn(course, chunk) {
  let from = chunk.legStart;
  const found = [];
  for (const stretch of course) {
    const [start, end] = [Math.max(from, chunk.from), Math.min(chunk.legStart + stretch.until, chunk.to)];
    if (start < end) found.push([stretch, { ...chunk, from: start, to: end, length: end - start }]);
    from = chunk.legStart + stretch.until;
  }
  return found;
}
