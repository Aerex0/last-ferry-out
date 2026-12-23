import { ROAD } from '../config.js';

const WALL = ROAD.tunnelWall;
/** Tunnel outline [x, y] from the floor at the right wall up to the crown, and the full left-to-right arch. */
export const HALF_SECTION = [[WALL, 0], [WALL, 1.1], [WALL, 4.2], [8.4, 5.8], [6.4, 6.9], [3, 7.3], [0, 7.4]];
export const SECTION = [...HALF_SECTION.map(([x, y]) => [-x, y]), ...HALF_SECTION.slice(0, -1).reverse()];
