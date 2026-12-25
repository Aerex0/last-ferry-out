import { ROAD, laneCenter } from '../config.js';
import { clamp, createRandom, lerp } from '../core/math.js';
import { pastArrival, zoneAt } from '../world/route.js';
import { OBSTACLES, ZONE_TYPES } from './catalog.js';

export const FIRST_ROW = 220;
/** Every row is at least this far apart: a second at cruise speed, of which a lane change takes 0.6. */
export const MIN_ROW_SPACING = 70;
const EASY_ROW_SPACING = 112;
const SPACING_JITTER = 24;
const RAMP_CHANCE = 0.07;
/** Rows after a ramp that leave the same lane free, as the car cannot swerve before it has landed. */
const ROWS_TO_LAND = 2;

/**
 * Endless, deterministic rows of obstacles. Each row keeps one lane free (`gap`), at most one lane
 * away from the previous row's, so there is always a drivable path.
 */
export function createSpawnPlan(seed) {
  const random = createRandom(seed);
  let s = FIRST_ROW;
  let gap = 1;
  let rowsToHold = 0;

  const pick = (list) => list[Math.floor(random() * list.length)];

  const nextGap = () => {
    if (rowsToHold > 0) return gap;
    return clamp(gap + Math.floor(random() * 3) - 1, 0, ROAD.laneCount - 1);
  };

  const place = (name, rowS, x) => {
    const { angle = 0, angleJitter } = OBSTACLES[name];
    const turn = angle * (random() < 0.5 ? -1 : 1) + (random() - 0.5) * 2 * angleJitter;
    return { type: name, s: rowS, x, angle: turn, variant: Math.floor(random() * 1000) };
  };

  const fillRow = (rowS, difficulty) => {
    const types = ZONE_TYPES[zoneAt(rowS)];
    const wide = types.heavy.filter((name) => OBSTACLES[name].lanes === 2);
    const narrow = types.heavy.filter((name) => OBSTACLES[name].lanes === 1);
    const fillChance = lerp(0.3, 0.65, difficulty);
    const heavyChance = lerp(0.35, 0.65, difficulty);
    const forced = (gap + 1 + Math.floor(random() * (ROAD.laneCount - 1))) % ROAD.laneCount;
    const obstacles = [];
    for (let lane = 0; lane < ROAD.laneCount; lane++) {
      if (lane === gap || (lane !== forced && random() >= fillChance)) continue;
      const heavy = random() < heavyChance;
      const room = lane + 1 < ROAD.laneCount && lane + 1 !== gap;
      if (heavy && room && wide.length && random() < 0.35) {
        obstacles.push(place(pick(wide), rowS, (laneCenter(lane) + laneCenter(lane + 1)) / 2));
        lane += 1;
      } else {
        obstacles.push(place(pick(heavy ? narrow : types.light), rowS, laneCenter(lane)));
      }
    }
    return obstacles;
  };

  return {
    /** s of the row the next call to next() returns. */
    get nextS() {
      return s;
    },

    next(difficulty) {
      gap = nextGap();
      const obstacles = fillRow(s, difficulty);
      const ramp = rowsToHold === 0 && random() < RAMP_CHANCE;
      if (ramp) obstacles.push(place('ramp', s, laneCenter(gap)));
      rowsToHold = ramp ? ROWS_TO_LAND : Math.max(0, rowsToHold - 1);
      const row = { s, gap, obstacles };
      const spacing = lerp(EASY_ROW_SPACING, MIN_ROW_SPACING, difficulty);
      s = pastArrival(s + spacing + random() * SPACING_JITTER);
      return row;
    },
  };
}

/** Bit mask of the lanes that must stay free at s so the path between rows stays open. */
export function keepClearMask(rows, s) {
  let before = null;
  for (const row of rows) {
    if (row.s > s) return (1 << row.gap) | (before ? 1 << before.gap : 0);
    before = row;
  }
  return before ? 1 << before.gap : 0;
}
