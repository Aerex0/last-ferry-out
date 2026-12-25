import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { GAP_SPACING } from '../roadLayout.js';
import { LAP_LENGTH, LEGS } from '../route.js';
import { TUBES } from '../tunnelSection.js';
import { ambientAt, betweenKeys } from './air.js';

const LEG = LEGS.findIndex(({ zone }) => zone === 'tunnel');
/** Lap position at which the tunnel begins, and how long it is. All other places here are metres from that beginning. */
export const TUNNEL = { start: LEGS.slice(0, LEG).reduce((metres, { length }) => metres + length, 0), length: LEGS[LEG].length };
/** The roof is gone between these places. */
export const CUT = { from: 845, to: 990 };
/** Lay-bys in the walls, and how far their back walls stand from the middle of the road. */
export const BAYS = [{ from: 446, to: 489, side: 1 }, { from: 611, to: 654, side: -1 }];
export const BAY_WALL = 12.9;
/** Steel arches that have lost a side, by where they stand: -1 keeps the left one, 1 the right one and 0 none. */
const BROKEN_ARCHES = new Map([[874, -1], [896, 1], [907, 0], [940, 1], [951, -1], [973, 1]]);

const BURNING = [[0, 1], [185, 1], [215, 0.75], [330, 0.4], [365, 0], [1005, 0], [1015, 0.5], [1180, 0.3], [1235, 0]];
const STUTTERING = [[185, 0], [215, 0.5], [330, 0.9], [1000, 0.9], [1015, 0.4]];
const RUIN = [[0, 0], [185, 0.1], [215, 0.45], [330, 0.6], [700, 0.75], [845, 1], [990, 1], [1180, 0.75], [1300, 0.6]];
const EMERGENCY = [[340, 0], [365, 1], [560, 1], [600, 0]];
/** Tubes that still stutter alone in the dark: [metres, side]. */
const LONE_TUBES = [[428, -1], [500, 1], [748, -1]];
/** Holes in the vault, by the middle of the stretch of GAP_SPACING metres they are in. */
export const HOLES = [302, 522, 1050, 1094, 1138, 1182, 1226];

const DAYLIGHT = { entrance: [0.55, 0.6, 0.7], cut: [0.5, 0.54, 0.6], exit: [1.25, 0.96, 0.62] };
/** The burning lorry in the second lay-by. */
export const FIRE = { at: 642, colour: [0.4, 0.14, 0.032] };
const RED = [0.09, 0.006, 0.004];
/** Never quite black. */
const NIGHT = [0.006, 0.007, 0.007];

export const metresOf = (s) => (s % LAP_LENGTH) - TUNNEL.start;
const random = createRandom(311);
const CELLS = LAP_LENGTH / TUBES.spacing;

/** How well the tubes of every cell burn, on the left and on the right: 0 not at all, 1 well, -1 stuttering. */
const tubes = Array.from({ length: CELLS }, (_, cell) => [-1, 1].map((side) => {
  const metres = metresOf(cell * TUBES.spacing);
  const [draw, fault] = [random(), random()];
  if (metres < 0 || metres > TUNNEL.length) return 0;
  if (LONE_TUBES.some(([at, on]) => on === side && Math.abs(at - metres) < TUBES.spacing / 2)) return -1;
  if (draw >= betweenKeys(BURNING, metres)) return 0;
  return fault < betweenKeys(STUTTERING, metres) ? -1 : 1;
}));

/** A row of tubes hangs in cells of TUBES.spacing metres; -1 stands for the left side. */
export const tubeAt = (s, side) => tubes[Math.round(s / TUBES.spacing) % CELLS][side < 0 ? 0 : 1];
export const ruinAt = (s) => betweenKeys(RUIN, metresOf(s));
/** Red lamps hang in every other cell, on the left where its number is even. */
export const emergencyAt = (s) => betweenKeys(EMERGENCY, metresOf(s));
/** The lay-by on this side of the road at s, if any; `margin` metres more count as part of it. */
export const bayAt = (s, side, margin = 0) => BAYS.find((bay) => bay.side === side && metresOf(s) > bay.from - margin && metresOf(s) < bay.to + margin);
/** Which sides of the steel arch at s still stand: null for both, or as in BROKEN_ARCHES. */
export const archAt = (s) => BROKEN_ARCHES.get(Math.round(metresOf(s))) ?? null;
export const isOpen = (s) => metresOf(s) > CUT.from && metresOf(s) < CUT.to;
export const hasHole = (index) => HOLES.some((at) => Math.abs(metresOf((index + 0.5) * GAP_SPACING) - at) < GAP_SPACING / 2);

/** How much of the light from an opening is left this many times its size away. */
const spill = (away) => 1 / (1 + Math.max(0, away) ** 2);

/** Light that does not come from the tubes, in linear colour. */
function otherLight(metres) {
  const toCut = Math.max(CUT.from - metres, metres - CUT.to);
  const parts = [
    [DAYLIGHT.entrance, spill(metres / 11)], [DAYLIGHT.cut, spill(toCut / 10)], [DAYLIGHT.exit, spill((TUNNEL.length - metres) / 17)],
    [FIRE.colour, spill(Math.abs(metres - FIRE.at) / 16)], [RED, betweenKeys(EMERGENCY, metres)], [NIGHT, 1],
  ];
  return [0, 1, 2].map((i) => parts.reduce((sum, [colour, share]) => sum + colour[i] * share, 0));
}

/** How well the tubes around this cell burn on average. */
function burningAround(cell) {
  let [sum, all] = [0, 0];
  for (let other = cell - 3; other <= cell + 3; other++) {
    const weight = Math.exp(-(((other - cell) * TUBES.spacing) ** 2) / 120);
    const [left, right] = tubes[(other + CELLS) % CELLS];
    sum += weight * [left, right].reduce((power, tube) => power + (tube < 0 ? 0.25 : tube / 2), 0);
    all += weight;
  }
  return sum / all;
}

/**
 * The tunnel for shaders: a column for every cell of the lap, see TUNNEL_PARS in tubeLight.js. Rows: tubes left and right,
 * tubes around, ruin; other light and emergency lamps; in a column of its own for every stretch of GAP_SPACING whether it has
 * a hole; and how much light the sky and the walls throw on a place, with 1 beside it inside the tunnel.
 */
export function createTunnelPicture() {
  const data = new Float32Array(CELLS * 4 * 4);
  tubes.forEach(([left, right], cell) => {
    const metres = metresOf(cell * TUBES.spacing);
    if (metres < -TUBES.spacing || metres > TUNNEL.length + TUBES.spacing) return;
    const isInside = metres >= 0 && metres <= TUNNEL.length;
    data.set([left, right, burningAround(cell), betweenKeys(RUIN, metres)], cell * 4);
    if (!isInside) return;
    data.set([...otherLight(metres), betweenKeys(EMERGENCY, metres)], (CELLS + cell) * 4);
    data.set([ambientAt(metres), 1], (3 * CELLS + cell) * 4);
  });
  for (let index = 0; index < LAP_LENGTH / GAP_SPACING; index++) data[(2 * CELLS + index) * 4] = hasHole(index) ? 1 : 0;
  const picture = new THREE.DataTexture(data, CELLS, 4, THREE.RGBAFormat, THREE.FloatType);
  picture.needsUpdate = true;
  return picture;
}
