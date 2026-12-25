import { createRandom } from '../../core/math.js';
import { merge, paint } from '../geometry.js';
import { fracturedStone } from '../organic.js';
import { noise } from '../noise.js';
import { SECTION, VAULT_LENGTH } from '../tunnelSection.js';
import { bentBar, brokenFaces } from './brokenConcrete.js';
import { CUT } from './course.js';
import { CROWN, LINING, liningAt, reachAt } from './cutShape.js';
import { liningGeometry } from './lining.js';

const COLUMN = 0.35;
const VAULT_ROWS = 6;
const [, WALL_HEIGHT] = SECTION[1];
const AROUND = VAULT_LENGTH + 2 * WALL_HEIGHT;
const BAR_SPACING = 0.42;
const HANGING = 16;
const CRUSHED = { hex: '#7f776b', photo: 'rubble' };
/** Depths in the lining at which the shape of its break is measured. */
const LAYERS = [0, 0.14, 0.3, LINING];

const steps = Math.round((CUT.to - CUT.from) / COLUMN);
const columns = Array.from({ length: steps + 1 }, (_, i) => CUT.from + ((CUT.to - CUT.from) * i) / steps);
const turned = (side, quad) => (side < 0 ? quad : [...quad].reverse());

/** How far up each row of corners lies: the wall in one piece, then the vault in small steps. */
function rowsUpTo(reach) {
  const wall = Math.min(reach, WALL_HEIGHT);
  return [0, wall, ...Array.from({ length: VAULT_ROWS }, (_, i) => wall + ((reach - wall) * (i + 1)) / VAULT_ROWS)];
}

function standingWall(side) {
  const corner = (metres, reach, end) => {
    const { x, y, outward } = liningAt(reach, side);
    return { at: [x, y, metres], normal: [-outward[0], -outward[1], 0], around: side < 0 ? reach : AROUND - reach, fromBreak: end - reach };
  };
  return columns.slice(1).flatMap((metres, i) => {
    const [before, after] = [columns[i], metres].map((at) => {
      const end = reachAt(at, side);
      return rowsUpTo(end).map((reach) => corner(at, reach, end));
    });
    return before.slice(1).map((_, row) => turned(side, [before[row], after[row], after[row + 1], before[row + 1]]));
  });
}

/** A corner of the break: `depth` metres into the thickness of the lining, `more` metres further up than the inside reaches. */
function breakAt(metres, side, origin, depth, more) {
  const { x, y, outward } = liningAt(Math.min(CROWN, reachAt(metres, side) + more), side);
  return [x + outward[0] * depth, y + outward[1] * depth, origin - metres];
}

/** The break itself, which rises towards the outside, so that its thickness shows from the road. */
function breakFaces(side, origin) {
  const rise = (metres, depth, i) => (i ? depth * 1.1 + (noise(metres / 0.8, i * 7.7 + side * 3) - 0.5) * 0.6 : 0);
  const line = columns.map((metres) => LAYERS.map((depth, i) => breakAt(metres, side, origin, depth, rise(metres, depth, i))));
  const quads = line.slice(1).flatMap((after, i) => LAYERS.slice(1).map((_, k) => turned(side, [line[i][k], after[k], after[k + 1], line[i][k + 1]])));
  return brokenFaces(quads, CRUSHED);
}

function bars(side, origin, random) {
  const count = Math.floor((CUT.to - CUT.from) / BAR_SPACING);
  return Array.from({ length: count }, (_, i) => {
    const metres = CUT.from + (i + 0.5) * BAR_SPACING;
    const reach = reachAt(metres, side);
    if (random() < 0.25 || reach > CROWN - 0.4) return null;
    const [from, to] = [breakAt(metres, side, origin, 0.2, -0.15), breakAt(metres, side, origin, 0.2, 0.35)];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    return bentBar(random, from, [(to[0] - from[0]) / length, (to[1] - from[1]) / length, (random() - 0.5) * 0.3], 0.25 + random() ** 2 * 1.5);
  }).filter(Boolean);
}

/** Lumps of the vault that dangle from their steel at both ends of the cut. */
function hangingLumps(origin, random) {
  return Array.from({ length: HANGING }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const metres = i % 4 < 2 ? CUT.to - 1 - random() * 5 : CUT.from + 1 + random() * 5;
    const [x, y, z] = breakAt(metres, side, origin, 0.2, 0);
    const drop = 0.35 + random() * 0.8;
    const size = [0.5 + random() * 0.7, 0.35 + random() * 0.3, 0.5 + random() * 0.6];
    const lump = paint(fracturedStone(random, size, 14).rotateZ(random() - 0.5).translate(x - side * 0.25, y - drop - size[1] * 0.4, z), CRUSHED);
    return [lump, ...[-0.12, 0.12].map((aside) => bentBar(random, [x, y + 0.1, z + aside], [-side * 0.3, -0.95, 0], drop))];
  }).flat();
}

/** What still stands of walls and vault in the open cut: the inside for the material of the shell, the breaks and their steel for props. */
export function cutLining(origin) {
  const random = createRandom(83);
  const sides = [-1, 1];
  return {
    inside: liningGeometry(sides.flatMap(standingWall), origin),
    breaks: merge([...sides.flatMap((side) => [breakFaces(side, origin), ...bars(side, origin, random)]), ...hangingLumps(origin, random)]),
  };
}
